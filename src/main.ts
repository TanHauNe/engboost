import './styles/main.css';
import {
  ensureToastProvider,
  initModalPortal,
  mountThemeToggles,
  showToast
} from './components/ui';
import {
  formatBestScoreForMode,
  getAllGrammar,
  getAllMistakes,
  getAllSpeaking,
  getAllSpotFixQuestions,
  getAllVocab,
  getDailyDoneCount
} from './core/state-ops';
import { GAP_FILL_DIALOGUE, GAP_FILL_PRACTICAL } from './data/curriculum';
import { syncLegacyDarkModeIfUnset, useTheme, type ThemeMode } from './hooks/use-theme';
import { sessionIsolation } from './services/account-isolation';
import { subscribeAuthState } from './services/auth.service';
import {
  bindGistStore,
  checkCloudToken,
  closeCloudSyncModal,
  connectAndSyncCloud,
  copyCloudGistId,
  disconnectCloudSync,
  flushGistIfDirty,
  isGistConnectedAndAuto,
  loadGistConfig,
  onCloudAutoSyncToggle,
  openCloudSyncModal,
  pullFromCloud,
  pushToCloud,
  toggleCloudTokenVisibility,
  updateCloudModalUI
} from './services/gist-sync.service';
import { initSpeechVoices, speakText as speakRaw } from './services/speech.service';
import { appStore, registerReAuthPromptHandler, type MainTab } from './store/app.store';
import {
  closeAccountModal,
  closeAuthModal,
  closeHeaderMenu,
  handleAccountSyncNow,
  handleEmailLoginSubmit,
  handleEmailRegisterSubmit,
  handleGoogleSignInClick,
  handleImportPersonalPack,
  handleLogoutClick,
  handlePasswordResetSubmit,
  openAccountModal,
  openAuthModal,
  renderAccountModalContent,
  renderHeaderAuthUI,
  switchAuthMode,
  toggleHeaderMenu
} from './ui/auth-modal';
import {
  clearGeminiInput,
  closeBackupModal,
  closeGeminiModal,
  closeImportModal,
  confirmGeminiImport,
  copyGeminiPrompt,
  exportFullBackup,
  exportVocab,
  handleAddSingleWord,
  handleBulkImport,
  handleRestoreBackup,
  loadSampleGeminiJson,
  openBackupModal,
  openGeminiModal,
  openImportModal,
  parseGeminiInput,
  switchModalTab,
  toggleGeminiItem,
  updateBulkPreview
} from './ui/modals';
import {
  answerDailyQuiz,
  closeDailyReminderPopover,
  completeDailyGrammarStep,
  completeDailySpeakingStep,
  downloadDailyCalendarReminder,
  getSuggestedStartStep,
  nextDailyQuiz,
  rateDailyWord,
  renderDailyTab,
  resetDailyRuntime,
  resetDailySpeakTimer,
  restartDailyQuiz,
  selectDailyVocab,
  setDailyReminderTime,
  setDailyStep,
  setDailyTargetMinutes,
  speakDailySentence,
  startDailySessionClock,
  stopDailySessionClock,
  stopDailySpeakTimer,
  syncDailyActiveStepToNextIncomplete,
  toggleDailyReminderPopover,
  toggleDailySessionClock,
  toggleDailySpeakKeyword,
  toggleDailySpeakTimer,
  toggleDailyVocabFlip
} from './ui/views/daily.view';
import { renderDashboard } from './ui/views/dashboard.view';
import {
  deleteCustomGrammar,
  deleteCustomMistake,
  renderGrammarSection,
  setGrammarSubTab
} from './ui/views/grammar.view';
import {
  answerReflex,
  answerSpotFix,
  checkGapD,
  checkGapP,
  markReflexWordMastered,
  nextReflex,
  nextSpotFix,
  renderQuizSection,
  renderReflexQuiz,
  resetGapD,
  resetGapP,
  resetPracticeRuntime,
  resetSpotFix,
  setGapDialogue,
  setGapPractical,
  setQuizMode,
  setReflexCategory,
  setReflexMode,
  startReflexQuiz
} from './ui/views/practice.view';
import {
  renderSpeakingSection,
  resetSpeakingTimer,
  selectSpeakingCard,
  setSpeakingDuration,
  stepSpeakingCard,
  stopAllSpeakingTimers,
  toggleSpeakingKeyword,
  toggleSpeakingTimer
} from './ui/views/speaking.view';
import {
  deleteCustomVocab,
  flipFlashcard,
  initVocabKeyboardShortcuts,
  loadMoreVocab,
  nextFlashcard,
  nextVocabPage,
  onVocabFilterChange,
  prepareQuickStudyUnmastered,
  prevFlashcard,
  prevVocabPage,
  renderVocabSection,
  resetVocabFilters,
  resetVocabRuntime,
  setCardStatusCurrent,
  setVocabCategory,
  setVocabDensity,
  setVocabMode,
  setWordStatus,
  showAllVocab,
  shuffleFlashcards,
  speakCurrentCard,
  toggleVocabCardExpand
} from './ui/views/vocab.view';
import {
  closeSyncQueueModal,
  handleDiscardOutboxItem,
  handleRetryOutboxItem,
  handleSyncNowFromModal,
  openSyncQueueModal,
  renderNetworkSyncUI,
  renderSyncQueueModalContent
} from './ui/sync-status';

