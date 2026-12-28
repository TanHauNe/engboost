import {
  buildIcsReminderContent,
  computeDisciplineStreak,
  getAllGrammar,
  getAllSpeaking,
  getAllSpotFixQuestions,
  getAllVocab,
  getDailyDoneCount,
  getDailyWordQuota
} from '../../core/state-ops';
import type { DailyRecord, GrammarItem, SpeakingCardItem, WordStatus } from '../../schemas/app.schema';
import { playChime, speakText as speakRaw } from '../../services/speech.service';
import { appStore } from '../../store/app.store';
import {
  downloadTextFile,
  escapeAttr,
  escapeHtml,
  formatLocalDateKey,
  formatMMSS,
  getTodayKey,
  hashString
} from '../../utils/helpers';
import { iconSvg, type IconName } from '../../utils/icons';
import { showToast } from '../ui-kit';

interface DailyQuizItem {
  kind: 'vocab' | 'fix';
  prompt: string;
  speak: string;
  options: string[];
  answer: number;
  explain: string;
}

interface DailyQuizRuntime {
  dateKey: string;
  items: DailyQuizItem[];
  idx: number;
  answered: boolean;
  selected: number | null;
  right: number;
}

let dailyActiveStep = 1;
let dailyClockInterval: number | null = null;
let dailyClockRunning = false;
let dailyVocabIdx = 0;
let dailyVocabFlipped = false;
let dailyQuizRuntime: DailyQuizRuntime = {
  dateKey: '',
  items: [],
  idx: 0,
  answered: false,
  selected: null,
  right: 0
};
let dailySpeakInterval: number | null = null;
let dailySpeakRunning = false;
let dailySpeakRemaining = 60;
let dailyReminderOpen = false;
let dailyReminderListenersBound = false;

function syncDailyReminderDom(): void {
  const trigger = document.getElementById('daily-reminder-trigger');
  const panel = document.getElementById('daily-reminder-popover');
  if (trigger) trigger.setAttribute('aria-expanded', String(dailyReminderOpen));
  if (panel) panel.classList.toggle('hidden', !dailyReminderOpen);
}

export function closeDailyReminderPopover(restoreFocus = false): void {
  if (!dailyReminderOpen) return;
  dailyReminderOpen = false;
  syncDailyReminderDom();
  if (restoreFocus) {
    const trigger = document.getElementById('daily-reminder-trigger');
    if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
  }
}

export function toggleDailyReminderPopover(): void {
  ensureDailyReminderListeners();
  dailyReminderOpen = !dailyReminderOpen;
  syncDailyReminderDom();
}

