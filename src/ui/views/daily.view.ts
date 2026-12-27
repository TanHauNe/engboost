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

function speakWithRate(text: string): void {
  speakRaw(text, appStore.getState().appState.speechRate, (reason) => {
    showToast(reason, '⚠️', { durationMs: 4200 });
  });
}

export function resetDailyRuntime(): void {
  stopDailySessionClock(false);
  stopDailySpeakTimer();
  dailyQuizRuntime = { dateKey: '', items: [], idx: 0, answered: false, selected: null, right: 0 };
  dailyVocabIdx = 0;
  dailyVocabFlipped = false;
  dailySpeakRemaining = 60;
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
  if (btn) btn.textContent = '⏸ Tạm dừng';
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
    if (btn) btn.textContent = '▶ Tiếp tục đếm giờ';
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
    showToast('🏆 Xuất sắc! Bạn đã hoàn thành 4/4 nhiệm vụ kỷ luật hôm nay!', '🔥');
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
  showToast(`Đã đặt mục tiêu kỷ luật: ${valid} phút/ngày`, '⏱️');
}

export function setDailyReminderTime(val: string): void {
  const safeVal = /^\d{2}:\d{2}$/.test(String(val || '')) ? val : '21:00';
  appStore.getState().updateAppState(
    (draft) => {
      draft.dailyReminderTime = safeVal;
    },
    { triggerSync: true }
  );
  showToast(`Đã lưu khung giờ nhắc học: ${safeVal} hằng ngày`, '⏰');
}

