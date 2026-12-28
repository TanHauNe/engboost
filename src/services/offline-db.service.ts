import { sanitizeState, type AppState } from '../schemas/app.schema';

export type OutboxOperation = 'create' | 'update' | 'delete';
export type OutboxEntity = 'vocab' | 'status' | 'daily' | 'grammar' | 'mistake' | 'settings' | 'state';
export type OutboxStatus = 'pending' | 'syncing' | 'failed' | 'conflict';

export interface OutboxItem {
  id: string;
  userId: string;
  operation: OutboxOperation;
  entity: OutboxEntity;
  entityId: string;
  payload: Record<string, unknown>;
  baseVersion: number;
  createdAt: string;
  updatedAt: string;
  status: OutboxStatus;
  retryCount: number;
  lastError: string | null;
  nextRetryAt: number | null;
  snapshotBefore?: Record<string, unknown> | null;
}

export interface CachedAccountRecord {
  userId: string;
  state: AppState;
  version: number;
  cachedAt: number;
}

interface SyncLeaseRecord {
  userId: string;
  ownerId: string;
  expiresAt: number;
}

const DB_NAME = 'engboost_offline_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'account_cache';
const STORE_OUTBOX = 'outbox';
const STORE_LEASES = 'sync_leases';

// Fallback in-memory stores for Node/Vitest environments where IndexedDB is absent
const memCache = new Map<string, CachedAccountRecord>();
const memOutbox = new Map<string, OutboxItem>();
const memLeases = new Map<string, SyncLeaseRecord>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'userId' });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const outboxStore = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
          outboxStore.createIndex('by_userId', 'userId', { unique: false });
          outboxStore.createIndex('by_user_entity', ['userId', 'entity', 'entityId'], { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_LEASES)) {
          db.createObjectStore(STORE_LEASES, { keyPath: 'userId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('IndexedDB open error, falling back to memory store:', req.error);
        resolve(null);
      };
    } catch (err) {
      console.warn('IndexedDB unavailable, falling back to memory store:', err);
      resolve(null);
    }
  });

  return dbPromise;
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction error'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

// =========================================================================
// Account Read Cache (strictly partitioned by userId)
// =========================================================================
export async function getCachedAccountRecord(userId: string): Promise<CachedAccountRecord | null> {
  const db = await openOfflineDb();
  if (!db) {
    const rec = memCache.get(userId);
    return rec ? { ...rec, state: sanitizeState(rec.state) } : null;
  }
  const tx = db.transaction(STORE_CACHE, 'readonly');
  const raw = (await idbRequest(tx.objectStore(STORE_CACHE).get(userId))) as CachedAccountRecord | undefined;
  if (!raw || raw.userId !== userId) return null;
  return {
    userId: raw.userId,
    state: sanitizeState(raw.state),
    version: typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : 0,
    cachedAt: typeof raw.cachedAt === 'number' ? raw.cachedAt : Date.now()
  };
}

export async function putCachedAccountRecord(
  userId: string,
  state: AppState,
  version: number
): Promise<CachedAccountRecord> {
  const record: CachedAccountRecord = {
    userId,
    state: sanitizeState(state),
    version,
    cachedAt: Date.now()
  };
  const db = await openOfflineDb();
  if (!db) {
    memCache.set(userId, record);
    return record;
  }
  const tx = db.transaction(STORE_CACHE, 'readwrite');
  tx.objectStore(STORE_CACHE).put(record);
  await txDone(tx);
  return record;
}

// =========================================================================
// Outbox Persistence (strictly partitioned by userId, FIFO sorted)
// =========================================================================
export async function listOutboxItemsForUser(userId: string): Promise<OutboxItem[]> {
  const db = await openOfflineDb();
  let items: OutboxItem[];
  if (!db) {
    items = Array.from(memOutbox.values()).filter((it) => it.userId === userId);
  } else {
    const tx = db.transaction(STORE_OUTBOX, 'readonly');
    const idx = tx.objectStore(STORE_OUTBOX).index('by_userId');
    items = (await idbRequest(idx.getAll(userId))) as OutboxItem[];
  }
  return items
    .filter((it) => it.userId === userId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function putOutboxItem(item: OutboxItem): Promise<void> {
  const db = await openOfflineDb();
  if (!db) {
    memOutbox.set(item.id, { ...item });
    return;
  }
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  tx.objectStore(STORE_OUTBOX).put(item);
  await txDone(tx);
}

export async function deleteOutboxItem(id: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) {
    memOutbox.delete(id);
    return;
  }
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  tx.objectStore(STORE_OUTBOX).delete(id);
  await txDone(tx);
}

export async function getOutboxItemById(id: string): Promise<OutboxItem | null> {
  const db = await openOfflineDb();
  if (!db) {
    return memOutbox.get(id) ?? null;
  }
  const tx = db.transaction(STORE_OUTBOX, 'readonly');
  const item = (await idbRequest(tx.objectStore(STORE_OUTBOX).get(id))) as OutboxItem | undefined;
  return item ?? null;
}

// =========================================================================
// Fallback Cross-Tab Lease Lock (when Web Locks API is unavailable)
// =========================================================================
export async function tryAcquireLease(userId: string, ownerId: string, ttlMs = 15000): Promise<boolean> {
  const now = Date.now();
  const db = await openOfflineDb();
  if (!db) {
    const current = memLeases.get(userId);
    if (current && current.ownerId !== ownerId && current.expiresAt > now) {
      return false;
    }
    memLeases.set(userId, { userId, ownerId, expiresAt: now + ttlMs });
    return true;
  }

  const tx = db.transaction(STORE_LEASES, 'readwrite');
  const store = tx.objectStore(STORE_LEASES);
  const current = (await idbRequest(store.get(userId))) as SyncLeaseRecord | undefined;
  if (current && current.ownerId !== ownerId && current.expiresAt > now) {
    await txDone(tx);
    return false;
  }
  store.put({ userId, ownerId, expiresAt: now + ttlMs } satisfies SyncLeaseRecord);
  await txDone(tx);
  return true;
}

export async function releaseLease(userId: string, ownerId: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) {
    const current = memLeases.get(userId);
    if (current && current.ownerId === ownerId) memLeases.delete(userId);
    return;
  }
  const tx = db.transaction(STORE_LEASES, 'readwrite');
  const store = tx.objectStore(STORE_LEASES);
  const current = (await idbRequest(store.get(userId))) as SyncLeaseRecord | undefined;
  if (current && current.ownerId === ownerId) {
    store.delete(userId);
  }
  await txDone(tx);
}

/**
 * Helper for unit tests to reset in-memory fallback stores cleanly.
 */
export function resetMemoryOfflineStores(): void {
  memCache.clear();
  memOutbox.clear();
  memLeases.clear();
}
