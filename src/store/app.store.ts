import { createStore } from 'zustand/vanilla';
import type { Unsubscribe } from 'firebase/firestore';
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
import {
  loadAccountBundleFromFirestore,
  saveAccountStateToFirestore,
  subscribeAccountState
} from '../services/firestore.service';
import { AccountScopedCache, sessionIsolation } from '../services/account-isolation';
import { markGistDirtyAndSchedulePush, setCloudSyncStatus } from '../services/gist-sync.service';
import { showToast } from '../ui/ui-kit';

export type MainTab = 'dashboard' | 'daily' | 'vocab' | 'grammar' | 'quiz' | 'speaking';
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

export interface EngBoostStoreState {
  authUser: AuthUser | null;
  authLoading: boolean;
  firebaseConfigured: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  appState: AppState;
  currentTab: MainTab;

  // Actions
  setCurrentTab: (tab: MainTab) => void;
  updateAppState: (updater: (draft: AppState) => void, options?: { triggerSync?: boolean }) => void;
  replaceAppState: (nextState: AppState, options?: { triggerSync?: boolean }) => void;
  ensureTodayRecord: () => DailyRecord;
  importPersonalCurriculumPack: () => Promise<void>;
  handleAuthUserChanged: (user: AuthUser | null) => Promise<void>;
  forceFirestoreSyncNow: () => Promise<void>;
  flushPendingCloudSave: () => Promise<void>;
  logoutAccount: () => Promise<void>;
}

let firestoreUnsub: Unsubscribe | null = null;
let firestoreDebounceTimer: number | null = null;
let firestoreDirty = false;
let firestoreWriting = false;
const accountStateCache = new AccountScopedCache<AppState>('app-state');

/**
 * Pure helper to read localStorage safely for a given key.
 */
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

/**
 * Load initial guest/legacy state from localStorage cleanly.
 */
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

/**
 * Load per-account local cache + optional one-time legacy/guest migration on first login.
 */