function ensureDailyReminderListeners(): void {
  if (dailyReminderListenersBound) return;
  dailyReminderListenersBound = true;
  document.addEventListener('click', (e) => {
    if (!dailyReminderOpen) return;
    const wrap = document.getElementById('daily-reminder-wrap');
    if (wrap && e.target instanceof Node && !wrap.contains(e.target)) {
      closeDailyReminderPopover(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dailyReminderOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeDailyReminderPopover(true);
    }
  });
}

function speakWithRate(text: string): void {
  speakRaw(text, appStore.getState().appState.speechRate, (reason) => {
    showToast(reason, 'alertTriangle', { durationMs: 4200, variant: 'warning' });
  });
}

export function resetDailyRuntime(): void {
  stopDailySessionClock(false);
  stopDailySpeakTimer();
  dailyReminderOpen = false;
  dailyQuizRuntime = { dateKey: '', items: [], idx: 0, answered: false, selected: null, right: 0 };
  dailyVocabIdx = 0;
  dailyVocabFlipped = false;
  dailySpeakRemaining = 60;
}

export function syncDailyActiveStepToNextIncomplete(): void {
  dailyActiveStep = getSuggestedStartStep();
}

export function startDailySessionClock(): void {
  if (dailyClockRunning) return;
  dailyClockRunning = true;
  dailyClockInterval = window.setInterval(() => {
    const key = getTodayKey();
    appStore.getState().ensureTodayRecord();
    let updatedSec = 0;
    appStore.getState().updateAppState(
      (draft) => {
        const rec = draft.dailyHistory[key];
        if (!rec) return;
        rec.seconds = (rec.seconds || 0) + 1;
        updatedSec = rec.seconds;
      },
      { triggerSync: false }
    );
    if (updatedSec > 0 && updatedSec % 60 === 0) {
      appStore.getState().updateAppState(() => {}, { triggerSync: true });
    }
    const targetMin = appStore.getState().appState.dailyTargetMinutes || 12;
    const targetSec = targetMin * 60;
    const el = document.getElementById('daily-clock-display');
    const bar = document.getElementById('daily-clock-bar');
    if (el) el.textContent = `${formatMMSS(updatedSec)} / ${targetMin}:00`;
    if (bar) bar.style.width = `${Math.min(100, Math.round((updatedSec / targetSec) * 100))}%`;
  }, 1000);
  const btn = document.getElementById('daily-clock-btn');
  if (btn) btn.innerHTML = `${iconSvg('pause', 'w-3.5 h-3.5')}<span>Tạm dừng</span>`;
}

export function stopDailySessionClock(updateBtn = true): void {
  const wasRunning = dailyClockRunning;
  if (dailyClockInterval !== null) {
    clearInterval(dailyClockInterval);
    dailyClockInterval = null;
  }
  dailyClockRunning = false;
  if (wasRunning) {
    appStore.getState().updateAppState(() => {}, { triggerSync: true });
  }
  if (updateBtn) {
    const btn = document.getElementById('daily-clock-btn');
    if (btn) btn.innerHTML = `${iconSvg('play', 'w-3.5 h-3.5')}<span>Tiếp tục đếm giờ</span>`;
  }
}

export function stopDailySpeakTimer(): void {
  if (dailySpeakInterval !== null) {
    clearInterval(dailySpeakInterval);
    dailySpeakInterval = null;
  }
  dailySpeakRunning = false;
}

export function toggleDailySessionClock(): void {
  if (dailyClockRunning) stopDailySessionClock(true);
  else startDailySessionClock();
}

function checkDailyAllComplete(): void {
  const key = getTodayKey();
  const rec = appStore.getState().ensureTodayRecord();
  const done = getDailyDoneCount(rec);
  if (done === 4 && !rec.completed) {
    appStore.getState().updateAppState(
      (draft) => {
        if (draft.dailyHistory[key]) draft.dailyHistory[key].completed = true;
      },
      { triggerSync: true }
    );
    playChime('complete');
    showToast('Xuất sắc! Bạn đã hoàn thành 4/4 nhiệm vụ kỷ luật hôm nay!', 'trophy', { variant: 'success' });
  }
}

export function setDailyTargetMinutes(mins: number): void {
  const valid: 10 | 12 | 15 = mins === 10 ? 10 : mins === 15 ? 15 : 12;
  const key = getTodayKey();
  appStore.getState().ensureTodayRecord();
  appStore.getState().updateAppState(
    (draft) => {
      draft.dailyTargetMinutes = valid;
      const rec = draft.dailyHistory[key];
      if (rec && !rec.steps.vocab) {
        const quota = getDailyWordQuota(valid);
        const all = getAllVocab(draft);
        const existingSet = new Set(rec.vocabIds);
        if (rec.vocabIds.length < quota) {
          const extras = all.filter((v) => !existingSet.has(v.id)).slice(0, quota - rec.vocabIds.length);
          rec.vocabIds = [...rec.vocabIds, ...extras.map((v) => v.id)];
        } else if (rec.vocabIds.length > quota) {
          rec.vocabIds = rec.vocabIds.slice(0, quota);
          rec.vocabDoneIds = rec.vocabDoneIds.filter((id) => rec.vocabIds.includes(id));
          if (dailyVocabIdx >= rec.vocabIds.length) dailyVocabIdx = 0;
        }
      }
    },
    { triggerSync: true }
  );
  renderDailyTab();
  showToast(`Đã đặt mục tiêu kỷ luật: ${valid} phút/ngày`, 'clock');
}

export function setDailyReminderTime(val: string): void {
  const safeVal = /^\d{2}:\d{2}$/.test(String(val || '')) ? val : '21:00';
  appStore.getState().updateAppState(
    (draft) => {
      draft.dailyReminderTime = safeVal;
    },
    { triggerSync: true }
  );
  showToast(`Đã lưu khung giờ nhắc học: ${safeVal} hằng ngày`, 'clock');
}

export function downloadDailyCalendarReminder(): void {
  const { appState } = appStore.getState();
  const ics = buildIcsReminderContent(appState.dailyReminderTime, appState.dailyTargetMinutes);
  downloadTextFile(ics, 'EngBoost_Nhac_Hoc_Hang_Ngay.ics', 'text/calendar;charset=utf-8');
  closeDailyReminderPopover(false);
  showToast(
    'Đã tải file lịch (.ics)! Mở file để thêm nhắc nhở hằng ngày vào điện thoại hoặc Google Calendar.',
    'calendar',
    { variant: 'success' }
  );
}

function getTodayGrammar(): GrammarItem | undefined {
  const list = getAllGrammar(appStore.getState().appState);
  if (list.length === 0) return undefined;
  return list[hashString(getTodayKey()) % list.length];
}

function getTodaySpeaking(): SpeakingCardItem | undefined {
  const cards = getAllSpeaking(appStore.getState().appState);
  if (cards.length === 0) return undefined;
  return cards[hashString(getTodayKey()) % cards.length];
}

function buildDailyQuizItems(): DailyQuizItem[] {
  const key = getTodayKey();
  if (dailyQuizRuntime.dateKey === key && dailyQuizRuntime.items.length > 0) {
    return dailyQuizRuntime.items;
  }

  const state = appStore.getState().appState;
  const rec = appStore.getState().ensureTodayRecord();
  const all = getAllVocab(state);
  const todayWords = rec.vocabIds
    .map((id) => all.find((v) => v.id === id))
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  const vocabPool = todayWords.length >= 3 ? todayWords.slice(0, 3) : all.slice(0, Math.min(3, all.length));

  const vocabQs: DailyQuizItem[] =
    all.length >= 2
      ? vocabPool.map((word, idx) => {
          const distractors = all
            .filter((v) => v.id !== word.id)
            .sort((a, b) => (hashString(key + a.id + idx) % 97) - (hashString(key + b.id + idx) % 97))
            .slice(0, 3);
          const options = [word, ...distractors].sort((a, b) => a.term.localeCompare(b.term));
          return {
            kind: 'vocab',
            prompt: `Nghĩa của "${word.term}" là gì?`,
            speak: word.term,
            options: options.map((o) => o.meaning),
            answer: options.findIndex((o) => o.id === word.id),
            explain: `${word.term} = ${word.meaning}${word.example ? ` ("${word.example}")` : ''}`
          };
        })
      : [];

  const sfAll = getAllSpotFixQuestions(state);
  const seed = hashString(key);
  const sfQs: DailyQuizItem[] =
    sfAll.length > 0
      ? [0, 1]
          .slice(0, sfAll.length)
          .map((offset) => {
            const q = sfAll[(seed + offset * 3) % sfAll.length];
            return {
              kind: 'fix',
              prompt: `Sửa câu hay nói nhầm: "${q.wrong}"`,
              speak: q.options[q.answer],
              options: q.options,
              answer: q.answer,
              explain: q.explain
            };
          })
      : [];

  dailyQuizRuntime = { dateKey: key, items: [...vocabQs, ...sfQs], idx: 0, answered: false, selected: null, right: 0 };
  return dailyQuizRuntime.items;
}

export function renderDisciplineCalendarHtml(daysCount = 28): string {
  const hist = appStore.getState().appState.dailyHistory;
  const cells: string[] = [];
  const today = new Date();
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const k = formatLocalDateKey(d);
    const rec = hist[k];
    const done = rec ? getDailyDoneCount(rec) : 0;
    const isToday = i === 0;
    let cls = 'bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-muted)]';
    if (rec?.completed) cls = 'bg-emerald-600 border border-emerald-600 text-white shadow-xs';
    else if (done > 0) cls = 'bg-amber-400 border border-amber-500/60 text-slate-950';
    const ring = isToday ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-[#12151e]' : '';
    cells.push(`
      <div title="${k}: ${done}/4 nhiệm vụ (${formatMMSS(rec?.seconds || 0)})" class="h-8 rounded-lg flex flex-col items-center justify-center text-[11px] font-bold num ${cls} ${ring}">
        <span>${d.getDate()}</span>
      </div>
    `);
  }
  return cells.join('');
}

export function getSuggestedStartStep(): number {
  const rec = appStore.getState().ensureTodayRecord();
  if (!rec.steps.vocab) return 1;
  if (!rec.steps.quiz) return 2;
  if (!rec.steps.grammar) return 3;
  return 4;
}

export function setDailyStep(step: number): void {
  if (dailyActiveStep === 4 && step !== 4) {
    stopDailySpeakTimer();
  }
  dailyActiveStep = step;
  renderDailyTab();
}

export function renderDailyTab(): void {
  ensureDailyReminderListeners();
  const wrap = document.getElementById('tab-daily');
  if (!wrap) return;
  const { appState } = appStore.getState();
  const rec = appStore.getState().ensureTodayRecord();
  const streak = computeDisciplineStreak(appState.dailyHistory);
  const targetMin = appState.dailyTargetMinutes || 12;
  const targetSec = targetMin * 60;
  const timePct = Math.min(100, Math.round(((rec.seconds || 0) / targetSec) * 100));
  const reminderTime = appState.dailyReminderTime || '21:00';

  const stepsMeta: Array<{
    num: number;
    key: 'vocab' | 'quiz' | 'grammar' | 'speaking';
    icon: IconName;
    title: string;
    sub: string;
    mins: string;
  }> = [
    { num: 1, key: 'vocab', icon: 'layers', title: 'Từ vựng', sub: `${rec.vocabDoneIds.length}/${rec.vocabIds.length} từ`, mins: '~4p' },
    { num: 2, key: 'quiz', icon: 'zap', title: 'Phản xạ & Sửa lỗi', sub: rec.steps.quiz ? `${rec.quizScore}/${rec.quizTotal || 5} đúng` : '5 câu hỏi', mins: '~3p' },
    { num: 3, key: 'grammar', icon: 'penLine', title: 'Ngữ pháp & Viết', sub: rec.steps.grammar ? 'Đã viết' : '1 điểm + 1 câu', mins: '~2p' },
    { num: 4, key: 'speaking', icon: 'mic', title: 'Nói 60 giây', sub: rec.steps.speaking ? 'Đã nói xong' : '1 chủ đề', mins: '~3p' }
  ];

  let stepBodyHtml = '';
  if (dailyActiveStep === 1) stepBodyHtml = renderDailyStep1Vocab(rec);
  else if (dailyActiveStep === 2) stepBodyHtml = renderDailyStep2Quiz(rec);
  else if (dailyActiveStep === 3) stepBodyHtml = renderDailyStep3Grammar(rec);
  else stepBodyHtml = renderDailyStep4Speaking(rec);

  const pastNotes = Object.entries(appState.dailyHistory)
    .filter(([, v]) => v && typeof v.note === 'string' && v.note.trim())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 7);

  wrap.innerHTML = `
    <div class="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-5 shadow-md">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="min-w-0 flex-1 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="eb-badge eb-badge-glass-amber num">
                ${iconSvg('flame', 'w-3.5 h-3.5 shrink-0')}
                <span>Chuỗi kỷ luật: ${streak} ngày</span>
              </span>
              <span class="eb-badge eb-badge-glass num">Ngày ${getTodayKey()}</span>
            </div>

            <!-- Compact Reminder Config Popover Trigger -->
            <div id="daily-reminder-wrap" class="relative">
              <button type="button" id="daily-reminder-trigger" onclick="toggleDailyReminderPopover()" aria-haspopup="dialog" aria-expanded="${String(dailyReminderOpen)}" aria-controls="daily-reminder-popover" class="ui-btn ui-btn-sm bg-white/12 hover:bg-white/20 border-white/15 text-white num">
                ${iconSvg('calendar', 'w-3.5 h-3.5 shrink-0')}
                <span>Lịch nhắc ${escapeHtml(reminderTime)}</span>
                ${iconSvg('chevronDown', 'w-3.5 h-3.5 shrink-0 opacity-80')}
              </button>
              <div id="daily-reminder-popover" role="dialog" aria-label="Cấu hình giờ nhắc học hằng ngày" class="${dailyReminderOpen ? '' : 'hidden'} ui-dropdown-panel absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] z-30 p-4 text-[var(--text-primary)] space-y-3 animate-fade-in">
                <div class="flex items-center justify-between gap-2">
                  <div class="text-xs font-bold flex items-center gap-1.5">
                    <span class="text-[var(--accent-brand)]">${iconSvg('clock', 'w-4 h-4')}</span>
                    <span>Lịch nhắc hằng ngày</span>
                  </div>
                  <button type="button" onclick="closeDailyReminderPopover(true)" class="ui-btn ui-btn-ghost ui-btn-icon ui-btn-sm" aria-label="Đóng cài đặt lịch nhắc">
                    ${iconSvg('x', 'w-3.5 h-3.5')}
                  </button>
                </div>
                <div class="ui-field">
                  <label for="daily-reminder-time" class="ui-label">Giờ học cố định của bạn</label>
                  <input id="daily-reminder-time" type="time" value="${escapeAttr(reminderTime)}" onchange="setDailyReminderTime(this.value)" class="ui-input num font-semibold" />
                </div>
                <button type="button" onclick="downloadDailyCalendarReminder()" class="ui-btn ui-btn-primary ui-btn-md w-full">
                  ${iconSvg('download', 'w-4 h-4')}
                  <span>Xuất file lịch nhắc (.ics)</span>
                </button>
                <p class="type-caption">Mở file .ics để tự động tạo nhắc nhở hằng ngày trên iPhone, Android hoặc Google Calendar.</p>
              </div>
            </div>
          </div>

          <h2 class="type-h1 text-white num">Kỷ luật ${targetMin} phút mỗi ngày</h2>
          <p class="text-xs text-slate-300 measure leading-relaxed">Hoàn thành đủ 4/4 bước bên dưới để giữ chuỗi hôm nay. Hệ thống tự mở thẳng vào bước kế tiếp còn dở.</p>
        </div>

        <div class="bg-white/10 backdrop-blur-xs border border-white/12 rounded-2xl p-3.5 lg:min-w-[268px] space-y-2.5 shrink-0">
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="inline-flex items-center gap-1.5 text-slate-200 font-semibold">
              ${iconSvg('clock', 'w-3.5 h-3.5 text-emerald-300')}
              <span>Thời gian học hôm nay</span>
            </span>
            <span id="daily-clock-display" class="font-mono font-extrabold text-emerald-300 shrink-0 num">${formatMMSS(rec.seconds)} / ${targetMin}:00</span>
          </div>
          <div class="w-full h-2 bg-white/15 rounded-full overflow-hidden">
            <div id="daily-clock-bar" class="h-full bg-gradient-to-r from-emerald-400 to-indigo-400 transition-all" style="width: ${timePct}%"></div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-0.5">
            <button type="button" id="daily-clock-btn" onclick="toggleDailySessionClock()" class="ui-btn ui-btn-accent ui-btn-md flex-1 font-bold">
              ${iconSvg(dailyClockRunning ? 'pause' : 'play', 'w-3.5 h-3.5')}
              <span>${dailyClockRunning ? 'Tạm dừng' : 'Bắt đầu đếm giờ'}</span>
            </button>
            <div class="inline-flex bg-slate-950/45 rounded-lg p-0.5 text-[11px] font-bold num" role="group" aria-label="Chọn mục tiêu phút mỗi ngày">
              ${[10, 12, 15].map((m) => `<button type="button" onclick="setDailyTargetMinutes(${m})" class="px-2.5 h-8 rounded-md transition ${targetMin === m ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'}">${m}p</button>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>

    ${
      rec.completed
        ? `
      <div class="ui-card border-emerald-500/35 bg-[var(--semantic-success-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">${iconSvg('trophy', 'w-5 h-5')}</span>
          <div>
            <div class="text-sm font-extrabold text-[var(--semantic-success-text)] num">Hoàn thành kỷ luật ngày ${getTodayKey()} (4/4 bước)!</div>
            <div class="text-xs text-[var(--text-secondary)] num">${targetMin} phút mỗi ngày = hơn ${Math.round((targetMin * 365) / 60)} giờ tiếng Anh thực chiến mỗi năm. Hẹn gặp lại bạn ngày mai!</div>
          </div>
        </div>
        <span class="eb-badge eb-badge-solid-success self-start sm:self-center num">
          ${iconSvg('flame', 'w-3.5 h-3.5')}
          <span>Chuỗi: ${streak} ngày</span>
        </span>
      </div>
    `
        : ''
    }

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 items-stretch">
      ${stepsMeta
        .map((s) => {
          const isDone = Boolean(rec.steps[s.key]);
          const isActive = dailyActiveStep === s.num;
          const cls = isActive
            ? 'border-2 border-[var(--accent-brand)] bg-[var(--accent-brand-soft)] shadow-xs'
            : isDone
              ? 'border border-[var(--semantic-success-border)] bg-[var(--bg-surface)] hover:border-emerald-500/60'
              : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]';
          const iconWrapCls = isDone
            ? 'bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)]'
            : isActive
              ? 'bg-[var(--accent-brand)] text-white'
              : 'bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]';
          return `
            <button type="button" onclick="setDailyStep(${s.num})" aria-current="${isActive ? 'step' : 'false'}" class="text-left p-3.5 rounded-2xl transition flex flex-col justify-between h-full min-h-[104px] ${cls}">
              <div class="flex items-center justify-between gap-2 mb-2.5">
                <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconWrapCls}">${iconSvg(isDone ? 'checkCircle2' : s.icon, 'w-4 h-4')}</span>
                <span class="eb-badge eb-badge-sm num ${isDone ? 'eb-badge-success' : 'eb-badge-neutral'}">${s.mins}</span>
              </div>
              <div>
                <div class="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-snug">Bước ${s.num}: ${s.title}</div>
                <div class="text-[11px] text-[var(--text-muted)] mt-0.5 num">${s.sub}</div>
              </div>
            </button>
          `;
        })
        .join('')}
    </div>

    <div class="ui-card p-4 sm:p-6">
      ${stepBodyHtml}
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="ui-card p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="type-h3 flex items-center gap-2">
            <span class="text-[var(--accent-brand)]">${iconSvg('calendar', 'w-4 h-4')}</span>
            <span>Lịch Kỷ Luật 28 Ngày</span>
          </h3>
          <div class="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-emerald-600"></span>Đủ 4/4</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-amber-400"></span>Đang làm</span>
          </div>
        </div>
        <div class="grid grid-cols-7 gap-1.5 num">
          ${renderDisciplineCalendarHtml(28)}
        </div>
      </div>

      <div class="ui-card p-4 sm:p-5">
        <h3 class="type-h3 flex items-center gap-2 mb-3">
          <span class="text-[var(--accent-brand)]">${iconSvg('notebookPen', 'w-4 h-4')}</span>
          <span>Nhật ký câu tự viết gần đây</span>
        </h3>
        ${
          pastNotes.length === 0
            ? `
          <div class="py-6 text-center space-y-2.5">
            <p class="type-caption">Hoàn thành Bước 3 hôm nay để lưu câu tiếng Anh đầu tiên của bạn vào nhật ký.</p>
            <button type="button" onclick="setDailyStep(3)" class="ui-btn ui-btn-secondary ui-btn-sm">
              <span>Đi tới Bước 3</span>
              ${iconSvg('arrowRight', 'w-3.5 h-3.5')}
            </button>
          </div>
        `
            : `
          <div class="space-y-2 max-h-48 overflow-y-auto pr-1">
            ${pastNotes
              .map(
                ([dKey, val]) => `
              <div class="p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-xs flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-[11px] font-bold text-[var(--accent-brand-text)] num mb-0.5">${escapeHtml(dKey)}</div>
                  <div class="text-[var(--text-primary)] italic eb-break-safe">"${escapeHtml(val.note)}"</div>
                </div>
                <button type="button" onclick="speakText('${escapeAttr(val.note)}')" class="ui-btn ui-btn-ghost ui-btn-icon ui-btn-sm shrink-0" aria-label="Nghe lại câu bạn viết ngày ${escapeAttr(dKey)}" title="Nghe lại câu bạn viết">
                  ${iconSvg('volume2', 'w-4 h-4')}
                </button>
              </div>
            `
              )
              .join('')}
          </div>
        `
        }
      </div>
    </div>
  `;
}

function renderDailyStep1Vocab(rec: DailyRecord): string {
  const all = getAllVocab(appStore.getState().appState);
  const cards = rec.vocabIds
    .map((id) => all.find((v) => v.id === id))
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  if (cards.length === 0) {
    return '<p class="type-caption text-center py-6">Chưa có từ vựng cho hôm nay.</p>';
  }
  if (dailyVocabIdx >= cards.length) dailyVocabIdx = 0;
  const card = cards[dailyVocabIdx];
  const doneSet = new Set(rec.vocabDoneIds);
  const isCardDone = doneSet.has(card.id);

  return `
    <div class="max-w-xl mx-auto space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="type-h3">Bước 1: Nạp &amp; Ôn ${cards.length} từ trọng tâm hôm nay</h3>
          <p class="type-caption">Nghe phát âm, lật xem nghĩa và đánh giá từng từ để hoàn thành bước này.</p>
        </div>
        <span class="eb-badge num ${rec.steps.vocab ? 'eb-badge-success' : 'eb-badge-brand'}">
          Đã xử lý: ${doneSet.size}/${cards.length}
        </span>
      </div>

      <div class="flex gap-1.5" role="tablist" aria-label="Chọn từ vựng hôm nay">
        ${cards
          .map(
            (c, i) => `
          <button type="button" onclick="selectDailyVocab(${i})" class="h-2 flex-1 rounded-full transition ${doneSet.has(c.id) ? 'bg-emerald-500' : i === dailyVocabIdx ? 'bg-indigo-600' : 'bg-[var(--border-strong)]'}" aria-label="Từ ${i + 1}: ${escapeAttr(c.term)}" title="${escapeAttr(c.term)}"></button>
        `
          )
          .join('')}
      </div>

      <div role="button" tabindex="0" onclick="toggleDailyVocabFlip()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleDailyVocabFlip();}" class="cursor-pointer select-text rounded-2xl border ${isCardDone ? 'border-emerald-500/40' : 'border-[var(--accent-brand-border)]'} ${dailyVocabFlipped ? 'bg-gradient-to-br from-indigo-600 to-indigo-700 text-white' : 'bg-[var(--bg-surface-subtle)]'} p-5 sm:p-6 min-h-[240px] flex flex-col justify-between transition shadow-xs">
        <div class="flex items-center justify-between gap-2 min-w-0">
          <span class="eb-badge max-w-[65%] num ${dailyVocabFlipped ? 'eb-badge-glass' : 'eb-badge-brand'}">Từ ${dailyVocabIdx + 1}/${cards.length} • ${escapeHtml(card.category)}</span>
          <button type="button" onclick="event.stopPropagation(); startDailySessionClock(); speakText('${escapeAttr(dailyVocabFlipped && card.example ? card.example : card.term)}')" class="ui-btn ui-btn-sm shrink-0 ${dailyVocabFlipped ? 'bg-white/20 hover:bg-white/30 text-white' : 'ui-btn-secondary'}" aria-label="${dailyVocabFlipped ? 'Nghe ví dụ' : 'Nghe phát âm từ'}">
            ${iconSvg('volume2', 'w-3.5 h-3.5')}
            <span>${dailyVocabFlipped ? 'Nghe ví dụ' : 'Nghe từ'}</span>
          </button>
        </div>

        ${
          !dailyVocabFlipped
            ? `
          <div class="text-center my-6">
            <div class="text-2xl sm:text-3xl font-extrabold tracking-tight mb-1.5 eb-break-safe">${escapeHtml(card.term)}</div>
            <div class="text-xs sm:text-sm text-[var(--text-muted)]">
              ${card.type ? `<span class="italic font-semibold text-[var(--accent-brand-text)]">(${escapeHtml(card.type)})</span>` : ''}
              ${card.ipa ? `<span class="font-mono ml-1">${escapeHtml(card.ipa)}</span>` : ''}
            </div>
          </div>
          <div class="text-center type-caption">Nhấn vào thẻ để xem nghĩa &amp; ví dụ</div>
        `
            : `
          <div class="my-4 space-y-3">
            <div class="text-lg sm:text-xl font-bold eb-break-safe">${escapeHtml(card.meaning)}</div>
            ${card.example ? `<div class="bg-slate-950/20 rounded-xl p-3 text-sm italic eb-break-safe">"${escapeHtml(card.example)}"</div>` : ''}
            ${card.note ? `<div class="text-xs text-indigo-100 flex items-start gap-1.5 eb-break-safe"><span class="shrink-0 mt-0.5">${iconSvg('lightbulb', 'w-3.5 h-3.5')}</span><span>${escapeHtml(card.note)}</span></div>` : ''}
          </div>
          <div class="text-center text-xs text-indigo-200">Chọn đánh giá bên dưới để qua từ tiếp theo</div>
        `
        }
      </div>

      <div class="grid grid-cols-2 gap-3">
        <button type="button" onclick="rateDailyWord('${escapeAttr(card.id)}', 'review')" class="ui-btn ui-btn-lg bg-[var(--semantic-warning-soft)] border-[var(--semantic-warning-border)] text-[var(--semantic-warning-text)]">
          ${iconSvg('bookmark', 'w-4 h-4')}
          <span>Còn lấn cấn (Cần ôn)</span>
        </button>
        <button type="button" onclick="rateDailyWord('${escapeAttr(card.id)}', 'mastered')" class="ui-btn ui-btn-accent ui-btn-lg">
          ${iconSvg('check', 'w-4 h-4')}
          <span>Đã nắm chắc (Thuộc)</span>
        </button>
      </div>
    </div>
  `;
}

export function selectDailyVocab(idx: number): void {
  dailyVocabIdx = idx;
  dailyVocabFlipped = false;
  renderDailyTab();
}

export function toggleDailyVocabFlip(): void {
  if (window.getSelection()?.toString().trim()) return;
  dailyVocabFlipped = !dailyVocabFlipped;
  startDailySessionClock();
  renderDailyTab();
}

export function rateDailyWord(wordId: string, status: WordStatus): void {
  startDailySessionClock();
  const key = getTodayKey();
  appStore.getState().ensureTodayRecord();
  let newlyCompletedStep = false;

  appStore.getState().updateAppState(
    (draft) => {
      draft.statusMap[wordId] = status;
      const rec = draft.dailyHistory[key];
      if (!rec) return;
      if (!rec.vocabDoneIds.includes(wordId)) {
        rec.vocabDoneIds.push(wordId);
      }
      if (rec.vocabDoneIds.length >= rec.vocabIds.length) {
        if (!rec.steps.vocab) {
          rec.steps.vocab = true;
          newlyCompletedStep = true;
        } else {
          dailyVocabIdx = (dailyVocabIdx + 1) % Math.max(1, rec.vocabIds.length);
        }
      } else {
        const nextIdx = rec.vocabIds.findIndex((id) => !rec.vocabDoneIds.includes(id));
        dailyVocabIdx = nextIdx !== -1 ? nextIdx : (dailyVocabIdx + 1) % Math.max(1, rec.vocabIds.length);
      }
    },
    { triggerSync: true }
  );

  dailyVocabFlipped = false;
  if (newlyCompletedStep) {
    playChime('step');
    checkDailyAllComplete();
    showToast('Xong Bước 1! Chuyển sang Bước 2: Phản xạ & Sửa lỗi.', 'zap', { variant: 'success' });
    dailyActiveStep = 2;
  }
  renderDailyTab();
}

function renderDailyStep2Quiz(rec: DailyRecord): string {
  const items = buildDailyQuizItems();
  if (!items.length) {
    return '<p class="type-caption text-center py-6">Chưa có câu hỏi phản xạ hôm nay.</p>';
  }
  if (rec.steps.quiz && dailyQuizRuntime.idx >= items.length) {
    return `
      <div class="text-center py-6 max-w-md mx-auto space-y-3">
        <div class="w-12 h-12 rounded-2xl bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)] flex items-center justify-center mx-auto">${iconSvg('zap', 'w-6 h-6')}</div>
        <h3 class="type-h2">Đã hoàn thành Bước 2!</h3>
        <p class="type-body text-[var(--text-secondary)] num">Kết quả hôm nay: <strong class="text-[var(--semantic-success-text)]">${rec.quizScore} / ${items.length}</strong> câu đúng.</p>
        <div class="flex flex-wrap justify-center gap-2 pt-2">
          <button type="button" onclick="restartDailyQuiz()" class="ui-btn ui-btn-secondary ui-btn-md">
            ${iconSvg('rotateCcw', 'w-4 h-4')}
            <span>Làm lại</span>
          </button>
          <button type="button" onclick="setDailyStep(3)" class="ui-btn ui-btn-primary ui-btn-md">
            <span>Sang Bước 3: Ngữ pháp</span>
            ${iconSvg('arrowRight', 'w-4 h-4')}
          </button>
        </div>
      </div>
    `;
  }

  if (dailyQuizRuntime.idx >= items.length) dailyQuizRuntime.idx = 0;
  const q = items[dailyQuizRuntime.idx];

  return `
    <div class="max-w-xl mx-auto space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="type-h3">Bước 2: Phản xạ nhanh &amp; Sửa lỗi (${items.length} câu)</h3>
          <p class="type-caption">${q.kind === 'vocab' ? 'Kiểm tra lại từ vựng hôm nay' : 'Sửa lỗi dịch Việt → Anh thực chiến'}</p>
        </div>
        <span class="text-xs font-bold text-[var(--accent-brand-text)] num">Câu ${dailyQuizRuntime.idx + 1} / ${items.length}</span>
      </div>

      <div class="p-4 rounded-xl border flex items-center justify-between gap-3 ${q.kind === 'fix' ? 'bg-[var(--semantic-danger-soft)] border-[var(--semantic-danger-border)]' : 'bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)]'}">
        <div class="text-sm sm:text-base font-bold eb-break-safe">${escapeHtml(q.prompt)}</div>
        ${q.kind === 'vocab' ? `<button type="button" onclick="speakText('${escapeAttr(q.speak)}')" class="ui-btn ui-btn-secondary ui-btn-icon shrink-0" aria-label="Nghe phát âm từ hỏi">${iconSvg('volume2', 'w-4 h-4')}</button>` : ''}
      </div>

      <div class="space-y-2.5">
        ${q.options
          .map((opt, idx) => {
            let cls = 'eb-btn-touch w-full text-left p-3.5 rounded-xl border text-sm font-medium transition eb-break-safe ';
            if (!dailyQuizRuntime.answered) {
              cls += 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer';
            } else if (idx === q.answer) {
              cls += 'border-emerald-500 bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)] font-bold';
            } else if (idx === dailyQuizRuntime.selected) {
              cls += 'border-rose-400 bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger-text)]';
            } else {
              cls += 'border-[var(--border-hairline)] opacity-50';
            }
            return `<button type="button" ${dailyQuizRuntime.answered ? 'disabled' : ''} onclick="answerDailyQuiz(${idx})" class="${cls}">${escapeHtml(opt)}</button>`;
          })
          .join('')}
      </div>

      ${
        dailyQuizRuntime.answered
          ? `
        <div class="ui-alert ui-alert-warning flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="eb-break-safe flex items-start gap-2">
            <span class="shrink-0 mt-0.5">${iconSvg('lightbulb', 'w-4 h-4')}</span>
            <span><strong>Ghi nhớ:</strong> ${escapeHtml(q.explain)}</span>
          </div>
          <button type="button" onclick="nextDailyQuiz()" class="ui-btn ui-btn-primary ui-btn-md shrink-0">
            <span>${dailyQuizRuntime.idx + 1 === items.length ? 'Hoàn thành Bước 2' : 'Tiếp theo'}</span>
            ${iconSvg('arrowRight', 'w-4 h-4')}
          </button>
        </div>
      `
          : ''
      }
    </div>
  `;
}

export function restartDailyQuiz(): void {
  dailyQuizRuntime.idx = 0;
  dailyQuizRuntime.right = 0;
  dailyQuizRuntime.answered = false;
  dailyQuizRuntime.selected = null;
  renderDailyTab();
}

export function answerDailyQuiz(idx: number): void {
  if (dailyQuizRuntime.answered) return;
  startDailySessionClock();
  const items = buildDailyQuizItems();
  const q = items[dailyQuizRuntime.idx];
  if (!q) return;
  dailyQuizRuntime.answered = true;
  dailyQuizRuntime.selected = idx;
  if (idx === q.answer) dailyQuizRuntime.right++;
  renderDailyTab();
}

export function nextDailyQuiz(): void {
  const items = buildDailyQuizItems();
  const key = getTodayKey();
  appStore.getState().ensureTodayRecord();
  dailyQuizRuntime.idx++;
  dailyQuizRuntime.answered = false;
  dailyQuizRuntime.selected = null;

  if (dailyQuizRuntime.idx >= items.length) {
    let newlyDone = false;
    const score = dailyQuizRuntime.right;
    appStore.getState().updateAppState(
      (draft) => {
        const rec = draft.dailyHistory[key];
        if (!rec) return;
        rec.quizScore = score;
        rec.quizTotal = items.length;
        if (!rec.steps.quiz) {
          rec.steps.quiz = true;
          newlyDone = true;
        }
      },
      { triggerSync: true }
    );
    if (newlyDone) {
      playChime('step');
      checkDailyAllComplete();
      showToast(`Xong Bước 2 (${score}/${items.length})! Sang Bước 3 nhé.`, 'penLine', { variant: 'success' });
      dailyActiveStep = 3;
    }
  }
  renderDailyTab();
}

function renderDailyStep3Grammar(rec: DailyRecord): string {
  const g = getTodayGrammar();
  if (!g) return '<p class="type-caption text-center py-6">Chưa có dữ liệu ngữ pháp.</p>';

  const rulesHtml = (g.rules || [])
    .map((r) => {
      if (typeof r === 'string') {
        return `<li class="text-xs sm:text-sm bg-[var(--bg-surface-subtle)] rounded-xl px-3 py-2 text-[var(--text-primary)] eb-break-safe">• ${escapeHtml(r)}</li>`;
      }
      return `<li class="text-xs sm:text-sm bg-[var(--bg-surface-subtle)] rounded-xl px-3 py-2 text-[var(--text-primary)] eb-break-safe">
        <strong class="text-[var(--accent-brand-text)]">${escapeHtml(r.pattern)}</strong>${r.explanation ? `: ${escapeHtml(r.explanation)}` : ''}
        ${r.example ? `<div class="italic text-[var(--text-muted)] mt-0.5">"${escapeHtml(r.example)}"</div>` : ''}
      </li>`;
    })
    .join('');

  return `
    <div class="max-w-2xl mx-auto space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="type-h3">Bước 3: 1 Điểm Ngữ pháp + Tự đặt 1 câu tiếng Anh</h3>
          <p class="type-caption">Đọc kỹ quy tắc hôm nay, nghe câu mẫu rồi tự viết 1 câu áp dụng thực tế của riêng bạn.</p>
        </div>
        ${rec.steps.grammar ? `<span class="eb-badge eb-badge-success">${iconSvg('checkCircle2', 'w-3.5 h-3.5')}<span>Đã hoàn thành</span></span>` : ''}
      </div>

      <div class="rounded-2xl border border-[var(--accent-brand-border)] bg-[var(--bg-surface)] p-4 space-y-3">
        <h4 class="type-h3 text-[var(--accent-brand-text)] eb-break-safe">${escapeHtml(g.title)}</h4>
        <p class="text-xs sm:text-sm text-[var(--text-secondary)] eb-break-safe">${escapeHtml(g.desc || g.summary || '')}</p>
        <ul class="space-y-2">${rulesHtml}</ul>
        ${
          g.example
            ? `
          <div class="border-l-2 border-[var(--accent-brand)] pl-3 py-1 flex items-center justify-between gap-2">
            <span class="text-xs sm:text-sm italic font-medium text-[var(--text-secondary)] eb-break-safe">"${escapeHtml(g.example)}"</span>
            <button type="button" onclick="startDailySessionClock(); speakText('${escapeAttr(g.example)}')" class="ui-btn ui-btn-secondary ui-btn-sm shrink-0">
              ${iconSvg('volume2', 'w-3.5 h-3.5')}
              <span>Nghe mẫu</span>
            </button>
          </div>
        `
            : ''
        }
      </div>

      <div class="ui-card-inset p-4 space-y-3">
        <label for="daily-sentence-input" class="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
          <span class="text-[var(--accent-brand)]">${iconSvg('penLine', 'w-4 h-4')}</span>
          <span>Bài tập bắt buộc: Viết 1 câu tiếng Anh (tối thiểu 15 ký tự) áp dụng ngữ pháp hoặc từ vựng hôm nay</span>
        </label>
        <textarea
          id="daily-sentence-input"
          rows="3"
          onfocus="startDailySessionClock()"
          placeholder="VD: Since my daily commute is pretty short, I still have energy to study English every night."
          class="ui-textarea bg-[var(--bg-surface)]"
        >${escapeHtml(rec.note || '')}</textarea>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="speakDailySentence()" class="ui-btn ui-btn-secondary ui-btn-md">
            ${iconSvg('volume2', 'w-4 h-4')}
            <span>Nghe lại câu mình viết</span>
          </button>
          <button type="button" onclick="completeDailyGrammarStep()" class="ui-btn ui-btn-accent ui-btn-md font-bold">
            ${iconSvg('check', 'w-4 h-4')}
            <span>Lưu câu &amp; Hoàn thành Bước 3</span>
            ${iconSvg('arrowRight', 'w-4 h-4')}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function speakDailySentence(): void {
  const input = document.getElementById('daily-sentence-input') as HTMLTextAreaElement | null;
  const val = (input?.value || '').trim();
  if (val) speakWithRate(val);
  else showToast('Hãy viết câu trước khi nghe nhé!', 'alertTriangle', { variant: 'warning' });
}

