import { Alert, Button, EmptyState, renderDashboardSkeleton } from '../../components/ui';
import {
  computeDisciplineStreak,
  formatTimeLeftToday,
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

  const { appState, authUser, sessionExpired, syncError } = appStore.getState();
  const rec = appStore.getState().ensureTodayRecord();
  const done = getDailyDoneCount(rec);
  const target = appState.dailyTargetMinutes || 12;
  const timeLeftLabel = formatTimeLeftToday();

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
      <span class="eb-badge ${rec.steps[s.k] ? 'eb-badge-success' : 'eb-badge-neutral'}">
        <span class="shrink-0" aria-hidden="true">${iconSvg(rec.steps[s.k] ? 'checkCircle2' : 'circle', 'w-3.5 h-3.5')}</span>
        <span>${s.label}</span>
      </span>
    `
    )
    .join('');

  const completedDaysTotal = Object.values(appState.dailyHistory).filter((x) => x.completed).length;

  const guestSyncPrompt = !authUser
    ? `
      <div class="mt-3.5 pt-3.5 border-t border-[var(--border-hairline)]">
        ${Alert({
          variant: 'accent',
          message: 'Đang học ở chế độ khách (lưu cục bộ). Đăng nhập để đồng bộ đa thiết bị & tách dữ liệu riêng theo tài khoản.',
          actionLabel: 'Đăng nhập',
          actionOnClick: "openAuthModal('login')"
        })}
      </div>
    `
    : '';

  const sessionAlertHtml = sessionExpired
    ? `<div class="mb-4">${Alert({
        variant: 'danger',
        title: 'Phiên đăng nhập đã hết hạn (401)',
        message: syncError || 'Vui lòng đăng nhập lại để tiếp tục đồng bộ tiến độ của bạn.',
        actionLabel: 'Đăng nhập lại',
        actionOnClick: "openAuthModal('login')"
      })}</div>`
    : '';

  const primaryCtaLabel = rec.completed
    ? 'Xem lại bài hôm nay'
    : done > 0
      ? 'Tiếp tục bài hôm nay'
      : `Bắt đầu ${target} phút ngay`;

  wrap.innerHTML = `
    ${sessionAlertHtml}
    <div class="ui-card ${rec.completed ? 'border-emerald-500/35' : 'border-amber-500/35'} p-4 sm:p-5">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
        <div class="space-y-2.5 flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="eb-badge ${rec.completed ? 'eb-badge-solid-success' : 'eb-badge-solid-warning'} num">
              ${iconSvg(rec.completed ? 'trophy' : 'alertTriangle', 'w-3.5 h-3.5 shrink-0')}
              <span>${rec.completed ? 'ĐÃ HOÀN THÀNH HÔM NAY' : `CHƯA XONG BÀI KỶ LUẬT (${timeLeftLabel})`}</span>
            </span>
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] num">
              <span class="text-[var(--text-muted)]">${iconSvg('clock', 'w-3.5 h-3.5')}</span>
              <span>Đã học: ${formatMMSS(rec.seconds)} / ${target}:00</span>
            </span>
          </div>
          <h3 class="type-h2 eb-break-safe num">
            ${rec.completed ? 'Tuyệt vời! Bạn đã giữ vững kỷ luật tiếng Anh hôm nay.' : `Nhiệm vụ bắt buộc ${target} phút hôm nay (${done}/4 bước)`}
          </h3>
          <div class="flex flex-wrap gap-1.5">${stepPills}</div>
        </div>

        <div class="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
          <button type="button" onclick="openDailyProgram()" class="ui-btn ui-btn-lg bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white font-bold shadow-xs">
            ${iconSvg(rec.completed ? 'eye' : 'flame', 'w-4 h-4 shrink-0')}
            <span>${primaryCtaLabel}</span>
            ${rec.completed ? '' : iconSvg('arrowRight', 'w-4 h-4 shrink-0')}
          </button>
          ${Button({
            label: `Lịch nhắc ${appState.dailyReminderTime || '21:00'}`,
            icon: 'calendar',
            variant: 'secondary',
            size: 'md',
            onClickAttr: 'downloadDailyCalendarReminder()'
          })}
        </div>
      </div>

      <div class="mt-3.5 pt-3.5 border-t border-[var(--border-hairline)]">
        <div class="flex flex-wrap items-center justify-between gap-2 type-caption mb-2">
          <span>Lịch Kỷ Luật 14 ngày gần nhất (Xanh = Đủ 4/4 • Vàng = Đang làm dở)</span>
          <span class="num font-semibold text-[var(--text-secondary)]">${completedDaysTotal} ngày hoàn thành</span>
        </div>
        <div class="eb-calendar-14 num">
          ${renderDisciplineCalendarHtml(14)}
        </div>
      </div>
      ${guestSyncPrompt}
    </div>
  `;
}

export function renderDashboard(): void {
  const { appState, authUser, initialDataLoading } = appStore.getState();
  const skeletonSlot = document.getElementById('dashboard-skeleton-slot');
  const contentSlot = document.getElementById('dashboard-content');

  if (initialDataLoading) {
    if (skeletonSlot) {
      skeletonSlot.innerHTML = renderDashboardSkeleton();
      skeletonSlot.classList.remove('hidden');
    }
    contentSlot?.classList.add('hidden');
    return;
  }

  if (skeletonSlot) {
    skeletonSlot.classList.add('hidden');
    skeletonSlot.innerHTML = '';
  }
  contentSlot?.classList.remove('hidden');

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
  setText('stat-custom', `${appState.customVocab.length} từ trong kho`);
  setText('stat-mastered', mastered);
  setText('stat-review', review);

  const acc = appState.quizTotalQ > 0 ? `${Math.round((appState.quizTotalRight / appState.quizTotalQ) * 100)}%` : '—';
  setText('stat-quiz-acc', acc);
  setText('stat-quiz-sessions', `${appState.quizSessions || 0} lượt hoàn thành`);

  setText('stat-grammar-count', `${getAllGrammar(appState).length} chủ điểm`);
  setText('stat-mistakes-count', `${getAllMistakes(appState).length} lỗi`);

  renderDashboardDailyWidget();

  const barsEl = document.getElementById('dash-category-bars');
  if (!barsEl) return;
  const cats = getAllCategories(appState);
  if (cats.length === 0) {
    barsEl.innerHTML = `<div class="col-span-full">${EmptyState({
      icon: 'layers',
      title: 'Kho từ vựng hiện đang trống',
      description: 'Hãy bắt đầu nạp từ mới từ Gemini, thêm thủ công hoặc nạp bộ 132 từ mẫu để theo dõi tiến độ theo chủ đề.',
      className: 'border-0 shadow-none bg-transparent py-6',
      actions: [
        { label: 'Nhập từ Gemini', icon: 'sparkles', variant: 'primary', size: 'md', onClickAttr: 'openGeminiModal()' },
        { label: 'Thêm từ mới', icon: 'plus', variant: 'secondary', size: 'md', onClickAttr: "openImportModal('single')" },
        { label: 'Nạp bộ 132 từ mẫu', icon: 'download', variant: 'secondary', size: 'md', onClickAttr: 'handleImportPersonalPack()' }
      ]
    })}</div>`;
    return;
  }
  barsEl.innerHTML = cats
    .map((cat) => {
      const items = all.filter((v) => v.category === cat);
      const mCount = items.filter((v) => appState.statusMap[v.id] === 'mastered').length;
      const cPct = items.length > 0 ? Math.round((mCount / items.length) * 100) : 0;
      const safeCat = escapeHtml(cat);
      return `
        <button type="button" onclick="openVocabCategory('${escapeAttr(cat)}')" class="w-full text-left cursor-pointer group p-3 sm:p-3.5 rounded-xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] hover:border-[var(--accent-brand-border)] transition">
          <div class="flex items-center justify-between gap-2 text-xs mb-2">
            <span class="font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-brand-text)] transition eb-break-safe">${safeCat}</span>
            <span class="shrink-0 font-semibold text-[var(--text-muted)] num">${mCount}/${items.length} (${cPct}%)</span>
          </div>
          <div class="w-full h-2 bg-[var(--border-hairline)] rounded-full overflow-hidden">
            <div class="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500" style="width: ${cPct}%"></div>
          </div>
        </button>
      `;
    })
    .join('');
}