import { hydrateStaticIcons } from './utils/icons';

function setAppThemeMode(mode: ThemeMode): void {
  const theme = useTheme();
  const snap = theme.setMode(mode);
  appStore.getState().updateAppState(
    (draft) => {
      draft.darkMode = snap.resolved === 'dark';
    },
    { triggerSync: true }
  );
}

function cycleAppThemeMode(): void {
  const theme = useTheme();
  const snap = theme.cycleMode();
  appStore.getState().updateAppState(
    (draft) => {
      draft.darkMode = snap.resolved === 'dark';
    },
    { triggerSync: true }
  );
}

function toggleDarkMode(): void {
  const theme = useTheme();
  const next: ThemeMode = theme.resolved === 'dark' ? 'light' : 'dark';
  setAppThemeMode(next);
}

function applySpeechRateUI(): void {
  const rate = appStore.getState().appState.speechRate;
  const b08 = document.getElementById('speed-08');
  const b10 = document.getElementById('speed-10');
  const activeCls =
    'nested-inner px-2 h-7 text-xs font-semibold num bg-[var(--bg-surface)] text-[var(--accent-brand)] shadow-xs transition';
  const idleCls =
    'nested-inner px-2 h-7 text-xs font-semibold num text-[var(--text-muted)] hover:text-[var(--text-primary)] transition';
  if (b08 && b10) {
    b08.className = rate === 0.8 ? activeCls : idleCls;
    b10.className = rate === 1.0 ? activeCls : idleCls;
    b08.setAttribute('aria-pressed', String(rate === 0.8));
    b10.setAttribute('aria-pressed', String(rate === 1.0));
  }
}

function setSpeechRate(rate: number): void {
  const safeRate: 0.8 | 1.0 = rate === 0.8 ? 0.8 : 1.0;
  appStore.getState().updateAppState(
    (draft) => {
      draft.speechRate = safeRate;
    },
    { triggerSync: true }
  );
  applySpeechRateUI();
  renderCurrentTab();
  showToast(`Tốc độ đọc: ${safeRate}x`, 'volume2');
}

function speakText(text: string): void {
  speakRaw(text, appStore.getState().appState.speechRate || 1.0, (reason) => {
    showToast(reason, 'alertTriangle', { durationMs: 4200, variant: 'warning' });
  });
}

