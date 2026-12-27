import './styles/main.css';
import { getAllVocab, getDailyDoneCount } from './core/state-ops';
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
import { speakText as speakRaw } from './services/speech.service';
import { appStore, type MainTab } from './store/app.store';
import {
  closeAccountModal,
  closeAuthModal,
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
  switchAuthMode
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
import { initModalAccessibility, showToast } from './ui/ui-kit';
import {
  answerDailyQuiz,
  completeDailyGrammarStep,
  completeDailySpeakingStep,
  downloadDailyCalendarReminder,
  getSuggestedStartStep,
  nextDailyQuiz,
  rateDailyWord,
  renderDailyTab,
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
  setSpeakingDuration,
  stopAllSpeakingTimers,
  toggleSpeakingKeyword,
  toggleSpeakingTimer
} from './ui/views/speaking.view';
import {
  deleteCustomVocab,
  flipFlashcard,
  initVocabKeyboardShortcuts,
  nextFlashcard,
  onVocabFilterChange,
  prepareQuickStudyUnmastered,
  prevFlashcard,
  renderVocabSection,
  resetVocabFilters,
  setCardStatusCurrent,
  setVocabCategory,
  setVocabMode,
  setWordStatus,
  shuffleFlashcards,
  speakCurrentCard
} from './ui/views/vocab.view';
import { hydrateStaticIcons, iconSvg } from './utils/icons';

function applyTheme(): void {
  const dark = Boolean(appStore.getState().appState.darkMode);
  document.documentElement.classList.toggle('dark', dark);
  const icon = dark ? iconSvg('sun', 'w-4 h-4') : iconSvg('moon', 'w-4 h-4');
  const label = dark ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối';
  document.querySelectorAll('#dark-mode-btn, .dark-mode-btn-mirror').forEach((btn) => {
    btn.innerHTML = icon;
    btn.setAttribute('aria-label', label);
  });
}

function toggleDarkMode(): void {
  appStore.getState().updateAppState(
    (draft) => {
      draft.darkMode = !draft.darkMode;
    },
    { triggerSync: true }
  );
  applyTheme();
}

function applySpeechRateUI(): void {
  const rate = appStore.getState().appState.speechRate;
  const b08 = document.getElementById('speed-08');
  const b10 = document.getElementById('speed-10');
  const activeCls = 'px-2 py-1 rounded-lg bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs transition';
  const idleCls = 'px-2 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition';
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
  showToast(`Tốc độ đọc: ${safeRate}x`, '🔊');
}

function speakText(text: string): void {
  speakRaw(text, appStore.getState().appState.speechRate || 1.0, () => {
    showToast('Trình duyệt không hỗ trợ phát âm tự động', '⚠️');
  });
}

function updateGlobalCounters(): void {
  const { appState } = appStore.getState();
  const all = getAllVocab(appState);
  const navCount = document.getElementById('nav-vocab-count');
  if (navCount) navCount.textContent = String(all.length);

  const navDaily = document.getElementById('nav-daily-badge');
  if (navDaily) {
    const doneCount = getDailyDoneCount(appStore.getState().ensureTodayRecord());
    navDaily.textContent = doneCount === 4 ? '✓ 4/4' : `${doneCount}/4`;
    navDaily.className =
      doneCount === 4
        ? 'text-[11px] px-1.5 py-0.5 rounded-md bg-emerald-500 text-white font-bold'
        : 'text-[11px] px-1.5 py-0.5 rounded-md bg-amber-400/25 text-amber-700 dark:text-amber-300 font-bold';
  }

  (['spotFix', 'gapFill', 'reflex'] as const).forEach((m) => {
    const badge = document.getElementById(`best-${m}`);
    if (badge) {
      const val = appState.bestScores[m];
      badge.textContent = val ? `Tốt nhất: ${val}` : 'Chưa làm';
      badge.className = val
        ? 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
        : 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
    }
  });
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
  if (prevTab === 'daily' && tab !== 'daily') {
    stopDailySessionClock(false);
    stopDailySpeakTimer();
  }
  if (prevTab === 'speaking' && tab !== 'speaking') {
    stopAllSpeakingTimers();
  }

  appStore.getState().setCurrentTab(tab);

  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
  document.getElementById(`tab-${tab}`)?.classList.remove('hidden');

  document.querySelectorAll<HTMLElement>('.main-tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.setAttribute('aria-selected', String(active));
    btn.className = active
      ? 'main-tab-btn eb-btn-touch shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 text-white shadow-sm transition'
      : 'main-tab-btn eb-btn-touch shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition';
  });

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
  showToast('Bắt đầu ôn Flashcard các từ chưa thuộc!', '🃏');
}

// Register typed handlers onto window for HTML event attributes
const globalHandlers = {
  toggleDarkMode,
  setSpeechRate,
  speakText,
  switchMainTab,
  openVocabCategory,
  openDailyProgram,
  quickStudyUnmastered,

  // Auth & Account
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
  setVocabMode,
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

  // GitHub Gist Sync (Secondary / Guest Cloud Sync)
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
  initModalAccessibility();
  initVocabKeyboardShortcuts();

  bindGistStore({
    getState: () => appStore.getState().appState,
    replaceStateFromCloud: (merged) => appStore.getState().replaceAppState(merged, { triggerSync: false }),
    isFirebaseLoggedIn: () => Boolean(appStore.getState().authUser)
  });
  loadGistConfig();
  updateCloudModalUI();

  // Reactive Zustand subscriber: keeps theme, counters, auth bar, and active view in sync
  let prevState = appStore.getState();
  appStore.subscribe((next) => {
    const authChanged =
      next.authUser !== prevState.authUser ||
      next.authLoading !== prevState.authLoading ||
      next.syncStatus !== prevState.syncStatus;
    const dataChanged = next.appState !== prevState.appState;
    prevState = next;

    if (authChanged) {
      renderHeaderAuthUI();
      renderAccountModalContent();
    }
    if (dataChanged) {
      applyTheme();
      applySpeechRateUI();
      updateGlobalCounters();
      if (next.currentTab === 'dashboard') renderDashboard();
      else if (authChanged) renderCurrentTab();
    }
  });

  appStore.getState().ensureTodayRecord();
  applyTheme();
  applySpeechRateUI();
  renderHeaderAuthUI();
  updateGlobalCounters();
  switchMainTab('dashboard');

  // Firebase Auth listener (per-account isolation + auto-migration + real-time Firestore sync)
  subscribeAuthState((user) => {
    void appStore.getState().handleAuthUserChanged(user).then(() => {
      renderHeaderAuthUI();
      renderAccountModalContent();
      applyTheme();
      applySpeechRateUI();
      updateGlobalCounters();
      renderCurrentTab();
    });
  });

  // Visibility & online listeners for clean cloud flushing
  document.addEventListener('visibilitychange', () => {
    const { authUser } = appStore.getState();
    if (document.visibilityState === 'hidden') {
      if (authUser) void appStore.getState().flushPendingCloudSave();
      else flushGistIfDirty();
    } else if (document.visibilityState === 'visible') {
      if (!authUser && isGistConnectedAndAuto()) {
        void pullFromCloud(false);
      }
    }
  });

  window.addEventListener('online', () => {
    const { authUser } = appStore.getState();
    if (authUser) {
      void appStore.getState().flushPendingCloudSave();
    } else if (isGistConnectedAndAuto()) {
      void pullFromCloud(false);
    }
  });

  if ('speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
  }

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW register error:', err));
  }

  // Only pull Gist on startup if not logged into Firebase
  if (!appStore.getState().firebaseConfigured && isGistConnectedAndAuto()) {
    void pullFromCloud(false);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