export function completeDailyGrammarStep(): void {
  const input = document.getElementById('daily-sentence-input') as HTMLTextAreaElement | null;
  const val = (input?.value || '').trim();
  if (val.length < 15) {
    showToast('Hãy viết ít nhất 1 câu hoàn chỉnh (tối thiểu 15 ký tự) để luyện tư duy nhé!', 'alertTriangle', { variant: 'warning' });
    return;
  }
  startDailySessionClock();
  const key = getTodayKey();
  appStore.getState().ensureTodayRecord();
  let wasDone = false;
  appStore.getState().updateAppState(
    (draft) => {
      const rec = draft.dailyHistory[key];
      if (!rec) return;
      wasDone = rec.steps.grammar;
      rec.note = val;
      rec.steps.grammar = true;
    },
    { triggerSync: true }
  );

  if (!wasDone) {
    playChime('step');
    checkDailyAllComplete();
    showToast('Đã lưu câu vào nhật ký! Tiến tới Bước 4: Nói 60 giây.', 'mic', { variant: 'success' });
    dailyActiveStep = 4;
  } else {
    showToast('Đã cập nhật câu tự viết hôm nay!', 'save', { variant: 'success' });
  }
  renderDailyTab();
}

function renderDailyStep4Speaking(rec: DailyRecord): string {
  const { speechRate } = appStore.getState().appState;
  const card = getTodaySpeaking();
  if (!card) {
    return `
      <div class="text-center py-8 space-y-3">
        <p class="type-caption">Chưa có chủ đề luyện nói trong tài khoản của bạn.</p>
        <button type="button" onclick="handleImportPersonalPack()" class="ui-btn ui-btn-primary ui-btn-md">
          ${iconSvg('package', 'w-4 h-4')}
          <span>Nạp bộ dữ liệu mẫu</span>
        </button>
      </div>
    `;
  }
  const checkedMap = rec.speakingChecked || {};
  const checkedCount = card.keywords.filter((_, idx) => Boolean(checkedMap[String(idx)])).length;
  const spokenSec = rec.speakingSeconds || 0;
  const canFinish = spokenSec >= 25 || checkedCount >= 2;

  return `
    <div class="max-w-2xl mx-auto space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div class="min-w-0">
          <span class="eb-badge eb-badge-brand">${escapeHtml(card.tag)}</span>
          <h3 class="type-h2 mt-1.5 eb-break-safe">${escapeHtml(card.en)}</h3>
          <p class="type-caption mt-0.5">${escapeHtml(card.vi)}</p>
        </div>

        <div class="flex items-center gap-2 ui-card-inset px-3 py-2 shrink-0 self-start">
          <span id="daily-speak-timer" class="font-mono text-base font-extrabold w-12 text-center num ${dailySpeakRemaining <= 10 ? 'text-rose-500' : 'text-[var(--text-primary)]'}">${formatMMSS(dailySpeakRemaining)}</span>
          <button type="button" onclick="toggleDailySpeakTimer()" id="daily-speak-btn" class="ui-btn ui-btn-primary ui-btn-sm">
            ${iconSvg(dailySpeakRunning ? 'pause' : 'mic', 'w-3.5 h-3.5')}
            <span>${dailySpeakRunning ? 'Dừng' : 'Bấm giờ'}</span>
          </button>
          <button type="button" onclick="resetDailySpeakTimer()" class="ui-btn ui-btn-secondary ui-btn-icon ui-btn-sm" aria-label="Đặt lại đồng hồ 60 giây" title="Đặt lại">
            ${iconSvg('rotateCcw', 'w-3.5 h-3.5')}
          </button>
        </div>
      </div>

      <div class="ui-card-inset p-3.5">
        <div class="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5 mb-2">
          ${iconSvg('notebookPen', 'w-3.5 h-3.5 text-[var(--accent-brand)]')}
          <span>Ý chính gợi nhớ (hãy nói thành tiếng, không cần hoàn hảo):</span>
        </div>
        <ul class="space-y-1 text-xs sm:text-sm text-[var(--text-primary)]">
          ${card.bullets.map((b) => `<li class="eb-break-safe">• ${escapeHtml(b)}</li>`).join('')}
        </ul>
      </div>

      <div>
        <div class="text-xs font-semibold text-[var(--text-secondary)] mb-2">Tick ít nhất 2 từ khóa bạn đã nói được (hoặc nói tối thiểu 25 giây):</div>
        <div class="flex flex-wrap gap-2">
          ${card.keywords
            .map((kw, idx) => {
              const isCk = Boolean(checkedMap[String(idx)]);
              return `
              <button type="button" onclick="toggleDailySpeakKeyword(${idx})" aria-pressed="${isCk}" class="eb-chip eb-btn-touch px-3 py-1.5 text-xs font-semibold border transition ${isCk ? 'bg-[var(--semantic-success-soft)] border-[var(--semantic-success-border)] text-[var(--semantic-success-text)]' : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent-brand)]'}">
                <span aria-hidden="true">${iconSvg(isCk ? 'checkCircle2' : 'circle', 'w-3.5 h-3.5')}</span>
                <span>${escapeHtml(kw)}</span>
              </button>
            `;
            })
            .join('')}
        </div>
      </div>

      <details class="group rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] overflow-hidden">
        <summary class="flex items-center justify-between px-4 py-3 text-xs sm:text-sm font-semibold text-[var(--accent-brand-text)] cursor-pointer select-none">
          <span class="inline-flex items-center gap-2">${iconSvg('bookOpen', 'w-4 h-4')}<span>Xem &amp; nghe bài mẫu sau khi bạn đã tự nói</span></span>
          <span class="text-[var(--text-muted)] group-open:rotate-180 transition-transform" aria-hidden="true">${iconSvg('chevronDown', 'w-4 h-4')}</span>
        </summary>
        <div class="px-4 pb-4 pt-2 border-t border-[var(--border-hairline)]">
          <p class="text-sm leading-relaxed mb-3 eb-break-safe">"${escapeHtml(card.sample)}"</p>
          <button type="button" onclick="speakText('${escapeAttr(card.sample)}')" class="ui-btn ui-btn-primary ui-btn-sm num">
            ${iconSvg('volume2', 'w-3.5 h-3.5')}
            <span>Nghe bài mẫu (${speechRate}x)</span>
          </button>
        </div>
      </details>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
        <span class="type-caption num">Đã nói: <strong id="daily-spoken-sec" class="text-[var(--text-primary)]">${spokenSec}s</strong> • Từ khóa đã dùng: <strong class="text-[var(--text-primary)]">${checkedCount}/${card.keywords.length}</strong></span>
        <button type="button" onclick="completeDailySpeakingStep()" class="ui-btn ui-btn-md font-bold ${canFinish || rec.steps.speaking ? 'ui-btn-accent' : 'ui-btn-secondary opacity-70'}">
          ${iconSvg(rec.steps.speaking ? 'checkCircle2' : 'trophy', 'w-4 h-4')}
          <span>${rec.steps.speaking ? 'Đã xong Bước 4' : 'Hoàn thành Bước 4 & Chốt ngày'}</span>
        </button>
      </div>
    </div>
  `;
}

