import {
  computeDisciplineStreak,
  getAllCategories,
  getAllGrammar,
  getAllMistakes,
  getAllVocab,
  getDailyDoneCount
} from '../../core/state-ops';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml, formatMMSS } from '../../utils/helpers';
import { iconSvg } from '../../utils/icons';
import { renderDisciplineCalendarHtml } from './daily.view';

export function renderDashboardDailyWidget(): void {
  const wrap = document.getElementById('dash-daily-widget');
  if (!wrap) return;

  const { appState, authUser } = appStore.getState();
  const rec = appStore.getState().ensureTodayRecord();
  const done = getDailyDoneCount(rec);
  const streak = computeDisciplineStreak(appState.dailyHistory);
  const target = appState.dailyTargetMinutes || 12;
  const hoursLeft = Math.max(0, 23 - new Date().getHours());

  const stepPills = (
    [
      { k: 'vocab', label: '1. Từ vựng' },
      { k: 'quiz', label: '2. Phản xạ & Sửa lỗi' },
      { k: 'grammar', label: '3. Ngữ pháp & Viết' },
      { k: 'speaking', label: '4. Nói 60s' }
    ] as const
  )
    .map(
      (s) => `
      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${rec.steps[s.k] ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
        <span aria-hidden="true">${rec.steps[s.k] ? '✅' : '○'}</span><span>${s.label}</span>
      </span>
    `
    )
    .join('');

  const completedDaysTotal = Object.values(appState.dailyHistory).filter((x) => x.completed).length;

  const guestSyncPrompt = !authUser
    ? `
      <div class="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          ${iconSvg('shieldCheck', 'w-4 h-4 text-indigo-500 shrink-0')}
          <span>Đang học ở chế độ khách (lưu trên máy này). Đăng nhập để đồng bộ đa thiết bị &amp; giữ tiến độ theo tài khoản.</span>
        </div>
        <button type="button" onclick="openAuthModal('login')" class="shrink-0 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900 font-bold transition">
          Đăng nhập ngay →
        </button>
      </div>
    `
    : '';

  wrap.innerHTML = `
    <div class="eb-card border-2 ${rec.completed ? 'border-emerald-400 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-amber-300 dark:border-amber-800'} p-4 sm:p-5">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="space-y-2.5 flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${rec.completed ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}">
              ${rec.completed ? '🏆 ĐÃ HOÀN THÀNH HÔM NAY' : `⚠️ CHƯA XONG BÀI KỶ LUẬT (Còn ~${hoursLeft}h)`}
            </span>
            <span class="text-xs font-bold text-slate-600 dark:text-slate-300">
              🔥 Chuỗi kỷ luật: ${streak} ngày • ⏱️ Đã học: ${formatMMSS(rec.seconds)} / ${target}:00
            </span>
          </div>
          <h3 class="text-base sm:text-lg font-extrabold eb-break-safe">
            ${rec.completed ? 'Tuyệt vời! Bạn đã giữ vững kỷ luật tiếng Anh hôm nay.' : `Nhiệm vụ bắt buộc ${target} phút hôm nay (${done}/4 bước)`}
          </h3>
          <div class="flex flex-wrap gap-1.5">${stepPills}</div>
        </div>

        <div class="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
          <button type="button" onclick="openDailyProgram()" class="eb-btn-touch px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white text-sm font-extrabold shadow-sm transition active:scale-[0.98]">
            ${rec.completed ? '👀 Xem lại bài hôm nay' : done > 0 ? '🔥 Tiếp tục bài hôm nay →' : `🔥 Bắt đầu ${target} phút ngay →`}
          </button>
          <button type="button" onclick="downloadDailyCalendarReminder()" class="eb-btn-touch px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition">
            📅 Thêm lịch nhắc ${escapeHtml(appState.dailyReminderTime || '21:00')} hằng ngày
          </button>
        </div>
      </div>

      <div class="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-2">
          <span>Lịch Kỷ Luật 14 ngày gần nhất (Xanh = Đủ 4/4 • Vàng = Đang làm dở)</span>
          <span>${completedDaysTotal} ngày hoàn thành</span>
        </div>
        <div class="eb-calendar-14">
          ${renderDisciplineCalendarHtml(14)}
        </div>
      </div>
      ${guestSyncPrompt}
    </div>
  `;
}

