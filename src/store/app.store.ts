import { createStore } from 'zustand/vanilla';
import { createDefaultState, sanitizeState, type AppState, type DailyRecord } from '../schemas/app.schema';
import {
  GUEST_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  areStatesEqualIgnoringTimestamp,
  createTodayRecord,
  getAccountStorageKey,
  getMigrationFlagKey,
  hasMeaningfulProgress,
  mergeAppStates,
  mergePersonalCurriculumPack
} from '../core/state-ops';
import { diffDateKeys, getTodayKey } from '../utils/helpers';
import { isFirebaseConfigured, signOutAccount, type AuthUser } from '../services/auth.service';
import { AccountScopedCache, sessionIsolation } from '../services/account-isolation';
import {
  fetchRemoteAccountState,
  getBackendMode,
  normalizeCloudError,
  saveFullRemoteAccountState,
  sendCloudMutation,
  subscribeRemoteAccountState
} from '../services/cloud-transport';
import {
  getCachedAccountRecord,
  listOutboxItemsForUser,
  putCachedAccountRecord,
  type OutboxEntity,
  type OutboxItem,
  type OutboxOperation
} from '../services/offline-db.service';
import {
  broadcastSyncMessage,
  classifySyncError,
  clearOutboxRetryTimer,
  discardSingleOutboxItem,
  enqueueOutboxMutation,
  flushUserOutbox,
  generateUuid,
  hasPendingOrFailedOutbox,
  retrySingleOutboxItem,
  subscribeCrossTabSync
} from '../services/outbox.service';
import { markGistDirtyAndSchedulePush, setCloudSyncStatus } from '../services/gist-sync.service';
import { showToast } from '../ui/ui-kit';

export type MainTab = 'dashboard' | 'daily' | 'vocab' | 'grammar' | 'quiz' | 'speaking';
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'offline' | 'auth_expired' | 'conflict';

export interface OptimisticMutationParams {
  actionKey: string;
  operation: OutboxOperation;
  entity: OutboxEntity;
  entityId: string;
  payload: Record<string, unknown>;
  applyOptimistic: (draft: AppState) => void;
  successToast?: { message: string; icon?: string };
  onRetry?: () => void;
}

export interface OptimisticMutationResult {
  ok: boolean;
  queuedOffline?: boolean;
  rolledBack?: boolean;
  duplicateBlocked?: boolean;
  error?: string;
}

export interface EngBoostStoreState {
  authUser: AuthUser | null;
  authLoading: boolean;
  initialDataLoading: boolean;
  backgroundRefetching: boolean;
  sessionExpired: boolean;
  isOnline: boolean;
  firebaseConfigured: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  remoteVersion: number;
  outboxItems: OutboxItem[];
  appState: AppState;
  currentTab: MainTab;

  // Actions
  setCurrentTab: (tab: MainTab) => void;
  setOnlineState: (online: boolean) => void;
  updateAppState: (updater: (draft: AppState) => void, options?: { triggerSync?: boolean }) => void;
  replaceAppState: (nextState: AppState, options?: { triggerSync?: boolean }) => void;
  performOptimisticMutation: (params: OptimisticMutationParams) => Promise<OptimisticMutationResult>;
  ensureTodayRecord: () => DailyRecord;
  importPersonalCurriculumPack: () => Promise<void>;
  handleAuthUserChanged: (user: AuthUser | null) => Promise<void>;
  revalidateInBackground: () => Promise<void>;
  flushOutboxNow: (options?: { manual?: boolean; forceIgnoreBackoff?: boolean }) => Promise<void>;
  retryOutboxItemById: (itemId: string) => Promise<void>;
  discardOutboxItemById: (itemId: string) => Promise<void>;
  forceFirestoreSyncNow: () => Promise<void>;
  flushPendingCloudSave: () => Promise<void>;
  hasPendingOutboxWork: () => boolean;
  logoutAccount: () => Promise<void>;
}

let remoteUnsub: (() => void) | null = null;
let debouncedSaveTimer: number | null = null;
let bgRefetchController: AbortController | null = null;
let snapshotDirty = false;
let snapshotWriting = false;
let reAuthPromptHandler: (() => void) | null = null;

export function registerReAuthPromptHandler(handler: () => void): void {
  reAuthPromptHandler = handler;
}

const accountStateCache = new AccountScopedCache<AppState>('app-state');
const inFlightActionKeys = new Set<string>();

function readStorageKey(key: string): AppState | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return sanitizeState(JSON.parse(raw));
  } catch (err) {
    console.warn(`localStorage read error for ${key}:`, err);
    return null;
  }
}

function writeStorageKey(key: string, state: AppState): void {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch (err) {
    console.warn(`localStorage write error for ${key}:`, err);
    showToast('Bộ nhớ trình duyệt đầy, không thể lưu cục bộ!', '⚠️');
  }
}

export function loadGuestLocalState(): AppState {
  const guest = readStorageKey(GUEST_STORAGE_KEY);
  const legacy = readStorageKey(LEGACY_STORAGE_KEY);
  let state = guest || legacy || createDefaultState();

  const today = getTodayKey();
  if (state.lastStudyDate !== today) {
    const diff = diffDateKeys(state.lastStudyDate, today);
    state = {
      ...state,
      streak: diff === 1 ? (state.streak || 1) + 1 : 1,
      lastStudyDate: today
    };
  }
  return state;
}

