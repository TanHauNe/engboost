import {
  deleteOutboxItem,
  getOutboxItemById,
  listOutboxItemsForUser,
  putOutboxItem,
  releaseLease,
  tryAcquireLease,
  type OutboxEntity,
  type OutboxItem,
  type OutboxOperation
} from './offline-db.service';
import { CloudHttpError, normalizeCloudError } from './cloud-transport';

const SYNC_CHANNEL_NAME = 'engboost_outbox_sync_v1';
const BASE_RETRY_MS = 600;
const MAX_RETRY_MS = 30000;
const MAX_AUTO_RETRIES = 6;

export type SyncErrorAction = 'retry' | 'permanent_fail' | 'pause_auth' | 'conflict';

export interface SyncErrorClassification {
  action: SyncErrorAction;
  message: string;
  retryAfterMs: number | null;
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Pure exponential backoff + jitter calculator (unit-tested).
 */
export function computeRetryDelayMs(retryCount: number, retryAfterMs: number | null = null, rand = Math.random()): number {
  if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return Math.min(MAX_RETRY_MS, retryAfterMs);
  }
  const exp = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * Math.pow(2, Math.max(0, retryCount)));
  const jitter = Math.round(exp * 0.25 * Math.min(1, Math.max(0, rand)));
  return exp + jitter;
}

/**
 * Pure error classifier according to Phase 3 rules:
 * - Network / Timeout / 429 / 5xx -> retry with exponential backoff + jitter
 * - 400 / 403 / 404 -> permanent_fail (stop retrying immediately!)
 * - 401 -> pause_auth (pause queue, prompt re-login, keep pending item!)
 * - 409 -> conflict (explicit conflict state, never silently overwrite!)
 */
export function classifySyncError(err: unknown): SyncErrorClassification {
  const normalized = normalizeCloudError(err);

  if (normalized.status === 401) {
    return {
      action: 'pause_auth',
      message: normalized.message || 'Phiên đăng nhập đã hết hạn (401). Vui lòng đăng nhập lại để tiếp tục đồng bộ.',
      retryAfterMs: null
    };
  }
  if (normalized.status === 409) {
    return {
      action: 'conflict',
      message: normalized.message || 'Xung đột dữ liệu với bản mới hơn trên Cloud (409).',
      retryAfterMs: null
    };
  }
  if (normalized.status === 400 || normalized.status === 403 || normalized.status === 404) {
    return {
      action: 'permanent_fail',
      message: normalized.message || `Thao tác bị từ chối (${normalized.status}). Đã dừng tự động thử lại.`,
      retryAfterMs: null
    };
  }
  if (normalized.isNetworkError || normalized.status === 0 || normalized.status === 429 || normalized.status >= 500) {
    return {
      action: 'retry',
      message: normalized.message || 'Lỗi mạng/máy chủ tạm thời. Sẽ tự động thử lại...',
      retryAfterMs: normalized.retryAfterMs
    };
  }

  return {
    action: 'permanent_fail',
    message: normalized.message || 'Lỗi không xác định khi đồng bộ.',
    retryAfterMs: null
  };
}

export interface IncomingOutboxMutation {
  userId: string;
  operation: OutboxOperation;
  entity: OutboxEntity;
  entityId: string;
  payload: Record<string, unknown>;
  baseVersion: number;
  snapshotBefore?: Record<string, unknown> | null;
}

export type CoalesceResult =
  | { kind: 'insert'; item: OutboxItem }
  | { kind: 'replace'; item: OutboxItem }
  | { kind: 'remove'; removeId: string };

/**
 * Pure outbox coalescing algorithm (unit-tested):
 * Combines duplicate pending operations targeting the same `(userId, entity, entityId)`
 * while preserving FIFO ordering and never mutating an item that is actively `syncing`.
 */