export function renderDashboard(): void {
  const { appState, authUser } = appStore.getState();

  const all = getAllVocab(appState);
  const total = all.length;
  const mastered = all.filter((v) => appState.statusMap[v.id] === 'mastered').length;
  const review = all.filter((v) => appState.statusMap[v.id] === 'review').length;
  const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

  const dStreak = computeDisciplineStreak(appState.dailyHistory);
  const setText = (id: string, val: string | number): void => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };

  setText(
    'dash-greeting',
    authUser
      ? `Chào ${authUser.displayName}! Sẵn sàng luyện giao tiếp hôm nay chưa?`
      : 'Chào bạn! Sẵn sàng luyện giao tiếp hôm nay chưa?'
  );
  setText('dash-streak', `${dStreak} ngày kỷ luật`);
  setText('dash-percent', `${pct}%`);
  setText('dash-fraction', `${mastered} / ${total} từ`);
  setText('stat-total', total);
  setText('stat-custom', `${appState.customVocab.length} từ tự thêm/nhập`);
  setText('stat-mastered', mastered);
  setText('stat-review', review);

  const acc = appState.quizTotalQ > 0 ? `${Math.round((appState.quizTotalRight / appState.quizTotalQ) * 100)}%` : '—';
  setText('stat-quiz-acc', acc);
  setText('stat-quiz-sessions', `${appState.quizSessions || 0} lượt hoàn thành`);

  setText(
    'stat-grammar-count',
    `${getAllGrammar(appState).length} chủ điểm${appState.customGrammar.length ? ` (+${appState.customGrammar.length} mới)` : ''}`
  );
  setText(
    'stat-mistakes-count',
    `${getAllMistakes(appState).length} lỗi${appState.customMistakes.length ? ` (+${appState.customMistakes.length} mới)` : ''}`
  );

  renderDashboardDailyWidget();

  const barsEl = document.getElementById('dash-category-bars');
  if (!barsEl) return;
  const cats = getAllCategories(appState);
  if (cats.length === 0) {
    barsEl.innerHTML = `
      <div class="col-span-full text-center py-6 space-y-3">
        <p class="text-xs text-slate-500 dark:text-slate-400">Kho từ vựng của tài khoản này hiện đang trống. Hãy bắt đầu nạp từ mới từ Gemini, thêm thủ công hoặc nạp bộ mẫu!</p>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" onclick="openGeminiModal()" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 text-white text-xs font-bold">✨ Nhập từ Gemini</button>
          <button type="button" onclick="openImportModal('single')" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold">+ Thêm từ</button>
          <button type="button" onclick="handleImportPersonalPack()" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">📦 Nạp bộ 132 từ mẫu</button>
        </div>
      </div>
    `;
    return;
  }
  barsEl.innerHTML = cats
    .map((cat) => {
      const items = all.filter((v) => v.category === cat);
      const mCount = items.filter((v) => appState.statusMap[v.id] === 'mastered').length;
      const cPct = items.length > 0 ? Math.round((mCount / items.length) * 100) : 0;
      const safeCat = escapeHtml(cat);
      return `
        <button type="button" onclick="openVocabCategory('${escapeAttr(cat)}')" class="w-full text-left cursor-pointer group p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-slate-800 border border-transparent hover:border-indigo-200 dark:hover:border-indigo-900 transition">
          <div class="flex items-center justify-between gap-2 text-xs mb-2">
            <span class="font-bold text-slate-800 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition eb-break-safe">${safeCat}</span>
            <span class="shrink-0 font-semibold text-slate-500 dark:text-slate-400">${mCount}/${items.length} (${cPct}%)</span>
          </div>
          <div class="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div class="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500" style="width: ${cPct}%"></div>
          </div>
        </button>
      `;
    })
    .join('');
}