export function toggleDailySpeakKeyword(idx: number): void {
  startDailySessionClock();
  const key = getTodayKey();
  appStore.getState().ensureTodayRecord();
  appStore.getState().updateAppState(
    (draft) => {
      const rec = draft.dailyHistory[key];
      if (!rec) return;
      const k = String(idx);
      rec.speakingChecked[k] = !rec.speakingChecked[k];
    },
    { triggerSync: true }
  );
  renderDailyTab();
}

export function toggleDailySpeakTimer(): void {
  startDailySessionClock();
  if (dailySpeakRunning) {
    stopDailySpeakTimer();
    appStore.getState().updateAppState(() => {}, { triggerSync: true });
    renderDailyTab();
    return;
  }

  if (dailySpeakRemaining <= 0) dailySpeakRemaining = 60;
  dailySpeakRunning = true;
  const btn = document.getElementById('daily-speak-btn');
  if (btn) btn.innerHTML = `${iconSvg('pause', 'w-3.5 h-3.5')}<span>Dừng</span>`;

  dailySpeakInterval = window.setInterval(() => {
    dailySpeakRemaining--;
    const key = getTodayKey();
    appStore.getState().ensureTodayRecord();
    let totalSpoken = 0;
    appStore.getState().updateAppState(
      (draft) => {
        const rec = draft.dailyHistory[key];
        if (!rec) return;
        rec.speakingSeconds = (rec.speakingSeconds || 0) + 1;
        totalSpoken = rec.speakingSeconds;
      },
      { triggerSync: false }
    );
    const el = document.getElementById('daily-speak-timer');
    const spokenEl = document.getElementById('daily-spoken-sec');
    if (el) {
      el.textContent = formatMMSS(dailySpeakRemaining);
      el.className = `font-mono text-base font-extrabold w-12 text-center num ${dailySpeakRemaining <= 10 ? 'text-rose-500' : 'text-[var(--text-primary)]'}`;
    }
    if (spokenEl) spokenEl.textContent = `${totalSpoken}s`;
    if (dailySpeakRemaining <= 0) {
      stopDailySpeakTimer();
      appStore.getState().updateAppState(() => {}, { triggerSync: true });
      playChime('step');
      showToast('Hết 60 giây luyện nói! Nhấn Hoàn thành Bước 4 để chốt ngày nhé.', 'clock', { variant: 'success' });
      renderDailyTab();
    }
  }, 1000);
}

export function resetDailySpeakTimer(): void {
  stopDailySpeakTimer();
  dailySpeakRemaining = 60;
  renderDailyTab();
}

export function completeDailySpeakingStep(): void {
  const key = getTodayKey();
  const rec = appStore.getState().ensureTodayRecord();
  const card = getTodaySpeaking();
  if (!card) return;
  const checkedCount = card.keywords.filter((_, idx) => Boolean((rec.speakingChecked || {})[String(idx)])).length;
  if ((rec.speakingSeconds || 0) < 25 && checkedCount < 2 && !rec.steps.speaking) {
    showToast('Hãy bấm giờ nói ít nhất 25 giây hoặc tick tối thiểu 2 từ khóa đã nói nhé!', 'mic', { variant: 'warning' });
    return;
  }
  stopDailySpeakTimer();
  appStore.getState().updateAppState(
    (draft) => {
      if (draft.dailyHistory[key]) draft.dailyHistory[key].steps.speaking = true;
    },
    { triggerSync: true }
  );
  checkDailyAllComplete();
  renderDailyTab();
}