export function loadAndMigrateAccountLocalState(uid: string): {
  state: AppState | null;
  migratedLegacy: boolean;
} {
  const accountKey = getAccountStorageKey(uid);
  const flagKey = getMigrationFlagKey(uid);
  let accountState = readStorageKey(accountKey);
  let migratedLegacy = false;

  const alreadyMigrated = localStorage.getItem(flagKey) === '1';
  if (!alreadyMigrated) {
    const legacy = readStorageKey(LEGACY_STORAGE_KEY);
    const guest = readStorageKey(GUEST_STORAGE_KEY);
    const sourceLocal = legacy && guest ? mergeAppStates(guest, legacy) : guest || legacy;

    if (sourceLocal && hasMeaningfulProgress(sourceLocal)) {
      accountState = accountState ? mergeAppStates(accountState, sourceLocal) : sourceLocal;
      migratedLegacy = true;
    }
    try {
      localStorage.setItem(flagKey, '1');
    } catch (err) {
      console.warn('Could not persist migration flag:', err);
    }
  }

  if (!accountState) {
    return { state: null, migratedLegacy };
  }

  let finalState = accountState;
  const today = getTodayKey();
  if (finalState.lastStudyDate !== today) {
    const diff = diffDateKeys(finalState.lastStudyDate, today);
    finalState = {
      ...finalState,
      streak: diff === 1 ? (finalState.streak || 1) + 1 : 1,
      lastStudyDate: today
    };
  }

  writeStorageKey(accountKey, finalState);
  return { state: finalState, migratedLegacy };
}

function stopRemoteListenersAndTimers(): void {
  if (remoteUnsub) {
    remoteUnsub();
    remoteUnsub = null;
  }
  if (debouncedSaveTimer !== null) {
    clearTimeout(debouncedSaveTimer);
    debouncedSaveTimer = null;
  }
  if (bgRefetchController) {
    bgRefetchController.abort();
    bgRefetchController = null;
  }
  clearOutboxRetryTimer();
  snapshotDirty = false;
  inFlightActionKeys.clear();
}

function buildEntitySnapshotBefore(
  snapshot: AppState,
  entity: OutboxEntity,
  entityId: string
): Record<string, unknown> | null {
  if (entity === 'vocab') {
    const prevVocab = snapshot.customVocab.find((v) => v.id === entityId);
    const prevStatus = snapshot.statusMap[entityId] ?? null;
    return prevVocab ? { vocab: prevVocab, status: prevStatus } : null;
  }
  if (entity === 'status') {
    return { status: snapshot.statusMap[entityId] ?? null };
  }
  if (entity === 'mistake') {
    const prevMistake = snapshot.customMistakes.find((m) => m.id === entityId);
    return prevMistake ? { mistake: prevMistake } : null;
  }
  if (entity === 'grammar') {
    const prevGrammar = snapshot.customGrammar.find((g) => g.id === entityId);
    return prevGrammar ? { grammar: prevGrammar } : null;
  }
  return null;
}

function abortBackgroundRefetch(): void {
  if (bgRefetchController) {
    bgRefetchController.abort();
    bgRefetchController = null;
  }
}

function deriveSyncStatusFromOutbox(items: readonly OutboxItem[], isOnline: boolean, sessionExpired: boolean): SyncStatus {
  if (sessionExpired) return 'auth_expired';
  if (items.some((it) => it.status === 'conflict')) return 'conflict';
  if (items.some((it) => it.status === 'failed')) return 'error';
  if (items.some((it) => it.status === 'syncing')) return 'syncing';
  if (!isOnline) return 'offline';
  if (items.some((it) => it.status === 'pending')) return 'syncing';
  return 'synced';
}