export function loadAndMigrateAccountLocalState(uid: string): { state: AppState; migratedLegacy: boolean } {
  const accountKey = getAccountStorageKey(uid);
  const flagKey = getMigrationFlagKey(uid);
  let accountState = readStorageKey(accountKey);
  let migratedLegacy = false;

  const alreadyMigrated = localStorage.getItem(flagKey) === '1';
  if (!alreadyMigrated) {
    const legacy = readStorageKey(LEGACY_STORAGE_KEY);
    const guest = readStorageKey(GUEST_STORAGE_KEY);
    const sourceLocal =
      legacy && guest
        ? mergeAppStates(guest, legacy)
        : guest || legacy;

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

  let finalState = accountState || createDefaultState();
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

function stopFirestoreSyncListeners(): void {
  if (firestoreUnsub) {
    firestoreUnsub();
    firestoreUnsub = null;
  }
  if (firestoreDebounceTimer !== null) {
    clearTimeout(firestoreDebounceTimer);
    firestoreDebounceTimer = null;
  }
  firestoreDirty = false;
}

export const appStore = createStore<EngBoostStoreState>((set, get) => {
  async function persistToFirestore(uid: string, stateToSave: AppState, silent = true): Promise<void> {
    if (firestoreWriting) {
      firestoreDirty = true;
      return;
    }
    firestoreWriting = true;
    firestoreDirty = false;
    set({ syncStatus: 'syncing', syncError: null });
    setCloudSyncStatus('syncing');

    try {
      await saveAccountStateToFirestore(uid, stateToSave);
      const syncedAt = new Date().toISOString();
      set({ syncStatus: 'synced', syncError: null, lastSyncedAt: syncedAt });
      setCloudSyncStatus('synced');
      if (!silent) showToast('Đã đồng bộ dữ liệu lên tài khoản Firebase!', '☁️');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi đồng bộ Firestore';
      const isOffline = !navigator.onLine;
      set({ syncStatus: isOffline ? 'offline' : 'error', syncError: msg });
      setCloudSyncStatus('error');
      firestoreDirty = true;
      if (!silent) showToast(`Lỗi đồng bộ tài khoản: ${msg}`, '❌');
    } finally {
      firestoreWriting = false;
      const currentUid = get().authUser?.uid;
      if (firestoreDirty && currentUid === uid && navigator.onLine) {
        scheduleFirestorePush(uid);
      }
    }
  }

  function scheduleFirestorePush(uid: string): void {
    firestoreDirty = true;
    if (firestoreDebounceTimer !== null) clearTimeout(firestoreDebounceTimer);
    firestoreDebounceTimer = window.setTimeout(() => {
      firestoreDebounceTimer = null;
      const latest = get();
      if (latest.authUser?.uid === uid && firestoreDirty) {
        void persistToFirestore(uid, latest.appState, true);
      }
    }, 2500);
  }

  const initialGuest = loadGuestLocalState();

  return {
    authUser: null,
    authLoading: isFirebaseConfigured(),
    firebaseConfigured: isFirebaseConfigured(),
    syncStatus: 'idle',
    syncError: null,
    lastSyncedAt: null,
    appState: initialGuest,
    currentTab: 'dashboard',

    setCurrentTab: (tab) => set({ currentTab: tab }),

    updateAppState: (updater, options = {}) => {
      const { triggerSync = true } = options;
      const prev = get().appState;
      const next: AppState = sanitizeState(structuredClone(prev));
      updater(next);
      next.updatedAt = new Date().toISOString();

      const uid = get().authUser?.uid ?? null;
      writeStorageKey(getAccountStorageKey(uid), next);
      if (!uid) {
        // Keep legacy key mirrored for Guest backward compatibility
        writeStorageKey(LEGACY_STORAGE_KEY, next);
      }
      set({ appState: next });

      if (triggerSync) {
        if (uid) {
          scheduleFirestorePush(uid);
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
      if (!uid) writeStorageKey(LEGACY_STORAGE_KEY, next);
      set({ appState: next });

      if (triggerSync) {
        if (uid) scheduleFirestorePush(uid);
        else markGistDirtyAndSchedulePush();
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
      set({ appState: next });
      return freshRecord;
    },

    importPersonalCurriculumPack: async () => {
      const current = get().appState;
      const enriched = mergePersonalCurriculumPack(current);
      const uid = get().authUser?.uid ?? null;
      writeStorageKey(getAccountStorageKey(uid), enriched);
      if (!uid) writeStorageKey(LEGACY_STORAGE_KEY, enriched);
      set({ appState: enriched });

      if (uid) {
        await persistToFirestore(uid, enriched, true);
        showToast('Đã nạp & lưu 132 từ, 16 lỗi, 6 ngữ pháp & 10 bài nói vào Firestore của bạn!', '🎉', {
          durationMs: 4500
        });
      } else {
        markGistDirtyAndSchedulePush();
        showToast('Đã nạp bộ 132 từ vựng, 16 lỗi, 6 ngữ pháp & 10 bài nói!', '🎉');
      }
    },

    handleAuthUserChanged: async (user) => {
      stopFirestoreSyncListeners();
      const { generation: gen } = sessionIsolation.beginSession(user?.uid ?? null);

      if (!user) {
        // Clean logout / guest state: strictly isolate from any previous authenticated user
        const guestState = loadGuestLocalState();
        set({
          authUser: null,
          authLoading: false,
          appState: guestState,
          syncStatus: 'idle',
          syncError: null,
          lastSyncedAt: null
        });
        setCloudSyncStatus('disconnected');
        return;
      }

      // User logged in: isolate storage by uid + migrate legacy local progress on first login
      const { state: localAccountState, migratedLegacy } = loadAndMigrateAccountLocalState(user.uid);
      accountStateCache.set(user.uid, localAccountState);
      set({
        authUser: user,
        authLoading: false,
        appState: localAccountState,
        syncStatus: 'syncing',
        syncError: null
      });
      setCloudSyncStatus('syncing');

      try {
        const remoteState = await loadAccountBundleFromFirestore(user);
        if (gen !== sessionIsolation.getGeneration()) return;

        let finalState = localAccountState;
        let shouldWriteBack = false;
        let autoImportedPersonalPack = false;

        if (remoteState) {
          finalState = mergeAppStates(localAccountState, remoteState);
          shouldWriteBack = !areStatesEqualIgnoringTimestamp(finalState, remoteState);
        } else {
          shouldWriteBack = true;
        }

        if (!finalState.personalPackImported && (remoteState !== null || migratedLegacy)) {
          finalState = mergePersonalCurriculumPack(finalState);
          shouldWriteBack = true;
          autoImportedPersonalPack = true;
        }

        writeStorageKey(getAccountStorageKey(user.uid), finalState);
        accountStateCache.set(user.uid, finalState);
        set({ appState: finalState });

        if (shouldWriteBack) {
          await saveAccountStateToFirestore(user.uid, finalState);
        }
        if (gen !== sessionIsolation.getGeneration()) return;

        set({
          syncStatus: 'synced',
          syncError: null,
          lastSyncedAt: new Date().toISOString()
        });
        setCloudSyncStatus('synced');

        if (autoImportedPersonalPack) {
          showToast(
            'Đã nạp toàn bộ 132 từ vựng, 16 lỗi, 6 ngữ pháp & 10 bài nói vào Firestore tài khoản của bạn!',
            '🎉',
            { durationMs: 4800 }
          );
        } else if (migratedLegacy) {
          showToast('Đã tự động nhập dữ liệu học cũ vào tài khoản của bạn!', '🎉', { durationMs: 4200 });
        }

        // Subscribe to real-time cross-device updates for this uid & register with sessionIsolation
        firestoreUnsub = subscribeAccountState(
          user.uid,
          (incomingRemote) => {
            if (gen !== sessionIsolation.getGeneration()) return;
            const currentLocal = get().appState;
            if (areStatesEqualIgnoringTimestamp(currentLocal, incomingRemote)) return;
            const merged = mergeAppStates(currentLocal, incomingRemote);
            writeStorageKey(getAccountStorageKey(user.uid), merged);
            accountStateCache.set(user.uid, merged);
            set({
              appState: merged,
              syncStatus: 'synced',
              lastSyncedAt: new Date().toISOString()
            });
            setCloudSyncStatus('synced');
          },
          (err) => {
            if (gen !== sessionIsolation.getGeneration()) return;
            console.warn('Firestore snapshot error:', err);
            set({ syncStatus: 'error', syncError: err.message });
            setCloudSyncStatus('error');
          }
        );
        sessionIsolation.registerListener(() => {
          if (firestoreUnsub) {
            firestoreUnsub();
            firestoreUnsub = null;
          }
        });
      } catch (err) {
        if (gen !== sessionIsolation.getGeneration()) return;
        const msg = err instanceof Error ? err.message : 'Lỗi kết nối Firestore';
        set({
          syncStatus: navigator.onLine ? 'error' : 'offline',
          syncError: msg
        });
        setCloudSyncStatus('error');
        showToast(`Chưa thể tải dữ liệu Cloud: ${msg}`, '⚠️');
      }
    },

    forceFirestoreSyncNow: async () => {
      const user = get().authUser;
      if (!user) return;
      await persistToFirestore(user.uid, get().appState, false);
    },

    flushPendingCloudSave: async () => {
      const user = get().authUser;
      if (!user || !firestoreDirty) return;
      if (firestoreDebounceTimer !== null) {
        clearTimeout(firestoreDebounceTimer);
        firestoreDebounceTimer = null;
      }
      await persistToFirestore(user.uid, get().appState, true);
    },

    logoutAccount: async () => {
      const user = get().authUser;
      if (user && firestoreDirty) {
        await get().flushPendingCloudSave();
      }
      stopFirestoreSyncListeners();
      sessionIsolation.teardownAll();
      await signOutAccount();
      // Reset state immediately for responsive UX (listener will also confirm)
      const guestState = loadGuestLocalState();
      set({
        authUser: null,
        authLoading: false,
        appState: guestState,
        syncStatus: 'idle',
        syncError: null,
        lastSyncedAt: null
      });
      setCloudSyncStatus('disconnected');
      showToast('Đã đăng xuất an toàn! Dữ liệu tài khoản đã được tách riêng.', '👋');
    }
  };
});