export function coalescePendingMutation(
  existingItems: readonly OutboxItem[],
  incoming: IncomingOutboxMutation,
  nowIso = new Date().toISOString()
): CoalesceResult {
  const matchingPending = [...existingItems]
    .reverse()
    .find(
      (it) =>
        it.userId === incoming.userId &&
        it.entity === incoming.entity &&
        it.entityId === incoming.entityId &&
        it.status === 'pending'
    );

  if (matchingPending) {
    // create + update => keep create with merged payload
    if (matchingPending.operation === 'create' && incoming.operation === 'update') {
      return {
        kind: 'replace',
        item: {
          ...matchingPending,
          payload: { ...matchingPending.payload, ...incoming.payload },
          updatedAt: nowIso
        }
      };
    }

    // create + delete => cancel both out (item was never persisted on server!)
    if (matchingPending.operation === 'create' && incoming.operation === 'delete') {
      return {
        kind: 'remove',
        removeId: matchingPending.id
      };
    }

    // update + update => keep single latest update with merged payload
    if (matchingPending.operation === 'update' && incoming.operation === 'update') {
      return {
        kind: 'replace',
        item: {
          ...matchingPending,
          payload: { ...matchingPending.payload, ...incoming.payload },
          updatedAt: nowIso
        }
      };
    }

    // update + delete => replace with delete
    if (matchingPending.operation === 'update' && incoming.operation === 'delete') {
      return {
        kind: 'replace',
        item: {
          ...matchingPending,
          operation: 'delete',
          payload: incoming.payload,
          updatedAt: nowIso
        }
      };
    }
  }

  return {
    kind: 'insert',
    item: {
      id: generateUuid(),
      userId: incoming.userId,
      operation: incoming.operation,
      entity: incoming.entity,
      entityId: incoming.entityId,
      payload: incoming.payload,
      baseVersion: incoming.baseVersion,
      createdAt: nowIso,
      updatedAt: nowIso,
      status: 'pending',
      retryCount: 0,
      lastError: null,
      nextRetryAt: null,
      snapshotBefore: incoming.snapshotBefore ?? null
    }
  };
}

export interface CrossTabMessage {
  type: 'outbox_changed' | 'state_updated';
  userId: string;
  senderId: string;
}

const TAB_INSTANCE_ID = generateUuid();
let syncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
  }
  return syncChannel;
}

export function broadcastSyncMessage(type: CrossTabMessage['type'], userId: string): void {
  const ch = getSyncChannel();
  if (!ch) return;
  try {
    ch.postMessage({ type, userId, senderId: TAB_INSTANCE_ID } satisfies CrossTabMessage);
  } catch (err) {
    console.warn('BroadcastChannel postMessage warning:', err);
  }
}

export function subscribeCrossTabSync(onMessage: (msg: CrossTabMessage) => void): () => void {
  const ch = getSyncChannel();
  if (!ch) {
    return () => {
      // No-op when BroadcastChannel unavailable
    };
  }
  const handler = (event: MessageEvent<CrossTabMessage>): void => {
    const data = event.data;
    if (!data || data.senderId === TAB_INSTANCE_ID) return;
    onMessage(data);
  };
  ch.addEventListener('message', handler);
  return () => {
    ch.removeEventListener('message', handler);
  };
}

/**
 * Execute `work` under a cross-tab exclusive lock scoped to `userId`.
 * Uses Web Locks API (`navigator.locks`) first, falling back to IndexedDB leases.
 */
async function withCrossTabLock(userId: string, work: () => Promise<void>): Promise<boolean> {
  const lockName = `engboost-outbox-lock-${userId}`;
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    let executed = false;
    await navigator.locks.request(lockName, { ifAvailable: true }, async (lock) => {
      if (!lock) return;
      executed = true;
      await work();
    });
    return executed;
  }

  const acquired = await tryAcquireLease(userId, TAB_INSTANCE_ID);
  if (!acquired) return false;
  try {
    await work();
    return true;
  } finally {
    await releaseLease(userId, TAB_INSTANCE_ID);
  }
}

export interface FlushOutboxHooks {
  getActiveUserId: () => string | null;
  executeItem: (item: OutboxItem) => Promise<{ version?: number; serverEntityId?: string }>;
  onItemsUpdated: (items: OutboxItem[]) => void;
  onItemSynced: (item: OutboxItem, result: { version?: number; serverEntityId?: string }) => Promise<void> | void;
  onAuthPaused: (message: string) => void;
  onConflict: (item: OutboxItem, message: string) => void;
  onPermanentFailure: (item: OutboxItem, message: string) => void;
}

const retryTimersByUser = new Map<string, number>();