function updateGlobalCounters(): void {
  const { appState, currentTab } = appStore.getState();
  const all = getAllVocab(appState);
  const navCount = document.getElementById('nav-vocab-count');
  if (navCount) {
    navCount.textContent = String(all.length);
    navCount.className =
      currentTab === 'vocab'
        ? 'eb-badge eb-badge-sm eb-badge-glass num'
        : 'eb-badge eb-badge-sm eb-badge-neutral num';
  }

  const navDaily = document.getElementById('nav-daily-badge');
  if (navDaily) {
    const doneCount = getDailyDoneCount(appStore.getState().ensureTodayRecord());
    navDaily.textContent = `${doneCount}/4`;
    navDaily.className =
      doneCount === 4
        ? 'eb-badge eb-badge-sm eb-badge-solid-success num'
        : currentTab === 'daily'
          ? 'eb-badge eb-badge-sm eb-badge-glass-amber num'
          : 'eb-badge eb-badge-sm eb-badge-warning num';
  }

  const expectedTotals: Record<'spotFix' | 'gapFill' | 'reflex', number> = {
    spotFix: getAllSpotFixQuestions(appState).length,
    gapFill: GAP_FILL_DIALOGUE.items.length + GAP_FILL_PRACTICAL.length,
    reflex: 10
  };

  (['spotFix', 'gapFill', 'reflex'] as const).forEach((m) => {
    const badge = document.getElementById(`best-${m}`);
    if (badge) {
      const val = appState.bestScores[m];
      badge.textContent = formatBestScoreForMode(val, expectedTotals[m]);
      badge.className = val
        ? 'eb-badge eb-badge-sm eb-badge-success num'
        : 'eb-badge eb-badge-sm eb-badge-neutral num';
    }
  });

  const footerEl = document.getElementById('footer-vocab-summary');
  if (footerEl) {
    const grammarCount = getAllGrammar(appState).length;
    const mistakeCount = getAllMistakes(appState).length;
    const speakingCount = getAllSpeaking(appState).length;
    footerEl.textContent = `EngBoost • Lộ trình Giao tiếp Thực chiến (${all.length} từ vựng, ${grammarCount} ngữ pháp, ${mistakeCount} lỗi Việt–Anh & ${speakingCount} chủ đề nói)`;
  }
}

function renderCurrentTab(): void {
  const tab = appStore.getState().currentTab;
  if (tab === 'dashboard') renderDashboard();
  else if (tab === 'daily') renderDailyTab();
  else if (tab === 'vocab') renderVocabSection();
  else if (tab === 'grammar') renderGrammarSection();
  else if (tab === 'quiz') renderQuizSection();
  else if (tab === 'speaking') renderSpeakingSection();
}

function switchMainTab(tab: MainTab): void {
  const prevTab = appStore.getState().currentTab;
  closeHeaderMenu(false);
  if (prevTab === 'daily' && tab !== 'daily') {
    stopDailySessionClock(false);
    stopDailySpeakTimer();
    closeDailyReminderPopover(false);
  }
  if (prevTab === 'speaking' && tab !== 'speaking') {
    stopAllSpeakingTimers();
  }
  if (tab === 'daily' && prevTab !== 'daily') {
    syncDailyActiveStepToNextIncomplete();
  }

  appStore.getState().setCurrentTab(tab);

  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
  document.getElementById(`tab-${tab}`)?.classList.remove('hidden');

  document.querySelectorAll<HTMLElement>('.main-tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.setAttribute('aria-selected', String(active));
    btn.className = active
      ? 'main-tab-btn ui-btn ui-btn-primary ui-btn-md shrink-0 whitespace-nowrap'
      : 'main-tab-btn ui-btn ui-btn-ghost ui-btn-md shrink-0 whitespace-nowrap';
  });

  updateGlobalCounters();
  renderCurrentTab();
}

function openVocabCategory(cat: string): void {
  setVocabCategory(cat);
  switchMainTab('vocab');
}

function openDailyProgram(): void {
  setDailyStep(getSuggestedStartStep());
  switchMainTab('daily');
  startDailySessionClock();
}

function quickStudyUnmastered(): void {
  prepareQuickStudyUnmastered();
  switchMainTab('vocab');
  shuffleFlashcards(false);
  showToast('Bắt đầu ôn Flashcard các từ chưa thuộc!', 'layers');
}

