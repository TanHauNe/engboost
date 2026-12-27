// @ts-check
/**
 * Main application coordinator & bootstrap for EngBoost.
 * Owns single in-memory appState store, tab navigation, theme/speech controls,
 * global counters, Service Worker registration, and clean global handler bindings.
 */
(function initEngBoostApp(root) {
  'use strict';

  const S = root.EngBoostState;
  const U = root.EngBoostUtils;

  let appState = S.createDefaultState();
  let currentMainTab = 'dashboard';

  function getState() {
    return appState;
  }

  function getCurrentTab() {
    return currentMainTab;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(S.STORAGE_KEY);
      if (raw) {
        appState = S.sanitizeState(JSON.parse(raw));
      } else {
        appState = S.createDefaultState();
      }
      const today = U.getTodayKey();
      if (appState.lastStudyDate !== today) {
        const diff = U.diffDateKeys(appState.lastStudyDate, today);
        appState.streak = diff === 1 ? (appState.streak || 1) + 1 : 1;
        appState.lastStudyDate = today;
        saveState(false, false);
      }
    } catch (err) {
      console.warn('localStorage load error:', err);
      appState = S.createDefaultState();
    }
  }

  function saveState(refreshUI = true, triggerSync = true) {
    appState.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(S.STORAGE_KEY, JSON.stringify(appState));
    } catch (err) {
      console.warn('localStorage save error:', err);
      root.EngBoostUI?.showToast('Bộ nhớ trình duyệt đầy, không thể lưu cục bộ!', '⚠️');
    }
    if (refreshUI) {
      updateGlobalCounters();
      if (currentMainTab === 'dashboard') root.EngBoostDashboardView.renderDashboard();
    }
    if (triggerSync) {
      root.EngBoostCloudSync?.markDirtyAndSchedulePush();
    }
  }

  function ensureTodayRecord() {
    const key = U.getTodayKey();
    if (!appState.dailyHistory || typeof appState.dailyHistory !== 'object') {
      appState.dailyHistory = {};
    }
    if (!appState.dailyHistory[key]) {
      appState.dailyHistory[key] = S.createTodayRecord(appState, key);
      // Do NOT trigger a cloud push merely from opening the app on a new day
      saveState(false, false);
    }
    return appState.dailyHistory[key];
  }

  function applyTheme() {
    document.documentElement.classList.toggle('dark', Boolean(appState.darkMode));
    const icon = appState.darkMode ? '☀️' : '🌙';
    const label = appState.darkMode ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối';
    document.querySelectorAll('#dark-mode-btn, .dark-mode-btn-mirror').forEach(btn => {
      btn.textContent = icon;
      btn.setAttribute('aria-label', label);
    });
  }

  function toggleDarkMode() {
    appState.darkMode = !appState.darkMode;
    applyTheme();
    saveState(false, true);
  }

  function applySpeechRateUI() {
    const b08 = document.getElementById('speed-08');
    const b10 = document.getElementById('speed-10');
    const activeCls = 'px-2 py-1 rounded-lg bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs transition';
    const idleCls = 'px-2 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition';
    if (b08 && b10) {
      b08.className = appState.speechRate === 0.8 ? activeCls : idleCls;
      b10.className = appState.speechRate === 1.0 ? activeCls : idleCls;
      b08.setAttribute('aria-pressed', String(appState.speechRate === 0.8));
      b10.setAttribute('aria-pressed', String(appState.speechRate === 1.0));
    }
  }

  function setSpeechRate(rate) {
    appState.speechRate = rate === 0.8 ? 0.8 : 1.0;
    applySpeechRateUI();
    saveState(false, true);
    if (currentMainTab === 'speaking') root.EngBoostSpeakingView.renderSpeakingSection();
    if (currentMainTab === 'daily') root.EngBoostDailyView.renderDailyTab();
    root.EngBoostUI.showToast(`Tốc độ đọc: ${appState.speechRate}x`, '🔊');
  }

  function speakText(text) {
    root.EngBoostSpeech.speakText(text, appState.speechRate || 1.0);
  }

  function updateGlobalCounters() {
    const all = S.getAllVocab(appState);
    const navCount = document.getElementById('nav-vocab-count');
    if (navCount) navCount.textContent = String(all.length);

    const navDaily = document.getElementById('nav-daily-badge');
    if (navDaily) {
      const doneCount = S.getDailyDoneCount(ensureTodayRecord());
      navDaily.textContent = doneCount === 4 ? '✓ 4/4' : `${doneCount}/4`;
      navDaily.className = doneCount === 4
        ? 'text-[11px] px-1.5 py-0.5 rounded-md bg-emerald-500 text-white font-bold'
        : 'text-[11px] px-1.5 py-0.5 rounded-md bg-amber-400/25 text-amber-700 dark:text-amber-300 font-bold';
    }

    ['spotFix', 'gapFill', 'reflex'].forEach(m => {
      const badge = document.getElementById(`best-${m}`);
      if (badge) {
        const val = appState.bestScores?.[m];
        badge.textContent = val ? `Tốt nhất: ${val}` : 'Chưa làm';
        badge.className = val
          ? 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
          : 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
      }
    });
  }

  function renderCurrentTab() {
    if (currentMainTab === 'dashboard') root.EngBoostDashboardView.renderDashboard();
    else if (currentMainTab === 'daily') root.EngBoostDailyView.renderDailyTab();
    else if (currentMainTab === 'vocab') root.EngBoostVocabView.renderVocabSection();
    else if (currentMainTab === 'grammar') root.EngBoostGrammarView.renderGrammarSection();
    else if (currentMainTab === 'quiz') root.EngBoostPracticeView.renderQuizSection();
    else if (currentMainTab === 'speaking') root.EngBoostSpeakingView.renderSpeakingSection();
  }

  function switchMainTab(tab) {
    const validTabs = ['dashboard', 'daily', 'vocab', 'grammar', 'quiz', 'speaking'];
    const targetTab = validTabs.includes(tab) ? tab : 'dashboard';

    if (currentMainTab === 'daily' && targetTab !== 'daily') {
      root.EngBoostDailyView.stopDailySessionClock(false);
      root.EngBoostDailyView.stopDailySpeakTimer();
    }
    if (currentMainTab === 'speaking' && targetTab !== 'speaking') {
      root.EngBoostSpeakingView.stopAllSpeakingTimers();
    }

    currentMainTab = targetTab;

    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    const activePanel = document.getElementById(`tab-${targetTab}`);
    if (activePanel) activePanel.classList.remove('hidden');

    document.querySelectorAll('.main-tab-btn').forEach(btn => {
      if (!(btn instanceof HTMLElement)) return;
      const active = btn.dataset.tab === targetTab;
      btn.setAttribute('aria-selected', String(active));
      btn.className = active
        ? 'main-tab-btn eb-btn-touch shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 text-white shadow-sm transition'
        : 'main-tab-btn eb-btn-touch shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition';
    });

    renderCurrentTab();
  }

  function openVocabCategory(cat) {
    root.EngBoostVocabView.setVocabCategory(cat);
    switchMainTab('vocab');
  }

  function replaceStateFromCloud(mergedState) {
    appState = S.sanitizeState(mergedState);
    saveState(false, false);
    ensureTodayRecord();
    applyTheme();
    applySpeechRateUI();
    updateGlobalCounters();
    renderCurrentTab();
  }

  function replaceStateFromBackup(restoredState) {
    appState = S.sanitizeState(restoredState);
    root.EngBoostDailyView.resetRuntime();
    root.EngBoostPracticeView.resetRuntime();
    root.EngBoostSpeakingView.stopAllSpeakingTimers();
    saveState(true, true);
    ensureTodayRecord();
    applyTheme();
    applySpeechRateUI();
    updateGlobalCounters();
    renderCurrentTab();
  }

  root.EngBoostApp = {
    getState,
    getCurrentTab,
    saveState,
    ensureTodayRecord,
    applyTheme,
    toggleDarkMode,
    applySpeechRateUI,
    setSpeechRate,
    speakText,
    updateGlobalCounters,
    renderCurrentTab,
    switchMainTab,
    openVocabCategory,
    replaceStateFromCloud,
    replaceStateFromBackup
  };

  // Expose clean global event handlers referenced by semantic HTML attributes
  Object.assign(root, {
    toggleDarkMode,
    setSpeechRate,
    speakText,
    switchMainTab,
    openVocabCategory,

    // Daily
    openDailyProgram: () => root.EngBoostDailyView.openDailyProgram(),
    setDailyStep: (s) => root.EngBoostDailyView.setDailyStep(s),
    startDailySessionClock: () => root.EngBoostDailyView.startDailySessionClock(),
    toggleDailySessionClock: () => root.EngBoostDailyView.toggleDailySessionClock(),
    setDailyTargetMinutes: (m) => root.EngBoostDailyView.setDailyTargetMinutes(m),
    setDailyReminderTime: (v) => root.EngBoostDailyView.setDailyReminderTime(v),
    downloadDailyCalendarReminder: () => root.EngBoostDailyView.downloadDailyCalendarReminder(),
    selectDailyVocab: (i) => root.EngBoostDailyView.selectDailyVocab(i),
    toggleDailyVocabFlip: () => root.EngBoostDailyView.toggleDailyVocabFlip(),
    rateDailyWord: (id, st) => root.EngBoostDailyView.rateDailyWord(id, st),
    restartDailyQuiz: () => root.EngBoostDailyView.restartDailyQuiz(),
    answerDailyQuiz: (i) => root.EngBoostDailyView.answerDailyQuiz(i),
    nextDailyQuiz: () => root.EngBoostDailyView.nextDailyQuiz(),
    speakDailySentence: () => root.EngBoostDailyView.speakDailySentence(),
    completeDailyGrammarStep: () => root.EngBoostDailyView.completeDailyGrammarStep(),
    toggleDailySpeakKeyword: (i) => root.EngBoostDailyView.toggleDailySpeakKeyword(i),
    toggleDailySpeakTimer: () => root.EngBoostDailyView.toggleDailySpeakTimer(),
    resetDailySpeakTimer: () => root.EngBoostDailyView.resetDailySpeakTimer(),
    completeDailySpeakingStep: () => root.EngBoostDailyView.completeDailySpeakingStep(),

    // Vocab
    setVocabCategory: (c) => root.EngBoostVocabView.setVocabCategory(c),
    setVocabMode: (m) => root.EngBoostVocabView.setVocabMode(m),
    resetVocabFilters: () => root.EngBoostVocabView.resetVocabFilters(),
    onVocabFilterChange: () => root.EngBoostVocabView.onVocabFilterChange(),
    quickStudyUnmastered: () => root.EngBoostVocabView.quickStudyUnmastered(),
    setWordStatus: (id, st) => root.EngBoostVocabView.setWordStatus(id, st),
    deleteCustomVocab: (id) => root.EngBoostVocabView.deleteCustomVocab(id),
    flipFlashcard: () => root.EngBoostVocabView.flipFlashcard(),
    nextFlashcard: () => root.EngBoostVocabView.nextFlashcard(),
    prevFlashcard: () => root.EngBoostVocabView.prevFlashcard(),
    shuffleFlashcards: (n) => root.EngBoostVocabView.shuffleFlashcards(n),
    speakCurrentCard: (k) => root.EngBoostVocabView.speakCurrentCard(k),
    setCardStatusCurrent: (st) => root.EngBoostVocabView.setCardStatusCurrent(st),

    // Grammar
    setGrammarSubTab: (s) => root.EngBoostGrammarView.setGrammarSubTab(s),
    deleteCustomMistake: (id) => root.EngBoostGrammarView.deleteCustomMistake(id),
    deleteCustomGrammar: (id) => root.EngBoostGrammarView.deleteCustomGrammar(id),

    // Practice
    setQuizMode: (m) => root.EngBoostPracticeView.setQuizMode(m),
    answerSpotFix: (i) => root.EngBoostPracticeView.answerSpotFix(i),
    nextSpotFix: () => root.EngBoostPracticeView.nextSpotFix(),
    resetSpotFix: () => root.EngBoostPracticeView.resetSpotFix(),
    setGapDialogue: (i, v) => root.EngBoostPracticeView.setGapDialogue(i, v),
    setGapPractical: (i, v) => root.EngBoostPracticeView.setGapPractical(i, v),
    resetGapD: () => root.EngBoostPracticeView.resetGapD(),
    resetGapP: () => root.EngBoostPracticeView.resetGapP(),
    checkGapD: () => root.EngBoostPracticeView.checkGapD(),
    checkGapP: () => root.EngBoostPracticeView.checkGapP(),
    startReflexQuiz: () => root.EngBoostPracticeView.startReflexQuiz(),
    renderReflexQuiz: () => root.EngBoostPracticeView.renderReflexQuiz(),
    setReflexCategory: (c) => root.EngBoostPracticeView.setReflexCategory(c),
    setReflexMode: (m) => root.EngBoostPracticeView.setReflexMode(m),
    markReflexWordMastered: (id) => root.EngBoostPracticeView.markReflexWordMastered(id),
    answerReflex: (i) => root.EngBoostPracticeView.answerReflex(i),
    nextReflex: () => root.EngBoostPracticeView.nextReflex(),

    // Speaking
    toggleSpeakingKeyword: (k) => root.EngBoostSpeakingView.toggleSpeakingKeyword(k),
    setSpeakingDuration: (id, s) => root.EngBoostSpeakingView.setSpeakingDuration(id, s),
    toggleSpeakingTimer: (id) => root.EngBoostSpeakingView.toggleSpeakingTimer(id),
    resetSpeakingTimer: (id) => root.EngBoostSpeakingView.resetSpeakingTimer(id),

    // Modals
    openImportModal: (t) => root.EngBoostModals.openImportModal(t),
    closeImportModal: () => root.EngBoostModals.closeImportModal(),
    switchModalTab: (t) => root.EngBoostModals.switchModalTab(t),
    handleAddSingleWord: (e) => root.EngBoostModals.handleAddSingleWord(e),
    updateBulkPreview: () => root.EngBoostModals.updateBulkPreview(),
    handleBulkImport: () => root.EngBoostModals.handleBulkImport(),
    exportVocab: (f) => root.EngBoostModals.exportVocab(f),
    openGeminiModal: () => root.EngBoostModals.openGeminiModal(),
    closeGeminiModal: () => root.EngBoostModals.closeGeminiModal(),
    copyGeminiPrompt: () => root.EngBoostModals.copyGeminiPrompt(),
    loadSampleGeminiJson: () => root.EngBoostModals.loadSampleGeminiJson(),
    clearGeminiInput: () => root.EngBoostModals.clearGeminiInput(),
    parseGeminiInput: () => root.EngBoostModals.parseGeminiInput(),
    toggleGeminiItem: (g, i) => root.EngBoostModals.toggleGeminiItem(g, i),
    confirmGeminiImport: () => root.EngBoostModals.confirmGeminiImport(),
    openBackupModal: () => root.EngBoostModals.openBackupModal(),
    closeBackupModal: () => root.EngBoostModals.closeBackupModal(),
    exportFullBackup: () => root.EngBoostModals.exportFullBackup(),
    handleRestoreBackup: (e) => root.EngBoostModals.handleRestoreBackup(e),

    // Cloud Sync
    openCloudSyncModal: () => root.EngBoostCloudSync.openCloudSyncModal(),
    closeCloudSyncModal: () => root.EngBoostCloudSync.closeCloudSyncModal(),
    toggleCloudTokenVisibility: () => root.EngBoostCloudSync.toggleCloudTokenVisibility(),
    copyCloudGistId: () => root.EngBoostCloudSync.copyCloudGistId(),
    onCloudAutoSyncToggle: () => root.EngBoostCloudSync.onCloudAutoSyncToggle(),
    disconnectCloudSync: () => root.EngBoostCloudSync.disconnectCloudSync(),
    checkCloudToken: () => root.EngBoostCloudSync.checkCloudToken(),
    connectAndSyncCloud: () => root.EngBoostCloudSync.connectAndSyncCloud(),
    pullFromCloud: (m) => root.EngBoostCloudSync.pullFromCloud(m),
    pushToCloud: (m) => root.EngBoostCloudSync.pushToCloud(m)
  });

  window.addEventListener('DOMContentLoaded', () => {
    root.EngBoostCloudSync.bindStore({
      getState,
      replaceStateFromCloud
    });
    loadState();
    root.EngBoostCloudSync.loadGistConfig();
    root.EngBoostCloudSync.updateCloudModalUI();
    root.EngBoostCloudSync.initAutoSyncListeners();
    root.EngBoostUI.initModalAccessibility();
    root.EngBoostVocabView.initKeyboardShortcuts();

    ensureTodayRecord();
    applyTheme();
    applySpeechRateUI();
    updateGlobalCounters();
    switchMainTab('dashboard');

    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW register error:', err));
    }
    if (root.EngBoostCloudSync.isConnectedAndAuto()) {
      root.EngBoostCloudSync.pullFromCloud(false);
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