export function clearOutboxRetryTimer(userId?: string): void {
  if (userId) {
    const t = retryTimersByUser.get(userId);
    if (t !== undefined) {
      clearTimeout(t);
      retryTimersByUser.delete(userId);
    }
    return;
  }
  for (const [, timer] of retryTimersByUser) {
    clearTimeout(timer);
  }
  retryTimersByUser.clear();
}

export async function enqueueOutboxMutation(incoming: IncomingOutboxMutation): Promise<OutboxItem[]> {
  const existing = await listOutboxItemsForUser(incoming.userId);
  const decision = coalescePendingMutation(existing, incoming);

  if (decision.kind === 'remove') {
    await deleteOutboxItem(decision.removeId);
  } else {
    await putOutboxItem(decision.item);
  }

  const updated = await listOutboxItemsForUser(incoming.userId);
  broadcastSyncMessage('outbox_changed', incoming.userId);
  return updated;
}

export async function retrySingleOutboxItem(userId: string, itemId: string): Promise<OutboxItem[]> {
  const item = await getOutboxItemById(itemId);
  if (item && item.userId === userId) {
    await putOutboxItem({
      ...item,
      status: 'pending',
      lastError: null,
      nextRetryAt: null,
      updatedAt: new Date().toISOString()
    });
  }
  const updated = await listOutboxItemsForUser(userId);
  broadcastSyncMessage('outbox_changed', userId);
  return updated;
}

export async function discardSingleOutboxItem(userId: string, itemId: string): Promise<{
  discarded: OutboxItem | null;
  remaining: OutboxItem[];
}> {
  const item = await getOutboxItemById(itemId);
  if (!item || item.userId !== userId) {
    return { discarded: null, remaining: await listOutboxItemsForUser(userId) };
  }
  await deleteOutboxItem(itemId);
  const remaining = await listOutboxItemsForUser(userId);
  broadcastSyncMessage('outbox_changed', userId);
  return { discarded: item, remaining };
}

/**
 * Flush pending outbox items strictly for `userId` in FIFO order per entity,
 * under a cross-tab exclusive lock. Never flushes items if active user changes!
 */