const globalHandlers = {
  toggleDarkMode,
  setAppThemeMode,
  cycleAppThemeMode,
  openSyncQueueModal,
  closeSyncQueueModal,
  handleSyncNowFromModal,
  handleRetryOutboxItem,
  handleDiscardOutboxItem,
  setSpeechRate,
  speakText,
  switchMainTab,
  openVocabCategory,
  openDailyProgram,
  quickStudyUnmastered,

  // Auth & Account & Header Dropdown
  toggleHeaderMenu,
  closeHeaderMenu,
  openAuthModal,
  closeAuthModal,
  switchAuthMode,
  openAccountModal,
  closeAccountModal,
  handleEmailLoginSubmit,
  handleEmailRegisterSubmit,
  handleGoogleSignInClick,
  handlePasswordResetSubmit,
  handleAccountSyncNow,
  handleImportPersonalPack,
  handleLogoutClick,

  // Daily
  toggleDailyReminderPopover,
  closeDailyReminderPopover,
  setDailyStep,
  startDailySessionClock,
  toggleDailySessionClock,
  setDailyTargetMinutes,
  setDailyReminderTime,
  downloadDailyCalendarReminder,
  selectDailyVocab,
  toggleDailyVocabFlip,
  rateDailyWord,
  restartDailyQuiz,
  answerDailyQuiz,
  nextDailyQuiz,
  speakDailySentence,
  completeDailyGrammarStep,
  toggleDailySpeakKeyword,
  toggleDailySpeakTimer,
  resetDailySpeakTimer,
  completeDailySpeakingStep,

  // Vocab
  setVocabCategory,
  setVocabDensity,
  setVocabMode,
  toggleVocabCardExpand,
  prevVocabPage,
  nextVocabPage,
  loadMoreVocab,
  showAllVocab,
  resetVocabFilters,
  onVocabFilterChange,
  setWordStatus,
  deleteCustomVocab,
  flipFlashcard,
  nextFlashcard,
  prevFlashcard,
  shuffleFlashcards,
  speakCurrentCard,
  setCardStatusCurrent,

  // Grammar
  setGrammarSubTab,
  deleteCustomMistake,
  deleteCustomGrammar,

  // Practice
  setQuizMode,
  answerSpotFix,
  nextSpotFix,
  resetSpotFix,
  setGapDialogue,
  setGapPractical,
  resetGapD,
  resetGapP,
  checkGapD,
  checkGapP,
  startReflexQuiz,
  renderReflexQuiz,
  setReflexCategory,
  setReflexMode,
  markReflexWordMastered,
  answerReflex,
  nextReflex,

  // Speaking
  selectSpeakingCard,
  stepSpeakingCard,
  toggleSpeakingKeyword,
  setSpeakingDuration,
  toggleSpeakingTimer,
  resetSpeakingTimer,

  // Modals
  openImportModal,
  closeImportModal,
  switchModalTab,
  handleAddSingleWord,
  updateBulkPreview,
  handleBulkImport,
  exportVocab,
  openGeminiModal,
  closeGeminiModal,
  copyGeminiPrompt,
  loadSampleGeminiJson,
  clearGeminiInput,
  parseGeminiInput,
  toggleGeminiItem,
  confirmGeminiImport,
  openBackupModal,
  closeBackupModal,
  exportFullBackup,
  handleRestoreBackup,

  // GitHub Gist Sync
  openCloudSyncModal,
  closeCloudSyncModal,
  toggleCloudTokenVisibility,
  copyCloudGistId,
  onCloudAutoSyncToggle,
  disconnectCloudSync,
  checkCloudToken,
  connectAndSyncCloud,
  pullFromCloud,
  pushToCloud
};

Object.assign(window, globalHandlers);

