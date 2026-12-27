// @ts-check
/**
 * Tab 1: Dashboard View (Overview metrics, 14-day discipline calendar, category mastery bars).
 */
(function initDashboardView(root) {
  'use strict';

  function renderDashboardDailyWidget() {
    const app = root.EngBoostApp;
    const U = root.EngBoostUtils;
    const S = root.EngBoostState;
    const wrap = document.getElementById('dash-daily-widget');
    if (!wrap) return;

    const state = app.getState();
    const rec = app.ensureTodayRecord();
    const done = S.getDailyDoneCount(rec);
    const streak = S.computeDisciplineStreak(state.dailyHistory);
    const target = state.dailyTargetMinutes || 12;
    const hoursLeft = Math.max(0, 23 - new Date().getHours());

    const stepPills = [
      { k: 'vocab', label: '1. Từ vựng' },
      { k: 'quiz', label: '2. Phản xạ & Sửa lỗi' },
      { k: 'grammar', label: '3. Ngữ pháp & Viết' },
      { k: 'speaking', label: '4. Nói 60s' }
    ].map(s => `
      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${rec.steps[s.k] ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
        <span aria-hidden="true">${rec.steps[s.k] ? '✅' : '○'}</span><span>${s.label}</span>
      </span>
    `).join('');

    const completedDaysTotal = Object.values(state.dailyHistory || {}).filter(x => x && x.completed).length;

    wrap.innerHTML = `
      <div class="eb-card border-2 ${rec.completed ? 'border-emerald-400 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-amber-300 dark:border-amber-800'} p-4 sm:p-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-2.5 flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${rec.completed ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}">
                ${rec.completed ? '🏆 ĐÃ HOÀN THÀNH HÔM NAY' : `⚠️ CHƯA XONG BÀI KỶ LUẬT (Còn ~${hoursLeft}h)`}
              </span>
              <span class="text-xs font-bold text-slate-600 dark:text-slate-300">
                🔥 Chuỗi kỷ luật: ${streak} ngày • ⏱️ Đã học: ${U.formatMMSS(rec.seconds)} / ${target}:00
              </span>
            </div>
            <h3 class="text-base sm:text-lg font-extrabold eb-break-safe">
              ${rec.completed ? 'Tuyệt vời! Bạn đã giữ vững kỷ luật tiếng Anh hôm nay.' : `Nhiệm vụ bắt buộc ${target} phút hôm nay (${done}/4 bước)`}
            </h3>
            <div class="flex flex-wrap gap-1.5">${stepPills}</div>
          </div>

          <div class="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
            <button type="button" onclick="openDailyProgram()" class="eb-btn-touch px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white text-sm font-extrabold shadow-sm transition active:scale-[0.98]">
              ${rec.completed ? '👀 Xem lại bài hôm nay' : (done > 0 ? '🔥 Tiếp tục bài hôm nay →' : `🔥 Bắt đầu ${target} phút ngay →`)}
            </button>
            <button type="button" onclick="downloadDailyCalendarReminder()" class="eb-btn-touch px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition">
              📅 Thêm lịch nhắc ${U.escapeHtml(state.dailyReminderTime || '21:00')} hằng ngày
            </button>
          </div>
        </div>

        <div class="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-2">
            <span>Lịch Kỷ Luật 14 ngày gần nhất (Xanh = Đủ 4/4 • Vàng = Đang làm dở)</span>
            <span>${completedDaysTotal} ngày hoàn thành</span>
          </div>
          <div class="eb-calendar-14">
            ${root.EngBoostDailyView.renderDisciplineCalendarHtml(14)}
          </div>
        </div>
      </div>
    `;
  }

  function renderDashboard() {
    const app = root.EngBoostApp;
    const U = root.EngBoostUtils;
    const S = root.EngBoostState;
    const state = app.getState();

    const all = S.getAllVocab(state);
    const total = all.length;
    const mastered = all.filter(v => state.statusMap[v.id] === 'mastered').length;
    const review = all.filter(v => state.statusMap[v.id] === 'review').length;
    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

    const dStreak = S.computeDisciplineStreak(state.dailyHistory);
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    setText('dash-streak', `${dStreak} ngày kỷ luật`);
    setText('dash-percent', `${pct}%`);
    setText('dash-fraction', `${mastered} / ${total} từ`);
    setText('stat-total', total);
    setText('stat-custom', `${state.customVocab.length} từ tự thêm/nhập`);
    setText('stat-mastered', mastered);
    setText('stat-review', review);

    const acc = state.quizTotalQ > 0 ? `${Math.round((state.quizTotalRight / state.quizTotalQ) * 100)}%` : '—';
    setText('stat-quiz-acc', acc);
    setText('stat-quiz-sessions', `${state.quizSessions || 0} lượt hoàn thành`);

    setText(
      'stat-grammar-count',
      `${S.getAllGrammar(state).length} chủ điểm${state.customGrammar.length ? ` (+${state.customGrammar.length} mới)` : ''}`
    );
    setText(
      'stat-mistakes-count',
      `${S.getAllMistakes(state).length} lỗi${state.customMistakes.length ? ` (+${state.customMistakes.length} mới)` : ''}`
    );

    renderDashboardDailyWidget();

    const barsEl = document.getElementById('dash-category-bars');
    if (!barsEl) return;
    barsEl.innerHTML = S.getAllCategories(state).map(cat => {
      const items = all.filter(v => v.category === cat);
      const mCount = items.filter(v => state.statusMap[v.id] === 'mastered').length;
      const cPct = items.length > 0 ? Math.round((mCount / items.length) * 100) : 0;
      const safeCat = U.escapeHtml(cat);
      return `
        <button type="button" onclick="openVocabCategory('${U.escapeAttr(cat)}')" class="w-full text-left cursor-pointer group p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-slate-800 border border-transparent hover:border-indigo-200 dark:hover:border-indigo-900 transition">
          <div class="flex items-center justify-between gap-2 text-xs mb-2">
            <span class="font-bold text-slate-800 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition eb-break-safe">${safeCat}</span>
            <span class="shrink-0 font-semibold text-slate-500 dark:text-slate-400">${mCount}/${items.length} (${cPct}%)</span>
          </div>
          <div class="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div class="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500" style="width: ${cPct}%"></div>
          </div>
        </button>
      `;
    }).join('');
  }

  root.EngBoostDashboardView = {
    renderDashboard,
    renderDashboardDailyWidget
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