export function downloadDailyCalendarReminder(): void {
  const { appState } = appStore.getState();
  const ics = buildIcsReminderContent(appState.dailyReminderTime, appState.dailyTargetMinutes);
  downloadTextFile(ics, 'EngBoost_Nhac_Hoc_Hang_Ngay.ics', 'text/calendar;charset=utf-8');
  showToast(
    'Đã tải file lịch (.ics)! Mở file để thêm nhắc nhở hằng ngày vào điện thoại/Google Calendar.',
    '📅'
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
    let cls = 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400';
    if (rec?.completed) cls = 'bg-emerald-500 text-white shadow-xs';
    else if (done > 0) cls = 'bg-amber-400 text-slate-900';
    const ring = isToday ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-900' : '';
    cells.push(`
      <div title="${k}: ${done}/4 nhiệm vụ (${formatMMSS(rec?.seconds || 0)})" class="h-8 rounded-lg flex flex-col items-center justify-center text-[11px] font-bold ${cls} ${ring}">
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
  const wrap = document.getElementById('tab-daily');
  if (!wrap) return;
  const { appState } = appStore.getState();
  const rec = appStore.getState().ensureTodayRecord();
  const streak = computeDisciplineStreak(appState.dailyHistory);
  const targetMin = appState.dailyTargetMinutes || 12;
  const targetSec = targetMin * 60;
  const timePct = Math.min(100, Math.round(((rec.seconds || 0) / targetSec) * 100));

  const stepsMeta = [
    { num: 1, key: 'vocab' as const, icon: '🃏', title: 'Từ vựng', sub: `${rec.vocabDoneIds.length}/${rec.vocabIds.length} từ`, mins: '~4p' },
    { num: 2, key: 'quiz' as const, icon: '⚡', title: 'Phản xạ & Sửa lỗi', sub: rec.steps.quiz ? `${rec.quizScore}/${rec.quizTotal || 5} đúng` : '5 câu hỏi', mins: '~3p' },
    { num: 3, key: 'grammar' as const, icon: '✍️', title: 'Ngữ pháp & Viết', sub: rec.steps.grammar ? 'Đã viết' : '1 điểm + 1 câu', mins: '~2p' },
    { num: 4, key: 'speaking' as const, icon: '🎙️', title: 'Nói 60 giây', sub: rec.steps.speaking ? 'Đã nói xong' : '1 chủ đề', mins: '~3p' }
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
    <div class="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-5 sm:p-6 shadow-md space-y-4">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2 mb-1.5">
            <span class="px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-xs font-extrabold">🔥 Chuỗi kỷ luật: ${streak} ngày</span>
            <span class="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-xs font-semibold">Ngày ${getTodayKey()}</span>
          </div>
          <h2 class="text-xl sm:text-2xl font-extrabold">Kỷ luật ${targetMin} phút mỗi ngày</h2>
          <p class="text-xs text-slate-300 mt-1">Quy tắc: Hoàn thành đủ 4/4 bước bên dưới mới được tính giữ chuỗi hôm nay. Không bỏ dở giữa chừng!</p>
        </div>

        <div class="bg-white/10 backdrop-blur-xs rounded-2xl p-3.5 sm:min-w-[250px] space-y-2.5">
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="text-slate-300 font-semibold">⏱️ Thời gian học hôm nay</span>
            <span id="daily-clock-display" class="font-mono font-extrabold text-emerald-300 shrink-0">${formatMMSS(rec.seconds)} / ${targetMin}:00</span>
          </div>
          <div class="w-full h-2 bg-white/15 rounded-full overflow-hidden">
            <div id="daily-clock-bar" class="h-full bg-gradient-to-r from-emerald-400 to-indigo-400 transition-all" style="width: ${timePct}%"></div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-0.5">
            <button type="button" id="daily-clock-btn" onclick="toggleDailySessionClock()" class="eb-btn-touch flex-1 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition">
              ${dailyClockRunning ? '⏸ Tạm dừng' : '▶ Bắt đầu đếm giờ'}
            </button>
            <div class="inline-flex bg-slate-950/40 rounded-lg p-0.5 text-[11px] font-bold" role="group" aria-label="Chọn mục tiêu phút mỗi ngày">
              ${[10, 12, 15].map((m) => `<button type="button" onclick="setDailyTargetMinutes(${m})" class="px-2.5 py-1.5 rounded-md transition ${targetMin === m ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'}">${m}p</button>`).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <label for="daily-reminder-time" class="text-slate-300 font-semibold">⏰ Giờ học cố định của bạn:</label>
          <input id="daily-reminder-time" type="time" value="${escapeAttr(appState.dailyReminderTime || '21:00')}" onchange="setDailyReminderTime(this.value)" class="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-white text-xs font-bold focus:outline-none" />
        </div>
        <button type="button" onclick="downloadDailyCalendarReminder()" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold transition">
          📅 Xuất lịch nhắc hằng ngày (.ics) cho điện thoại
        </button>
      </div>
    </div>

    ${
      rec.completed
        ? `
      <div class="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <span class="text-3xl" aria-hidden="true">🏆</span>
          <div>
            <div class="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">Hoàn thành kỷ luật ngày ${getTodayKey()} (4/4 bước)!</div>
            <div class="text-xs text-emerald-700 dark:text-emerald-300">${targetMin} phút mỗi ngày = hơn ${Math.round((targetMin * 365) / 60)} giờ tiếng Anh thực chiến mỗi năm. Hẹn gặp lại bạn ngày mai!</div>
          </div>
        </div>
        <span class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold self-start sm:self-center shrink-0">🔥 Chuỗi: ${streak} ngày</span>
      </div>
    `
        : ''
    }

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
      ${stepsMeta
        .map((s) => {
          const isDone = Boolean(rec.steps[s.key]);
          const isActive = dailyActiveStep === s.num;
          const cls = isActive
            ? 'border-2 border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40 shadow-xs'
            : isDone
              ? 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300';
          return `
            <button type="button" onclick="setDailyStep(${s.num})" aria-current="${isActive ? 'step' : 'false'}" class="text-left p-3.5 rounded-2xl transition ${cls}">
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <span class="text-lg" aria-hidden="true">${isDone ? '✅' : s.icon}</span>
                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${isDone ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${s.mins}</span>
              </div>
              <div class="text-xs sm:text-sm font-extrabold">Bước ${s.num}: ${s.title}</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${s.sub}</div>
            </button>
          `;
        })
        .join('')}
    </div>

    <div class="eb-card border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6">
      ${stepBodyHtml}
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="eb-card border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="text-sm font-extrabold">📅 Lịch Kỷ Luật 28 Ngày</h3>
          <div class="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-emerald-500"></span>Đủ 4/4</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-amber-400"></span>Đang làm</span>
          </div>
        </div>
        <div class="grid grid-cols-7 gap-1.5">
          ${renderDisciplineCalendarHtml(28)}
        </div>
      </div>

      <div class="eb-card border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
        <h3 class="text-sm font-extrabold mb-3">📓 Nhật ký câu tự viết gần đây</h3>
        ${
          pastNotes.length === 0
            ? `
          <div class="py-6 text-center space-y-2">
            <p class="text-xs text-slate-500 dark:text-slate-400">Hoàn thành Bước 3 hôm nay để lưu câu tiếng Anh đầu tiên của bạn vào nhật ký!</p>
            <button type="button" onclick="setDailyStep(3)" class="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 transition">Đi tới Bước 3 →</button>
          </div>
        `
            : `
          <div class="space-y-2 max-h-48 overflow-y-auto pr-1">
            ${pastNotes
              .map(
                ([dKey, val]) => `
              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mb-0.5">${escapeHtml(dKey)}</div>
                  <div class="text-slate-700 dark:text-slate-200 italic eb-break-safe">"${escapeHtml(val.note)}"</div>
                </div>
                <button type="button" onclick="speakText('${escapeAttr(val.note)}')" class="shrink-0 w-9 h-9 rounded-lg hover:bg-indigo-100 dark:hover:bg-slate-700 text-indigo-600 dark:text-indigo-300 flex items-center justify-center transition" aria-label="Nghe lại câu bạn viết ngày ${escapeAttr(dKey)}" title="Nghe lại câu bạn viết">🔊</button>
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
    return '<p class="text-sm text-slate-500 text-center py-6">Chưa có từ vựng cho hôm nay.</p>';
  }
  if (dailyVocabIdx >= cards.length) dailyVocabIdx = 0;
  const card = cards[dailyVocabIdx];
  const doneSet = new Set(rec.vocabDoneIds);
  const isCardDone = doneSet.has(card.id);

  return `
    <div class="max-w-xl mx-auto space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-base font-extrabold">Bước 1: Nạp &amp; Ôn ${cards.length} từ trọng tâm hôm nay</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">Nghe phát âm, lật xem nghĩa và đánh giá từng từ để hoàn thành bước này.</p>
        </div>
        <span class="px-3 py-1 rounded-full text-xs font-bold ${rec.steps.vocab ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'}">
          Đã xử lý: ${doneSet.size}/${cards.length}
        </span>
      </div>

      <div class="flex gap-1.5" role="tablist" aria-label="Chọn từ vựng hôm nay">
        ${cards
          .map(
            (c, i) => `
          <button type="button" onclick="selectDailyVocab(${i})" class="h-2.5 flex-1 rounded-full transition ${doneSet.has(c.id) ? 'bg-emerald-500' : i === dailyVocabIdx ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'}" aria-label="Từ ${i + 1}: ${escapeAttr(c.term)}" title="${escapeAttr(c.term)}"></button>
        `
          )
          .join('')}
      </div>

      <div role="button" tabindex="0" onclick="toggleDailyVocabFlip()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleDailyVocabFlip();}" class="cursor-pointer select-text rounded-3xl border-2 ${isCardDone ? 'border-emerald-300 dark:border-emerald-800' : 'border-indigo-200 dark:border-indigo-900'} ${dailyVocabFlipped ? 'bg-gradient-to-br from-indigo-600 to-indigo-700 text-white' : 'bg-slate-50 dark:bg-slate-800/70'} p-5 sm:p-6 min-h-[250px] flex flex-col justify-between transition shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold px-2.5 py-1 rounded-full ${dailyVocabFlipped ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300'}">Từ ${dailyVocabIdx + 1}/${cards.length} • ${escapeHtml(card.category)}</span>
          <button type="button" onclick="event.stopPropagation(); startDailySessionClock(); speakText('${escapeAttr(dailyVocabFlipped && card.example ? card.example : card.term)}')" class="eb-btn-touch px-3 py-1.5 rounded-xl text-xs font-bold ${dailyVocabFlipped ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'}" aria-label="${dailyVocabFlipped ? 'Nghe ví dụ' : 'Nghe phát âm từ'}">
            🔊 ${dailyVocabFlipped ? 'Nghe ví dụ' : 'Nghe từ'}
          </button>
        </div>

        ${
          !dailyVocabFlipped
            ? `
          <div class="text-center my-6">
            <div class="text-2xl sm:text-3xl font-extrabold mb-1.5 eb-break-safe">${escapeHtml(card.term)}</div>
            <div class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              ${card.type ? `<span class="italic font-semibold text-indigo-600 dark:text-indigo-400">(${escapeHtml(card.type)})</span>` : ''}
              ${card.ipa ? `<span class="font-mono ml-1">${escapeHtml(card.ipa)}</span>` : ''}
            </div>
          </div>
          <div class="text-center text-xs text-slate-500 dark:text-slate-400 font-medium">Nhấn vào thẻ để xem nghĩa &amp; ví dụ ↻</div>
        `
            : `
          <div class="my-4 space-y-3">
            <div class="text-lg sm:text-xl font-extrabold eb-break-safe">${escapeHtml(card.meaning)}</div>
            ${card.example ? `<div class="bg-slate-950/20 rounded-xl p-3 text-sm italic eb-break-safe">"${escapeHtml(card.example)}"</div>` : ''}
            ${card.note ? `<div class="text-xs text-indigo-100 eb-break-safe">💡 ${escapeHtml(card.note)}</div>` : ''}
          </div>
          <div class="text-center text-xs text-indigo-200">Chọn đánh giá bên dưới để qua từ tiếp theo</div>
        `
        }
      </div>

      <div class="grid grid-cols-2 gap-3">
        <button type="button" onclick="rateDailyWord('${escapeAttr(card.id)}', 'review')" class="eb-btn-touch py-3 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-bold hover:bg-amber-100 transition">
          📌 Còn lấn cấn (Cần ôn)
        </button>
        <button type="button" onclick="rateDailyWord('${escapeAttr(card.id)}', 'mastered')" class="eb-btn-touch py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition">
          ✓ Đã nắm chắc (Thuộc)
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
    showToast('✅ Xong Bước 1! Chuyển sang Bước 2: Phản xạ & Sửa lỗi!', '⚡');
    dailyActiveStep = 2;
  }
  renderDailyTab();
}

function renderDailyStep2Quiz(rec: DailyRecord): string {
  const items = buildDailyQuizItems();
  if (!items.length) {
    return '<p class="text-sm text-slate-500 text-center py-6">Chưa có câu hỏi phản xạ hôm nay.</p>';
  }
  if (rec.steps.quiz && dailyQuizRuntime.idx >= items.length) {
    return `
      <div class="text-center py-6 max-w-md mx-auto space-y-3">
        <div class="text-4xl" aria-hidden="true">⚡</div>
        <h3 class="text-lg font-extrabold">Đã hoàn thành Bước 2!</h3>
        <p class="text-sm text-slate-600 dark:text-slate-300">Kết quả hôm nay: <strong class="text-emerald-600">${rec.quizScore} / ${items.length}</strong> câu đúng.</p>
        <div class="flex flex-wrap justify-center gap-2 pt-2">
          <button type="button" onclick="restartDailyQuiz()" class="eb-btn-touch px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold transition">↻ Làm lại</button>
          <button type="button" onclick="setDailyStep(3)" class="eb-btn-touch px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition">Sang Bước 3: Ngữ pháp →</button>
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
          <h3 class="text-base font-extrabold">Bước 2: Phản xạ nhanh &amp; Sửa lỗi (${items.length} câu)</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">${q.kind === 'vocab' ? 'Kiểm tra lại từ vựng hôm nay' : 'Sửa lỗi dịch Việt → Anh thực chiến'}</p>
        </div>
        <span class="text-xs font-bold text-indigo-600 dark:text-indigo-400">Câu ${dailyQuizRuntime.idx + 1} / ${items.length}</span>
      </div>

      <div class="p-4 rounded-2xl ${q.kind === 'fix' ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900' : 'bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900'} flex items-center justify-between gap-3">
        <div class="text-sm sm:text-base font-extrabold eb-break-safe">${escapeHtml(q.prompt)}</div>
        ${q.kind === 'vocab' ? `<button type="button" onclick="speakText('${escapeAttr(q.speak)}')" class="shrink-0 w-10 h-10 rounded-xl bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 shadow-xs flex items-center justify-center" aria-label="Nghe phát âm từ hỏi">🔊</button>` : ''}
      </div>

      <div class="space-y-2.5">
        ${q.options
          .map((opt, idx) => {
            let cls = 'eb-btn-touch w-full text-left p-3.5 rounded-xl border text-sm font-semibold transition eb-break-safe ';
            if (!dailyQuizRuntime.answered) {
              cls += 'border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800 cursor-pointer';
            } else if (idx === q.answer) {
              cls += 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200';
            } else if (idx === dailyQuizRuntime.selected) {
              cls += 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300';
            } else {
              cls += 'border-slate-200 dark:border-slate-800 opacity-50';
            }
            return `<button type="button" ${dailyQuizRuntime.answered ? 'disabled' : ''} onclick="answerDailyQuiz(${idx})" class="${cls}">${escapeHtml(opt)}</button>`;
          })
          .join('')}
      </div>

      ${
        dailyQuizRuntime.answered
          ? `
        <div class="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="eb-break-safe"><strong>💡 Ghi nhớ:</strong> ${escapeHtml(q.explain)}</div>
          <button type="button" onclick="nextDailyQuiz()" class="eb-btn-touch shrink-0 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
            ${dailyQuizRuntime.idx + 1 === items.length ? 'Hoàn thành Bước 2 →' : 'Tiếp →'}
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
      showToast(`✅ Xong Bước 2 (${score}/${items.length})! Sang Bước 3 nhé!`, '✍️');
      dailyActiveStep = 3;
    }
  }
  renderDailyTab();
}

function renderDailyStep3Grammar(rec: DailyRecord): string {
  const g = getTodayGrammar();
  if (!g) return '<p class="text-sm text-slate-500 text-center py-6">Chưa có dữ liệu ngữ pháp.</p>';

  const rulesHtml = (g.rules || [])
    .map((r) => {
      if (typeof r === 'string') {
        return `<li class="text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/70 rounded-xl px-3 py-2 eb-break-safe">• ${escapeHtml(r)}</li>`;
      }
      return `<li class="text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/70 rounded-xl px-3 py-2 eb-break-safe">
        <strong class="text-indigo-700 dark:text-indigo-300">${escapeHtml(r.pattern)}</strong>${r.explanation ? `: ${escapeHtml(r.explanation)}` : ''}
        ${r.example ? `<div class="italic text-slate-500 dark:text-slate-400 mt-0.5">"${escapeHtml(r.example)}"</div>` : ''}
      </li>`;
    })
    .join('');

  return `
    <div class="max-w-2xl mx-auto space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-base font-extrabold">Bước 3: 1 Điểm Ngữ pháp + Tự đặt 1 câu tiếng Anh</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">Đọc kỹ quy tắc hôm nay, nghe câu mẫu rồi tự viết 1 câu áp dụng thực tế của riêng bạn.</p>
        </div>
        ${rec.steps.grammar ? '<span class="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold">✅ Đã hoàn thành</span>' : ''}
      </div>

      <div class="rounded-2xl border border-indigo-200/80 dark:border-indigo-900 p-4 space-y-3">
        <h4 class="text-base font-extrabold text-indigo-700 dark:text-indigo-300 eb-break-safe">${escapeHtml(g.title)}</h4>
        <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 eb-break-safe">${escapeHtml(g.desc || g.summary || '')}</p>
        <ul class="space-y-2">${rulesHtml}</ul>
        ${
          g.example
            ? `
          <div class="bg-indigo-50/70 dark:bg-indigo-950/40 rounded-xl p-3 flex items-center justify-between gap-2">
            <span class="text-xs sm:text-sm italic font-medium eb-break-safe">"${escapeHtml(g.example)}"</span>
            <button type="button" onclick="startDailySessionClock(); speakText('${escapeAttr(g.example)}')" class="eb-btn-touch shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 text-xs font-bold shadow-xs">🔊 Nghe mẫu</button>
          </div>
        `
            : ''
        }
      </div>

      <div class="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
        <label for="daily-sentence-input" class="block text-xs sm:text-sm font-extrabold">
          ✍️ Bài tập bắt buộc: Viết 1 câu tiếng Anh (tối thiểu 15 ký tự) áp dụng ngữ pháp hoặc từ vựng hôm nay
        </label>
        <textarea
          id="daily-sentence-input"
          rows="3"
          onfocus="startDailySessionClock()"
          placeholder="VD: Since my daily commute is pretty short, I still have energy to study English every night."
          class="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        >${escapeHtml(rec.note || '')}</textarea>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="speakDailySentence()" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition">
            🔊 Nghe lại câu mình viết
          </button>
          <button type="button" onclick="completeDailyGrammarStep()" class="eb-btn-touch px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition">
            ✅ Lưu câu &amp; Hoàn thành Bước 3 →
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
  else showToast('Hãy viết câu trước khi nghe nhé!', '⚠️');
}

export function completeDailyGrammarStep(): void {
  const input = document.getElementById('daily-sentence-input') as HTMLTextAreaElement | null;
  const val = (input?.value || '').trim();
  if (val.length < 15) {
    showToast('Hãy viết ít nhất 1 câu hoàn chỉnh (tối thiểu 15 ký tự) để ép não tư duy nhé!', '💪');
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
    showToast('✅ Đã lưu câu vào nhật ký! Tiến tới Bước 4: Nói 60 giây!', '🎙️');
    dailyActiveStep = 4;
  } else {
    showToast('Đã cập nhật câu tự viết hôm nay!', '💾');
  }
  renderDailyTab();
}

function renderDailyStep4Speaking(rec: DailyRecord): string {
  const { speechRate } = appStore.getState().appState;
  const card = getTodaySpeaking();
  if (!card) {
    return `
      <div class="text-center py-8 space-y-3">
        <p class="text-sm text-slate-500">Chưa có chủ đề luyện nói trong tài khoản của bạn.</p>
        <button type="button" onclick="handleImportPersonalPack()" class="eb-btn-touch px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">📦 Nạp bộ dữ liệu mẫu</button>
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
          <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">${escapeHtml(card.tag)}</span>
          <h3 class="text-base sm:text-lg font-extrabold mt-1 eb-break-safe">${escapeHtml(card.en)}</h3>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">${escapeHtml(card.vi)}</p>
        </div>

        <div class="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 shrink-0 self-start">
          <span id="daily-speak-timer" class="font-mono text-base font-extrabold w-10 text-center ${dailySpeakRemaining <= 10 ? 'text-rose-600' : ''}">${dailySpeakRemaining}s</span>
          <button type="button" onclick="toggleDailySpeakTimer()" id="daily-speak-btn" class="eb-btn-touch px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
            ${dailySpeakRunning ? 'Dừng' : '🎙️ Bấm giờ 60s'}
          </button>
          <button type="button" onclick="resetDailySpeakTimer()" class="eb-btn-touch px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-xs font-bold" aria-label="Đặt lại đồng hồ 60 giây" title="Đặt lại">↻</button>
        </div>
      </div>

      <div class="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5">
        <div class="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">📝 Ý chính gợi nhớ (hãy nói thành tiếng, không cần hoàn hảo):</div>
        <ul class="space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
          ${card.bullets.map((b) => `<li class="eb-break-safe">• ${escapeHtml(b)}</li>`).join('')}
        </ul>
      </div>

      <div>
        <div class="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Tick ít nhất 2 từ khóa bạn đã nói được (hoặc nói tối thiểu 25 giây):</div>
        <div class="flex flex-wrap gap-2">
          ${card.keywords
            .map((kw, idx) => {
              const isCk = Boolean(checkedMap[String(idx)]);
              return `
              <button type="button" onclick="toggleDailySpeakKeyword(${idx})" aria-pressed="${isCk}" class="eb-btn-touch inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${isCk ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-400 text-emerald-700 dark:text-emerald-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400'}">
                <span aria-hidden="true">${isCk ? '✅' : '○'}</span><span>${escapeHtml(kw)}</span>
              </button>
            `;
            })
            .join('')}
        </div>
      </div>

      <details class="group rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 overflow-hidden">
        <summary class="flex items-center justify-between px-4 py-3 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer select-none">
          <span>📖 Xem &amp; nghe bài mẫu sau khi bạn đã tự nói</span>
          <span class="text-xs text-slate-400 group-open:rotate-180 transition-transform" aria-hidden="true">▼</span>
        </summary>
        <div class="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-slate-700">
          <p class="text-sm leading-relaxed mb-3 eb-break-safe">"${escapeHtml(card.sample)}"</p>
          <button type="button" onclick="speakText('${escapeAttr(card.sample)}')" class="eb-btn-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
            🔊 Nghe bài mẫu (${speechRate}x)
          </button>
        </div>
      </details>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
        <span class="text-xs text-slate-500 dark:text-slate-400">Đã nói: <strong id="daily-spoken-sec">${spokenSec}s</strong> • Từ khóa đã dùng: <strong>${checkedCount}/${card.keywords.length}</strong></span>
        <button type="button" onclick="completeDailySpeakingStep()" class="eb-btn-touch px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition ${canFinish || rec.steps.speaking ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}">
          ${rec.steps.speaking ? '✅ Đã xong Bước 4' : '🏁 Hoàn thành Bước 4 & Chốt ngày'}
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
  if (btn) btn.textContent = 'Dừng';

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
      el.textContent = `${dailySpeakRemaining}s`;
      el.className = `font-mono text-base font-extrabold w-10 text-center ${dailySpeakRemaining <= 10 ? 'text-rose-600' : ''}`;
    }
    if (spokenEl) spokenEl.textContent = `${totalSpoken}s`;
    if (dailySpeakRemaining <= 0) {
      stopDailySpeakTimer();
      appStore.getState().updateAppState(() => {}, { triggerSync: true });
      playChime('step');
      showToast('Hết 60 giây luyện nói! Nhấn nút Hoàn thành Bước 4 để chốt ngày nhé!', '⏱️');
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
    showToast('Hãy bấm giờ nói ít nhất 25 giây hoặc tick tối thiểu 2 từ khóa đã nói nhé!', '🎙️');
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