function bootstrap(): void {
  hydrateStaticIcons();
  ensureToastProvider();
  initModalPortal();
  initVocabKeyboardShortcuts();

  registerReAuthPromptHandler(() => openAuthModal('login'));

  // Register runtime view clearers so logout/account switches purge every timer & view cache immediately
  sessionIsolation.registerCacheClearer(() => {
    resetDailyRuntime();
    resetPracticeRuntime();
    stopAllSpeakingTimers();
    resetVocabRuntime();
  });

  syncLegacyDarkModeIfUnset(appStore.getState().appState.darkMode);
  mountThemeToggles();

  bindGistStore({
    getState: () => appStore.getState().appState,
    replaceStateFromCloud: (merged) => appStore.getState().replaceAppState(merged, { triggerSync: false }),
    isFirebaseLoggedIn: () => Boolean(appStore.getState().authUser)
  });
  loadGistConfig();
  updateCloudModalUI();

  let prevState = appStore.getState();
  appStore.subscribe((next) => {
    const authChanged =
      next.authUser !== prevState.authUser ||
      next.authLoading !== prevState.authLoading ||
      next.syncStatus !== prevState.syncStatus ||
      next.sessionExpired !== prevState.sessionExpired;
    const syncUiChanged =
      authChanged ||
      next.outboxItems !== prevState.outboxItems ||
      next.isOnline !== prevState.isOnline ||
      next.backgroundRefetching !== prevState.backgroundRefetching;
    const loadingChanged = next.initialDataLoading !== prevState.initialDataLoading;
    const outboxChanged = next.outboxItems !== prevState.outboxItems;
    const dataChanged = next.appState !== prevState.appState;
    prevState = next;

    if (authChanged) {
      renderHeaderAuthUI();
      updateCloudModalUI();
      renderAccountModalContent();
    }
    if (syncUiChanged) {
      renderNetworkSyncUI();
      renderSyncQueueModalContent();
    }
    if (dataChanged || loadingChanged || outboxChanged) {
      applySpeechRateUI();
      updateGlobalCounters();
      renderCurrentTab();
    }
  });

  appStore.getState().ensureTodayRecord();
  applySpeechRateUI();
  renderHeaderAuthUI();
  updateCloudModalUI();
  renderNetworkSyncUI();
  updateGlobalCounters();
  switchMainTab('dashboard');

  subscribeAuthState((user) => {
    void appStore.getState().handleAuthUserChanged(user).then(() => {
      renderHeaderAuthUI();
      updateCloudModalUI();
      renderNetworkSyncUI();
      renderAccountModalContent();
      applySpeechRateUI();
      updateGlobalCounters();
      renderCurrentTab();
    });
  });

  document.addEventListener('visibilitychange', () => {
    const { authUser } = appStore.getState();
    if (document.visibilityState === 'hidden') {
      if (authUser) void appStore.getState().flushPendingCloudSave();
      else flushGistIfDirty();
    } else if (document.visibilityState === 'visible') {
      if (authUser && navigator.onLine) {
        void appStore.getState().revalidateInBackground();
      } else if (!authUser && isGistConnectedAndAuto()) {
        void pullFromCloud(false);
      }
    }
  });

  window.addEventListener('online', () => {
    appStore.getState().setOnlineState(true);
    const { authUser } = appStore.getState();
    if (authUser) {
      void appStore.getState().flushOutboxNow().then(() => appStore.getState().flushPendingCloudSave());
    } else if (isGistConnectedAndAuto()) {
      void pullFromCloud(false);
    }
  });

  window.addEventListener('offline', () => {
    appStore.getState().setOnlineState(false);
  });

  initSpeechVoices();

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        // Warm ALL active production assets (entry, modulepreload vendor/firebase chunks, CSS)
        // into the SW cache so first-visit offline reload always boots cleanly
        if (typeof caches === 'undefined') return;
        const assetUrls = new Set<string>([window.location.href, './', './index.html', './manifest.json']);
        document
          .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href], link[rel="modulepreload"][href]')
          .forEach((el) => {
            if (el.href.startsWith(window.location.origin)) assetUrls.add(el.href);
          });
        document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => {
          if (el.src.startsWith(window.location.origin)) assetUrls.add(el.src);
        });
        if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
          performance.getEntriesByType('resource').forEach((entry) => {
            if (
              entry.name.startsWith(window.location.origin) &&
              !entry.name.includes('/api/') &&
              (entry.name.endsWith('.js') || entry.name.endsWith('.css'))
            ) {
              assetUrls.add(entry.name);
            }
          });
        }
        void caches.open('engboost-shell-v10').then((cache) =>
          Promise.all(
            Array.from(assetUrls).map((url) =>
              fetch(url, { credentials: 'same-origin' })
                .then((res) => (res.ok ? cache.put(url, res) : undefined))
                .catch(() => {
                  // Ignore individual cache warm-up errors (e.g., offline start)
                })
            )
          )
        );
      })
      .catch((err) => console.warn('SW register error:', err));
  }

  if (!appStore.getState().firebaseConfigured && isGistConnectedAndAuto()) {
    void pullFromCloud(false);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
