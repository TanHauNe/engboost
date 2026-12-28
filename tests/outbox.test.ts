import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listOutboxItemsForUser,
  resetMemoryOfflineStores,
  type OutboxItem
} from '../src/services/offline-db.service';
import {
  CloudHttpError,
  classifySyncError,
  coalescePendingMutation,
  computeRetryDelayMs,
  enqueueOutboxMutation,
  flushUserOutbox
} from '../src/services/outbox.service';

describe('Phase 3 — Offline-First Outbox Queue, Coalescing & Isolation', () => {
  beforeEach(() => {
    resetMemoryOfflineStores();
  });

  it('coalesces duplicate pending mutations on the same entity (create+update, create+delete, update+update)', () => {
    const baseItem: OutboxItem = {
      id: 'op-1',
      userId: 'user-a',
      operation: 'create',
      entity: 'vocab',
      entityId: 'temp_1',
      payload: { term: 'touch base', meaning: 'liên lạc' },
      baseVersion: 1,
      createdAt: '2026-12-28T10:00:00.000Z',
      updatedAt: '2026-12-28T10:00:00.000Z',
      status: 'pending',
      retryCount: 0,
      lastError: null,
      nextRetryAt: null
    };

    // create + update -> single create with merged payload
    const mergedCreate = coalescePendingMutation(
      [baseItem],
      {
        userId: 'user-a',
        operation: 'update',
        entity: 'vocab',
        entityId: 'temp_1',
        payload: { meaning: 'liên lạc nhanh' },
        baseVersion: 1
      },
      '2026-12-28T10:01:00.000Z'
    );
    expect(mergedCreate.kind).toBe('replace');
    if (mergedCreate.kind === 'replace') {
      expect(mergedCreate.item.operation).toBe('create');
      expect(mergedCreate.item.payload).toEqual({ term: 'touch base', meaning: 'liên lạc nhanh' });
    }

    // create + delete -> cancels out completely (remove)
    const cancelled = coalescePendingMutation([baseItem], {
      userId: 'user-a',
      operation: 'delete',
      entity: 'vocab',
      entityId: 'temp_1',
      payload: {},
      baseVersion: 1
    });
    expect(cancelled).toEqual({ kind: 'remove', removeId: 'op-1' });

    // update + update -> single update
    const updateItem: OutboxItem = { ...baseItem, id: 'op-2', operation: 'update', entity: 'status' };
    const mergedUpdate = coalescePendingMutation([updateItem], {
      userId: 'user-a',
      operation: 'update',
      entity: 'status',
      entityId: 'temp_1',
      payload: { status: 'mastered' },
      baseVersion: 1
    });
    expect(mergedUpdate.kind).toBe('replace');
    if (mergedUpdate.kind === 'replace') {
      expect(mergedUpdate.item.operation).toBe('update');
      expect(mergedUpdate.item.payload.status).toBe('mastered');
    }
  });

  it('classifies HTTP/network errors accurately & computes bounded exponential backoff with jitter', () => {
    expect(classifySyncError(new CloudHttpError(401, 'Expired')).action).toBe('pause_auth');
    expect(classifySyncError(new CloudHttpError(409, 'Version mismatch')).action).toBe('conflict');
    expect(classifySyncError(new CloudHttpError(400, 'Bad payload')).action).toBe('permanent_fail');
    expect(classifySyncError(new CloudHttpError(403, 'Forbidden')).action).toBe('permanent_fail');
    expect(classifySyncError(new CloudHttpError(404, 'Not found')).action).toBe('permanent_fail');
    expect(classifySyncError(new CloudHttpError(429, 'Too many')).action).toBe('retry');
    expect(classifySyncError(new CloudHttpError(500, 'Internal error')).action).toBe('retry');
    expect(classifySyncError(new TypeError('Failed to fetch')).action).toBe('retry');

    expect(computeRetryDelayMs(0, null, 0)).toBe(600);
    expect(computeRetryDelayMs(1, null, 0)).toBe(1200);
    expect(computeRetryDelayMs(2, null, 1)).toBe(3000); // 2400 + 25% jitter
    expect(computeRetryDelayMs(10, null, 0)).toBe(30000); // bounded
    expect(computeRetryDelayMs(0, 5000, 0)).toBe(5000); // honors Retry-After
  });

  it('isolates outbox partitions per userId, stops retrying on 4xx, and never flushes A under B', async () => {
    await enqueueOutboxMutation({
      userId: 'user-a',
      operation: 'create',
      entity: 'vocab',
      entityId: 'temp_a1',
      payload: { term: 'word-a' },
      baseVersion: 1
    });

    await enqueueOutboxMutation({
      userId: 'user-b',
      operation: 'create',
      entity: 'vocab',
      entityId: 'temp_b1',
      payload: { term: 'word-b' },
      baseVersion: 1
    });

    const executeItem = vi.fn().mockResolvedValue({ version: 2 });
    const onItemSynced = vi.fn();

    // Active session is user-b => flushing user-a must be a complete NO-OP!
    await flushUserOutbox('user-a', {
      getActiveUserId: () => 'user-b',
      executeItem,
      onItemsUpdated: vi.fn(),
      onItemSynced,
      onAuthPaused: vi.fn(),
      onConflict: vi.fn(),
      onPermanentFailure: vi.fn()
    });
    expect(executeItem).not.toHaveBeenCalled();
    expect(await listOutboxItemsForUser('user-a')).toHaveLength(1);

    // Flushing user-b only processes user-b's item and leaves user-a's untouched!
    await flushUserOutbox('user-b', {
      getActiveUserId: () => 'user-b',
      executeItem,
      onItemsUpdated: vi.fn(),
      onItemSynced,
      onAuthPaused: vi.fn(),
      onConflict: vi.fn(),
      onPermanentFailure: vi.fn()
    });
    expect(executeItem).toHaveBeenCalledTimes(1);
    expect(executeItem.mock.calls[0][0].userId).toBe('user-b');
    expect(await listOutboxItemsForUser('user-b')).toHaveLength(0);
    expect(await listOutboxItemsForUser('user-a')).toHaveLength(1);

    // Permanent 400 error on user-a immediately marks item `failed` and stops retrying!
    const onPermanentFailure = vi.fn();
    const fail400 = vi.fn().mockRejectedValue(new CloudHttpError(400, 'Invalid vocab payload'));
    await flushUserOutbox('user-a', {
      getActiveUserId: () => 'user-a',
      executeItem: fail400,
      onItemsUpdated: vi.fn(),
      onItemSynced: vi.fn(),
      onAuthPaused: vi.fn(),
      onConflict: vi.fn(),
      onPermanentFailure
    });
    expect(onPermanentFailure).toHaveBeenCalledTimes(1);
    const itemsA = await listOutboxItemsForUser('user-a');
    expect(itemsA).toHaveLength(1);
    expect(itemsA[0].status).toBe('failed');
    expect(itemsA[0].retryCount).toBe(0);

    // Subsequent automatic flush skips `failed` item (does NOT retry 400!)
    await flushUserOutbox('user-a', {
      getActiveUserId: () => 'user-a',
      executeItem: fail400,
      onItemsUpdated: vi.fn(),
      onItemSynced: vi.fn(),
      onAuthPaused: vi.fn(),
      onConflict: vi.fn(),
      onPermanentFailure
    });
    expect(fail400).toHaveBeenCalledTimes(1);
  });
});