export const appStore = createStore<EngBoostStoreState>((set, get) => {
  async function persistAccountLocally(uid: string, state: AppState, version = get().remoteVersion): Promise<void> {
    writeStorageKey(getAccountStorageKey(uid), state);
    accountStateCache.set(uid, state);
    await putCachedAccountRecord(uid, state, version);
  }

  function buildOutboxFlushHooks(uid: string) {
    return {
      getActiveUserId: () => get().authUser?.uid ?? null,
      executeItem: async (item: OutboxItem) => {
        const currentState = get().appState;
        const result = await sendCloudMutation(
          {
            idempotencyKey: item.id,
            userId: uid,
            operation: item.operation,
            entity: item.entity,
            entityId: item.entityId,
            payload: item.payload,
            baseVersion: get().remoteVersion,
            stateSnapshot: currentState
          },
          get().authUser?.uid ?? null,
          sessionIsolation.getSignal()
        );
        return { version: result.version, serverEntityId: result.serverEntityId };
      },
      onItemsUpdated: (items: OutboxItem[]) => {
        if (get().authUser?.uid !== uid) return;
        const nextStatus = deriveSyncStatusFromOutbox(items, get().isOnline, get().sessionExpired);
        set({ outboxItems: items, syncStatus: nextStatus });
        setCloudSyncStatus(nextStatus === 'error' || nextStatus === 'conflict' || nextStatus === 'auth_expired' ? 'error' : nextStatus === 'syncing' ? 'syncing' : 'synced');
      },
      onItemSynced: async (item: OutboxItem, result: { version?: number; serverEntityId?: string }) => {
        if (get().authUser?.uid !== uid) return;
        let nextState = get().appState;
        const serverEntityId = result.serverEntityId;
        if (item.entity === 'vocab' && item.operation === 'create' && serverEntityId && serverEntityId !== item.entityId) {
          nextState = sanitizeState(structuredClone(nextState));
          nextState.customVocab = nextState.customVocab.map((v) =>
            v.id === item.entityId ? { ...v, id: serverEntityId } : v
          );
          if (nextState.statusMap[item.entityId]) {
            nextState.statusMap[serverEntityId] = nextState.statusMap[item.entityId];
            delete nextState.statusMap[item.entityId];
          }
        }
        const nextVersion = typeof result.version === 'number' ? result.version : get().remoteVersion + 1;
        await persistAccountLocally(uid, nextState, nextVersion);
        set({
          appState: nextState,
          remoteVersion: nextVersion,
          lastSyncedAt: new Date().toISOString(),
          syncError: null
        });
        broadcastSyncMessage('state_updated', uid);
      },
      onAuthPaused: (message: string) => {
        if (get().authUser?.uid !== uid) return;
        set({
          sessionExpired: true,
          syncStatus: 'auth_expired',
          syncError: message
        });
        setCloudSyncStatus('error');
        showToast(message, '⚠️', {
          variant: 'warning',
          durationMs: 7000,
          actionLabel: 'Đăng nhập lại',
          onAction: () => {
            reAuthPromptHandler?.();
          }
        });
      },
      onConflict: (_item: OutboxItem, message: string) => {
        if (get().authUser?.uid !== uid) return;
        set({ syncStatus: 'conflict', syncError: message });
        setCloudSyncStatus('error');
        showToast(message, '⚠️', { variant: 'warning', durationMs: 6500 });
      },
      onPermanentFailure: (_item: OutboxItem, message: string) => {
        if (get().authUser?.uid !== uid) return;
        set({ syncStatus: 'error', syncError: message });
        setCloudSyncStatus('error');
        showToast(`Đồng bộ bị từ chối: ${message}`, '❌', { variant: 'danger', durationMs: 6500 });
      }
    };
  }

  async function persistSnapshotToCloud(uid: string, stateToSave: AppState, silent = true): Promise<void> {
    if (get().authUser?.uid !== uid) return;
    if (!navigator.onLine) {
      const items = await enqueueOutboxMutation({
        userId: uid,
        operation: 'update',
        entity: 'state',
        entityId: 'full',
        payload: { updatedAt: stateToSave.updatedAt },
        baseVersion: get().remoteVersion
      });
      set({ outboxItems: items, syncStatus: 'offline' });
      return;
    }

    if (snapshotWriting) {
      snapshotDirty = true;
      return;
    }
    snapshotWriting = true;
    snapshotDirty = false;
    set({ syncStatus: 'syncing', syncError: null });
    setCloudSyncStatus('syncing');

    try {
      const res = await saveFullRemoteAccountState(
        uid,
        stateToSave,
        get().authUser?.uid ?? null,
        get().remoteVersion,
        sessionIsolation.getSignal()
      );
      if (get().authUser?.uid !== uid) return;
      const syncedAt = new Date().toISOString();
      await putCachedAccountRecord(uid, stateToSave, res.version);
      set({
        remoteVersion: res.version,
        syncStatus: 'synced',
        syncError: null,
        lastSyncedAt: syncedAt
      });
      setCloudSyncStatus('synced');
      broadcastSyncMessage('state_updated', uid);
      if (!silent) showToast('Đã đồng bộ dữ liệu lên Cloud!', '☁️');
    } catch (err) {
      if (get().authUser?.uid !== uid) return;
      const classified = classifySyncError(err);
      if (classified.action === 'pause_auth') {
        set({ sessionExpired: true, syncStatus: 'auth_expired', syncError: classified.message });
        setCloudSyncStatus('error');
        showToast(classified.message, '⚠️', { variant: 'warning', durationMs: 6500 });
      } else {
        set({ syncStatus: navigator.onLine ? 'error' : 'offline', syncError: classified.message });
        setCloudSyncStatus('error');
        if (!silent) showToast(`Lỗi đồng bộ tài khoản: ${classified.message}`, '❌', { variant: 'danger' });
      }
    } finally {
      snapshotWriting = false;
      if (snapshotDirty && get().authUser?.uid === uid && navigator.onLine && !get().sessionExpired) {
        scheduleSnapshotPush(uid);
      }
    }
  }

  function scheduleSnapshotPush(uid: string): void {
    snapshotDirty = true;
    if (debouncedSaveTimer !== null) clearTimeout(debouncedSaveTimer);
    debouncedSaveTimer = window.setTimeout(() => {
      debouncedSaveTimer = null;
      const latest = get();
      if (latest.authUser?.uid === uid && snapshotDirty) {
        void persistSnapshotToCloud(uid, latest.appState, true);
      }
    }, 1500);
  }

  // Subscribe to sibling tab updates via BroadcastChannel
  subscribeCrossTabSync((msg) => {
    const activeUid = get().authUser?.uid;
    if (!activeUid || msg.userId !== activeUid) return;
    void Promise.all([
      getCachedAccountRecord(activeUid),
      listOutboxItemsForUser(activeUid)
    ]).then(([cached, items]) => {
      if (get().authUser?.uid !== activeUid) return;
      const nextStatus = deriveSyncStatusFromOutbox(items, get().isOnline, get().sessionExpired);
      set({
        ...(cached ? { appState: cached.state, remoteVersion: cached.version } : {}),
        outboxItems: items,
        syncStatus: nextStatus
      });
    });
  });

  const initialGuest = loadGuestLocalState();

  return {
    authUser: null,
    authLoading: isFirebaseConfigured(),
    initialDataLoading: false,
    backgroundRefetching: false,
    sessionExpired: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    firebaseConfigured: isFirebaseConfigured(),
    syncStatus: 'idle',
    syncError: null,
    lastSyncedAt: null,
    remoteVersion: 0,
    outboxItems: [],
    appState: initialGuest,
    currentTab: 'dashboard',

    setCurrentTab: (tab) => set({ currentTab: tab }),

    setOnlineState: (online) => {
      const prev = get();
      const nextStatus = prev.authUser
        ? deriveSyncStatusFromOutbox(prev.outboxItems, online, prev.sessionExpired)
        : prev.syncStatus;
      set({ isOnline: online, syncStatus: nextStatus });
    },

    updateAppState: (updater, options = {}) => {
      const { triggerSync = true } = options;
      const prev = get().appState;
      const next: AppState = sanitizeState(structuredClone(prev));
      updater(next);
      next.updatedAt = new Date().toISOString();

      const uid = get().authUser?.uid ?? null;
      writeStorageKey(getAccountStorageKey(uid), next);
      if (uid) {
        accountStateCache.set(uid, next);
        void putCachedAccountRecord(uid, next, get().remoteVersion);
      } else {
        writeStorageKey(LEGACY_STORAGE_KEY, next);
      }
      set({ appState: next });

      if (triggerSync) {
        if (uid) {
          scheduleSnapshotPush(uid);
        } else {
          markGistDirtyAndSchedulePush();
        }
      }
    },

    replaceAppState: (nextRaw, options = {}) => {
      const { triggerSync = true } = options;
      const next = sanitizeState(nextRaw);
      if (!next.updatedAt) next.updatedAt = new Date().toISOString();

      const uid = get().authUser?.uid ?? null;
      writeStorageKey(getAccountStorageKey(uid), next);
      if (uid) {
        accountStateCache.set(uid, next);
        void putCachedAccountRecord(uid, next, get().remoteVersion);
      } else {
        writeStorageKey(LEGACY_STORAGE_KEY, next);
      }
      set({ appState: next });

      if (triggerSync) {
        if (uid) scheduleSnapshotPush(uid);
        else markGistDirtyAndSchedulePush();
      }
    },

    performOptimisticMutation: async (params) => {
      const { actionKey, operation, entity, entityId, payload, applyOptimistic, successToast, onRetry } = params;

      // 1. Guard against double-submit
      if (inFlightActionKeys.has(actionKey)) {
        return { ok: false, duplicateBlocked: true };
      }
      inFlightActionKeys.add(actionKey);

      const uid = get().authUser?.uid ?? null;
      // 2. Cancel in-flight background refetch to prevent overwriting optimistic state
      abortBackgroundRefetch();

      // 3. Save snapshot before mutating
      const snapshot = sanitizeState(structuredClone(get().appState));

      // 4. Compute & apply optimistic state immediately (0ms UI feedback)
      const optimisticState = sanitizeState(structuredClone(snapshot));
      applyOptimistic(optimisticState);
      optimisticState.updatedAt = new Date().toISOString();

      writeStorageKey(getAccountStorageKey(uid), optimisticState);
      if (uid) {
        await persistAccountLocally(uid, optimisticState, get().remoteVersion);
        broadcastSyncMessage('state_updated', uid);
      } else {
        writeStorageKey(LEGACY_STORAGE_KEY, optimisticState);
      }
      set({ appState: optimisticState });

      try {
        // Guest mode: local persistence + optional Gist push
        if (!uid) {
          markGistDirtyAndSchedulePush();
          if (successToast) showToast(successToast.message, successToast.icon || '✅');
          return { ok: true };
        }

        const isOnlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;

        // Offline or auth-paused: enqueue to per-user IndexedDB Outbox & keep optimistic state!
        if (!isOnlineNow || get().sessionExpired) {
          const items = await enqueueOutboxMutation({
            userId: uid,
            operation,
            entity,
            entityId,
            payload,
            baseVersion: get().remoteVersion,
            snapshotBefore: buildEntitySnapshotBefore(snapshot, entity, entityId)
          });
          if (get().authUser?.uid === uid) {
            set({
              outboxItems: items,
              isOnline: isOnlineNow,
              syncStatus: deriveSyncStatusFromOutbox(items, isOnlineNow, get().sessionExpired)
            });
          }
          showToast('Đang ngoại tuyến — thay đổi đã lưu vào hàng đợi đồng bộ.', '📴', { variant: 'warning' });
          return { ok: true, queuedOffline: true };
        }

        // Online: send mutation immediately with UUID idempotency key
        set({ syncStatus: 'syncing', syncError: null });
        setCloudSyncStatus('syncing');

        const idempotencyKey = generateUuid();
        const res = await sendCloudMutation(
          {
            idempotencyKey,
            userId: uid,
            operation,
            entity,
            entityId,
            payload,
            baseVersion: get().remoteVersion,
            stateSnapshot: optimisticState
          },
          get().authUser?.uid ?? null,
          sessionIsolation.getSignal()
        );

        if (get().authUser?.uid !== uid) {
          return { ok: true };
        }

        // onSettled: reconcile server ID / state cleanly
        let settledState = get().appState;
        const serverEntityId = res.serverEntityId;
        if (entity === 'vocab' && operation === 'create' && serverEntityId && serverEntityId !== entityId) {
          settledState = sanitizeState(structuredClone(settledState));
          settledState.customVocab = settledState.customVocab.map((v) =>
            v.id === entityId ? { ...v, id: serverEntityId } : v
          );
          if (settledState.statusMap[entityId]) {
            settledState.statusMap[serverEntityId] = settledState.statusMap[entityId];
            delete settledState.statusMap[entityId];
          }
        }

        await persistAccountLocally(uid, settledState, res.version);
        set({
          appState: settledState,
          remoteVersion: res.version,
          syncStatus: deriveSyncStatusFromOutbox(get().outboxItems, true, false),
          syncError: null,
          lastSyncedAt: new Date().toISOString()
        });
        setCloudSyncStatus('synced');
        broadcastSyncMessage('state_updated', uid);

        if (successToast) showToast(successToast.message, successToast.icon || '✅');
        return { ok: true };
      } catch (err) {
        if (get().authUser?.uid !== uid) {
          return { ok: false };
        }

        const normalized = normalizeCloudError(err);

        // If connection dropped mid-flight: preserve optimistic UI & queue into Outbox
        if (normalized.isNetworkError || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          const items = await enqueueOutboxMutation({
            userId: uid,
            operation,
            entity,
            entityId,
            payload,
            baseVersion: get().remoteVersion,
            snapshotBefore: buildEntitySnapshotBefore(snapshot, entity, entityId)
          });
          set({
            outboxItems: items,
            isOnline: typeof navigator !== 'undefined' ? navigator.onLine : false,
            syncStatus: 'offline',
            syncError: normalized.message
          });
          showToast('Mất kết nối — đã chuyển thay đổi vào hàng đợi đồng bộ.', '📴', { variant: 'warning' });
          return { ok: true, queuedOffline: true };
        }

        // Explicit server error (400 / 401 / 403 / 404 / 409 / 500) while online => ROLLBACK accurately to snapshot!
        await persistAccountLocally(uid, snapshot, get().remoteVersion);
        broadcastSyncMessage('state_updated', uid);

        if (normalized.status === 401) {
          set({
            appState: snapshot,
            sessionExpired: true,
            syncStatus: 'auth_expired',
            syncError: normalized.message
          });
          setCloudSyncStatus('error');
          showToast(normalized.message, '⚠️', {
            variant: 'warning',
            durationMs: 7000,
            actionLabel: 'Đăng nhập lại',
            onAction: () => {
              reAuthPromptHandler?.();
            }
          });
          return { ok: false, rolledBack: true, error: normalized.message };
        }

        set({
          appState: snapshot,
          syncStatus: 'error',
          syncError: normalized.message
        });
        setCloudSyncStatus('error');
        showToast(`Không thể lưu thay đổi (${normalized.message}). Đã hoàn tác!`, '❌', {
          variant: 'danger',
          durationMs: 6500,
          actionLabel: onRetry ? 'Thử lại' : undefined,
          onAction: onRetry
        });
        return { ok: false, rolledBack: true, error: normalized.message };
      } finally {
        inFlightActionKeys.delete(actionKey);
      }
    },

    ensureTodayRecord: () => {
      const key = getTodayKey();
      const current = get().appState;
      const existing = current.dailyHistory[key];
      if (existing) return existing;

      const freshRecord = createTodayRecord(current, key);
      const next: AppState = {
        ...current,
        dailyHistory: {
          ...current.dailyHistory,
          [key]: freshRecord
        }
      };
      const uid = get().authUser?.uid ?? null;
      writeStorageKey(getAccountStorageKey(uid), next);
      if (uid) {
        accountStateCache.set(uid, next);
        void putCachedAccountRecord(uid, next, get().remoteVersion);
      }
      set({ appState: next });
      return freshRecord;
    },

    importPersonalCurriculumPack: async () => {
      const current = get().appState;
      const enriched = mergePersonalCurriculumPack(current);
      const uid = get().authUser?.uid ?? null;
      writeStorageKey(getAccountStorageKey(uid), enriched);
      if (uid) {
        await persistAccountLocally(uid, enriched, get().remoteVersion);
      } else {
        writeStorageKey(LEGACY_STORAGE_KEY, enriched);
      }
      set({ appState: enriched });

      if (uid) {
        await persistSnapshotToCloud(uid, enriched, true);
        showToast('Đã nạp & lưu 132 từ, 16 lỗi, 6 ngữ pháp & 10 bài nói vào tài khoản của bạn!', '🎉', {
          durationMs: 4500
        });
      } else {
        markGistDirtyAndSchedulePush();
        showToast('Đã nạp bộ 132 từ vựng, 16 lỗi, 6 ngữ pháp & 10 bài nói!', '🎉');
      }
    },

    handleAuthUserChanged: async (user) => {
      stopRemoteListenersAndTimers();
      const { generation: gen, signal } = sessionIsolation.beginSession(user?.uid ?? null);

      if (!user) {
        const guestState = loadGuestLocalState();
        set({
          authUser: null,
          authLoading: false,
          initialDataLoading: false,
          backgroundRefetching: false,
          sessionExpired: false,
          outboxItems: [],
          remoteVersion: 0,
          appState: guestState,
          syncStatus: 'idle',
          syncError: null,
          lastSyncedAt: null
        });
        setCloudSyncStatus('disconnected');
        return;
      }

      // Parallelize local IndexedDB cache + outbox partition lookup (no waterfall!)
      const [idbCache, existingOutbox] = await Promise.all([
        getCachedAccountRecord(user.uid),
        listOutboxItemsForUser(user.uid)
      ]);
      if (gen !== sessionIsolation.getGeneration()) return;

      const { state: lsAccountState, migratedLegacy } = loadAndMigrateAccountLocalState(user.uid);
      const cachedState = idbCache?.state ?? lsAccountState;
      const hasWarmCache = cachedState !== null;
      const isOnlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;

      if (hasWarmCache && cachedState) {
        accountStateCache.set(user.uid, cachedState);
        set({
          authUser: user,
          authLoading: false,
          initialDataLoading: false,
          backgroundRefetching: isOnlineNow,
          sessionExpired: false,
          isOnline: isOnlineNow,
          outboxItems: existingOutbox,
          remoteVersion: idbCache?.version ?? 0,
          appState: cachedState,
          syncStatus: deriveSyncStatusFromOutbox(existingOutbox, isOnlineNow, false),
          syncError: null
        });
      } else {
        // Cold initial load (no cache for this account yet) => display layout-matched Skeleton!
        set({
          authUser: user,
          authLoading: false,
          initialDataLoading: isOnlineNow,
          backgroundRefetching: false,
          sessionExpired: false,
          isOnline: isOnlineNow,
          outboxItems: existingOutbox,
          remoteVersion: 0,
          appState: createDefaultState(),
          syncStatus: isOnlineNow ? 'syncing' : 'offline',
          syncError: null
        });
      }
      setCloudSyncStatus(isOnlineNow ? 'syncing' : 'disconnected');

      if (!isOnlineNow) {
        set({ initialDataLoading: false, backgroundRefetching: false, syncStatus: 'offline' });
        return;
      }

      try {
        // If this user has pending outbox items from an offline session, flush them first!
        if (existingOutbox.some((it) => it.status === 'pending' || it.status === 'syncing')) {
          await flushUserOutbox(user.uid, buildOutboxFlushHooks(user.uid));
          if (gen !== sessionIsolation.getGeneration()) return;
        }

        const remoteRes = await fetchRemoteAccountState(user, { signal });
        if (gen !== sessionIsolation.getGeneration()) return;

        const latestLocal = get().appState;
        const latestOutbox = await listOutboxItemsForUser(user.uid);
        if (gen !== sessionIsolation.getGeneration()) return;

        let finalState: AppState;
        let shouldWriteBack = false;
        let autoImportedPersonalPack = false;

        if (remoteRes.state && hasWarmCache) {
          finalState = mergeAppStates(latestLocal, remoteRes.state);
          shouldWriteBack =
            getBackendMode() === 'firebase' &&
            !areStatesEqualIgnoringTimestamp(finalState, remoteRes.state) &&
            latestOutbox.length === 0;
        } else if (remoteRes.state) {
          finalState = remoteRes.state;
        } else {
          finalState = hasWarmCache ? latestLocal : createDefaultState();
          shouldWriteBack = getBackendMode() === 'firebase';
        }

        // Auto-import personal curriculum pack only in Firebase mode for existing owner accounts
        if (
          getBackendMode() === 'firebase' &&
          !finalState.personalPackImported &&
          (remoteRes.state !== null || migratedLegacy)
        ) {
          finalState = mergePersonalCurriculumPack(finalState);
          shouldWriteBack = true;
          autoImportedPersonalPack = true;
        }

        await persistAccountLocally(user.uid, finalState, remoteRes.version);
        set({
          appState: finalState,
          remoteVersion: remoteRes.version,
          outboxItems: latestOutbox,
          initialDataLoading: false,
          backgroundRefetching: false,
          syncStatus: deriveSyncStatusFromOutbox(latestOutbox, true, get().sessionExpired),
          syncError: null,
          lastSyncedAt: new Date().toISOString()
        });
        setCloudSyncStatus('synced');

        if (shouldWriteBack) {
          await saveFullRemoteAccountState(user.uid, finalState, user.uid, remoteRes.version, signal);
        }
        if (gen !== sessionIsolation.getGeneration()) return;

        if (autoImportedPersonalPack) {
          showToast(
            'Đã nạp toàn bộ 132 từ vựng, 16 lỗi, 6 ngữ pháp & 10 bài nói vào Firestore tài khoản của bạn!',
            '🎉',
            { durationMs: 4800 }
          );
        } else if (migratedLegacy) {
          showToast('Đã tự động nhập dữ liệu học cũ vào tài khoản của bạn!', '🎉', { durationMs: 4200 });
        }

        remoteUnsub = subscribeRemoteAccountState(
          user.uid,
          (incomingRemote) => {
            if (gen !== sessionIsolation.getGeneration()) return;
            const currentLocal = get().appState;
            if (areStatesEqualIgnoringTimestamp(currentLocal, incomingRemote)) return;
            const merged = mergeAppStates(currentLocal, incomingRemote);
            void persistAccountLocally(user.uid, merged, get().remoteVersion);
            set({
              appState: merged,
              syncStatus: 'synced',
              lastSyncedAt: new Date().toISOString()
            });
            setCloudSyncStatus('synced');
          },
          (err) => {
            if (gen !== sessionIsolation.getGeneration()) return;
            console.warn('Remote state subscription error:', err);
            set({ syncStatus: 'error', syncError: err.message });
            setCloudSyncStatus('error');
          }
        );
        sessionIsolation.registerListener(() => {
          if (remoteUnsub) {
            remoteUnsub();
            remoteUnsub = null;
          }
        });
      } catch (err) {
        if (gen !== sessionIsolation.getGeneration()) return;
        const classified = classifySyncError(err);
        if (classified.action === 'pause_auth') {
          set({
            initialDataLoading: false,
            backgroundRefetching: false,
            sessionExpired: true,
            syncStatus: 'auth_expired',
            syncError: classified.message
          });
          setCloudSyncStatus('error');
          showToast(classified.message, '⚠️', {
            variant: 'warning',
            durationMs: 7000,
            actionLabel: 'Đăng nhập lại',
            onAction: () => {
              reAuthPromptHandler?.();
            }
          });
          return;
        }
        set({
          initialDataLoading: false,
          backgroundRefetching: false,
          syncStatus: navigator.onLine ? 'error' : 'offline',
          syncError: classified.message
        });
        setCloudSyncStatus('error');
        showToast(`Chưa thể tải dữ liệu Cloud: ${classified.message}`, '⚠️', { variant: 'warning' });
      }
    },

    revalidateInBackground: async () => {
      const user = get().authUser;
      if (!user || !navigator.onLine || get().sessionExpired || get().initialDataLoading) return;
      if (get().outboxItems.some((it) => it.status === 'pending' || it.status === 'syncing')) {
        await get().flushOutboxNow();
        return;
      }

      abortBackgroundRefetch();
      const ctrl = new AbortController();
      bgRefetchController = ctrl;
      const gen = sessionIsolation.getGeneration();
      set({ backgroundRefetching: true });

      try {
        const res = await fetchRemoteAccountState(user, { signal: ctrl.signal, force: true });
        if (gen !== sessionIsolation.getGeneration() || ctrl.signal.aborted) return;
        if (res.state && !areStatesEqualIgnoringTimestamp(get().appState, res.state)) {
          const merged = mergeAppStates(get().appState, res.state);
          await persistAccountLocally(user.uid, merged, res.version);
          set({ appState: merged, remoteVersion: res.version });
        }
        set({
          backgroundRefetching: false,
          syncStatus: deriveSyncStatusFromOutbox(get().outboxItems, true, false),
          lastSyncedAt: new Date().toISOString()
        });
      } catch (err) {
        if (gen !== sessionIsolation.getGeneration() || ctrl.signal.aborted) return;
        const classified = classifySyncError(err);
        if (classified.action === 'pause_auth') {
          set({
            backgroundRefetching: false,
            sessionExpired: true,
            syncStatus: 'auth_expired',
            syncError: classified.message
          });
          showToast(classified.message, '⚠️', {
            variant: 'warning',
            actionLabel: 'Đăng nhập lại',
            onAction: () => {
              reAuthPromptHandler?.();
            }
          });
          return;
        }
        set({ backgroundRefetching: false });
      } finally {
        if (bgRefetchController === ctrl) bgRefetchController = null;
      }
    },

    flushOutboxNow: async (options = {}) => {
      const user = get().authUser;
      if (!user) return;
      if (!navigator.onLine) {
        if (options.manual) showToast('Thiết bị đang ngoại tuyến. Sẽ tự đồng bộ khi có mạng!', '📴', { variant: 'warning' });
        return;
      }
      if (get().sessionExpired) {
        if (options.manual) showToast('Phiên đăng nhập đã hết hạn (401). Vui lòng đăng nhập lại!', '⚠️', { variant: 'warning' });
        return;
      }

      await flushUserOutbox(user.uid, buildOutboxFlushHooks(user.uid), {
        forceIgnoreBackoff: Boolean(options.forceIgnoreBackoff || options.manual)
      });

      if (options.manual && get().authUser?.uid === user.uid && get().outboxItems.length === 0) {
        showToast('Đã đồng bộ xong toàn bộ hàng đợi!', '✅');
      }
    },

    retryOutboxItemById: async (itemId) => {
      const user = get().authUser;
      if (!user) return;
      const items = await retrySingleOutboxItem(user.uid, itemId);
      set({ outboxItems: items });
      if (navigator.onLine && !get().sessionExpired) {
        await get().flushOutboxNow({ forceIgnoreBackoff: true });
      }
    },

    discardOutboxItemById: async (itemId) => {
      const user = get().authUser;
      if (!user) return;
      const { discarded, remaining } = await discardSingleOutboxItem(user.uid, itemId);
      if (!discarded) return;

      // Revert local optimistic change for discarded item cleanly using saved snapshotBefore
      const next = sanitizeState(structuredClone(get().appState));
      const snap = discarded.snapshotBefore;
      if (discarded.entity === 'vocab' && discarded.operation === 'create') {
        next.customVocab = next.customVocab.filter((v) => v.id !== discarded.entityId);
        delete next.statusMap[discarded.entityId];
      } else if (discarded.entity === 'vocab' && discarded.operation === 'delete' && snap && snap.vocab) {
        const restored = sanitizeState({ customVocab: [snap.vocab] }).customVocab[0];
        if (restored && !next.customVocab.some((v) => v.id === restored.id)) {
          next.customVocab.unshift(restored);
        }
        if (snap.status === 'mastered' || snap.status === 'review') {
          next.statusMap[discarded.entityId] = snap.status;
        }
      } else if (discarded.entity === 'status' && snap) {
        if (snap.status === 'mastered' || snap.status === 'review') {
          next.statusMap[discarded.entityId] = snap.status;
        } else {
          delete next.statusMap[discarded.entityId];
        }
      } else if (discarded.entity === 'mistake' && discarded.operation === 'delete' && snap && snap.mistake) {
        const restored = sanitizeState({ customMistakes: [snap.mistake] }).customMistakes[0];
        if (restored && !next.customMistakes.some((m) => m.id === restored.id)) {
          next.customMistakes.unshift(restored);
        }
      } else if (discarded.entity === 'grammar' && discarded.operation === 'delete' && snap && snap.grammar) {
        const restored = sanitizeState({ customGrammar: [snap.grammar] }).customGrammar[0];
        if (restored && !next.customGrammar.some((g) => g.id === restored.id)) {
          next.customGrammar.unshift(restored);
        }
      }

      await persistAccountLocally(user.uid, next, get().remoteVersion);
      set({
        appState: next,
        outboxItems: remaining,
        syncStatus: deriveSyncStatusFromOutbox(remaining, get().isOnline, get().sessionExpired)
      });
      broadcastSyncMessage('state_updated', user.uid);
      showToast('Đã bỏ thay đổi khỏi hàng đợi đồng bộ.', '🗑️');

      if (navigator.onLine && !get().sessionExpired) {
        void get().revalidateInBackground();
      }
    },

    forceFirestoreSyncNow: async () => {
      const user = get().authUser;
      if (!user) return;
      if (get().outboxItems.length > 0) {
        await get().flushOutboxNow({ manual: true, forceIgnoreBackoff: true });
        return;
      }
      await persistSnapshotToCloud(user.uid, get().appState, false);
    },

    flushPendingCloudSave: async () => {
      const user = get().authUser;
      if (!user) return;
      if (get().outboxItems.some((it) => it.status === 'pending')) {
        await get().flushOutboxNow();
      }
      if (snapshotDirty && navigator.onLine && !get().sessionExpired) {
        if (debouncedSaveTimer !== null) {
          clearTimeout(debouncedSaveTimer);
          debouncedSaveTimer = null;
        }
        await persistSnapshotToCloud(user.uid, get().appState, true);
      }
    },

    hasPendingOutboxWork: () => hasPendingOrFailedOutbox(get().outboxItems),

    logoutAccount: async () => {
      // Immediately stop any active sync timers, abort requests, and tear down listeners
      // IMPORTANT: Account A's IndexedDB outbox items remain strictly untouched in Account A's partition!
      stopRemoteListenersAndTimers();
      sessionIsolation.teardownAll();
      await signOutAccount();

      const guestState = loadGuestLocalState();
      set({
        authUser: null,
        authLoading: false,
        initialDataLoading: false,
        backgroundRefetching: false,
        sessionExpired: false,
        outboxItems: [],
        remoteVersion: 0,
        appState: guestState,
        syncStatus: 'idle',
        syncError: null,
        lastSyncedAt: null
      });
      setCloudSyncStatus('disconnected');
      showToast('Đã đăng xuất an toàn! Dữ liệu & hàng đợi tài khoản đã được cô lập riêng.', '👋');
    }
  };
});