export async function flushUserOutbox(
  userId: string,
  hooks: FlushOutboxHooks,
  options: { forceIgnoreBackoff?: boolean } = {}
): Promise<void> {
  if (!userId || hooks.getActiveUserId() !== userId) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  await withCrossTabLock(userId, async () => {
    clearOutboxRetryTimer(userId);
    let items = await listOutboxItemsForUser(userId);
    const blockedEntityKeys = new Set<string>();
    let earliestNextRetryAt: number | null = null;

    // Recover any stale `syncing` items left by a crashed tab back to `pending`
    for (const item of items) {
      if (item.status === 'syncing') {
        await putOutboxItem({ ...item, status: 'pending' });
      }
    }
    items = await listOutboxItemsForUser(userId);
    hooks.onItemsUpdated(items);

    for (const item of items) {
      // Strictly abort immediately if user logged out or switched accounts mid-flush!
      if (hooks.getActiveUserId() !== userId) {
        return;
      }

      const entityKey = `${item.entity}:${item.entityId}`;
      if (item.status === 'failed' || item.status === 'conflict') {
        blockedEntityKeys.add(entityKey);
        continue;
      }

      if (blockedEntityKeys.has(entityKey)) {
        continue;
      }

      const now = Date.now();
      if (!options.forceIgnoreBackoff && item.nextRetryAt && item.nextRetryAt > now) {
        earliestNextRetryAt =
          earliestNextRetryAt === null ? item.nextRetryAt : Math.min(earliestNextRetryAt, item.nextRetryAt);
        blockedEntityKeys.add(entityKey);
        continue;
      }

      const syncingItem: OutboxItem = {
        ...item,
        status: 'syncing',
        updatedAt: new Date().toISOString()
      };
      await putOutboxItem(syncingItem);
      hooks.onItemsUpdated(await listOutboxItemsForUser(userId));

      try {
        const result = await hooks.executeItem(syncingItem);
        // Double-check user didn't switch while request was in flight
        await deleteOutboxItem(syncingItem.id);
        const afterDelete = await listOutboxItemsForUser(userId);
        broadcastSyncMessage('outbox_changed', userId);
        if (hooks.getActiveUserId() === userId) {
          await hooks.onItemSynced(syncingItem, result);
          hooks.onItemsUpdated(afterDelete);
        }
      } catch (err) {
        const classified = classifySyncError(err);

        if (classified.action === 'pause_auth') {
          await putOutboxItem({
            ...syncingItem,
            status: 'pending',
            lastError: classified.message,
            updatedAt: new Date().toISOString()
          });
          const latest = await listOutboxItemsForUser(userId);
          broadcastSyncMessage('outbox_changed', userId);
          if (hooks.getActiveUserId() === userId) {
            hooks.onItemsUpdated(latest);
            hooks.onAuthPaused(classified.message);
          }
          return;
        }

        if (classified.action === 'conflict') {
          const conflictItem: OutboxItem = {
            ...syncingItem,
            status: 'conflict',
            lastError: classified.message,
            updatedAt: new Date().toISOString()
          };
          await putOutboxItem(conflictItem);
          blockedEntityKeys.add(entityKey);
          const latest = await listOutboxItemsForUser(userId);
          broadcastSyncMessage('outbox_changed', userId);
          if (hooks.getActiveUserId() === userId) {
            hooks.onItemsUpdated(latest);
            hooks.onConflict(conflictItem, classified.message);
          }
          continue;
        }

        if (classified.action === 'permanent_fail') {
          const failedItem: OutboxItem = {
            ...syncingItem,
            status: 'failed',
            lastError: classified.message,
            nextRetryAt: null,
            updatedAt: new Date().toISOString()
          };
          await putOutboxItem(failedItem);
          blockedEntityKeys.add(entityKey);
          const latest = await listOutboxItemsForUser(userId);
          broadcastSyncMessage('outbox_changed', userId);
          if (hooks.getActiveUserId() === userId) {
            hooks.onItemsUpdated(latest);
            hooks.onPermanentFailure(failedItem, classified.message);
          }
          continue;
        }

        // Transient error: retry with exponential backoff + jitter
        const nextRetryCount = syncingItem.retryCount + 1;
        if (nextRetryCount > MAX_AUTO_RETRIES) {
          const exhaustedItem: OutboxItem = {
            ...syncingItem,
            status: 'failed',
            retryCount: nextRetryCount,
            lastError: `${classified.message} (Đã vượt quá ${MAX_AUTO_RETRIES} lần thử lại)`,
            nextRetryAt: null,
            updatedAt: new Date().toISOString()
          };
          await putOutboxItem(exhaustedItem);
          blockedEntityKeys.add(entityKey);
          const latest = await listOutboxItemsForUser(userId);
          broadcastSyncMessage('outbox_changed', userId);
          if (hooks.getActiveUserId() === userId) {
            hooks.onItemsUpdated(latest);
            hooks.onPermanentFailure(exhaustedItem, exhaustedItem.lastError || classified.message);
          }
          continue;
        }

        const delayMs = computeRetryDelayMs(nextRetryCount - 1, classified.retryAfterMs);
        const nextAt = Date.now() + delayMs;
        await putOutboxItem({
          ...syncingItem,
          status: 'pending',
          retryCount: nextRetryCount,
          lastError: classified.message,
          nextRetryAt: nextAt,
          updatedAt: new Date().toISOString()
        });
        blockedEntityKeys.add(entityKey);
        earliestNextRetryAt = earliestNextRetryAt === null ? nextAt : Math.min(earliestNextRetryAt, nextAt);
        const latest = await listOutboxItemsForUser(userId);
        broadcastSyncMessage('outbox_changed', userId);
        if (hooks.getActiveUserId() === userId) {
          hooks.onItemsUpdated(latest);
        }
      }
    }

    if (earliestNextRetryAt !== null && hooks.getActiveUserId() === userId && typeof window !== 'undefined') {
      const waitMs = Math.max(250, earliestNextRetryAt - Date.now());
      const timer = window.setTimeout(() => {
        retryTimersByUser.delete(userId);
        if (hooks.getActiveUserId() === userId && navigator.onLine) {
          void flushUserOutbox(userId, hooks);
        }
      }, waitMs);
      retryTimersByUser.set(userId, timer);
    }
  });
}

export function hasPendingOrFailedOutbox(items: readonly OutboxItem[]): boolean {
  return items.some((it) => it.status === 'pending' || it.status === 'syncing' || it.status === 'failed' || it.status === 'conflict');
}

export { CloudHttpError };
