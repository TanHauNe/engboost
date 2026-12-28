import { EmptyState } from '../../components/ui';
import { getAllSpeaking } from '../../core/state-ops';
import type { SpeakingCardItem } from '../../schemas/app.schema';
import { playChime } from '../../services/speech.service';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml, formatMMSS } from '../../utils/helpers';
import { iconSvg } from '../../utils/icons';
import { showToast } from '../ui-kit';

interface SpeakingTimerState {
  duration: number;
  seconds: number;
  running: boolean;
  interval: number | null;
}

const speakingTimers: Record<string, SpeakingTimerState> = {};
const speakingChecked: Record<string, boolean> = {};
const completedSpeakingIds = new Set<string>();
let activeSpeakingId: string | null = null;

export function stopAllSpeakingTimers(): void {
  Object.values(speakingTimers).forEach((t) => {
    if (t.interval !== null) {
      clearInterval(t.interval);
      t.interval = null;
    }
    t.running = false;
  });
}

function getKeywordProgress(card: SpeakingCardItem): { checked: number; total: number } {
  const total = card.keywords.length;
  const checked = card.keywords.filter((_, idx) => Boolean(speakingChecked[`${card.id}_${idx}`])).length;
  return { checked, total };
}

function isTopicPracticed(card: SpeakingCardItem): boolean {
  const { checked, total } = getKeywordProgress(card);
  return completedSpeakingIds.has(card.id) || (total > 0 && checked >= Math.min(2, total));
}

export function selectSpeakingCard(id: string): void {
  if (activeSpeakingId === id) return;
  stopAllSpeakingTimers();
  activeSpeakingId = id;
  renderSpeakingSection();
}

export function stepSpeakingCard(delta: number): void {
  const cards = getAllSpeaking(appStore.getState().appState);
  if (!cards.length) return;
  const curIdx = Math.max(
    0,
    cards.findIndex((c) => c.id === activeSpeakingId)
  );
  const nextIdx = (curIdx + delta + cards.length) % cards.length;
  selectSpeakingCard(cards[nextIdx].id);
}

export function renderSpeakingSection(): void {
  const container = document.getElementById('speaking-list');
  if (!container) return;
  const { appState } = appStore.getState();
  const speechRate = appState.speechRate || 1.0;
  const cards = getAllSpeaking(appState);

  if (cards.length === 0) {
    container.innerHTML = EmptyState({
      icon: 'mic',
      title: 'Chưa có chủ đề luyện nói nào trong tài khoản này',
      description: 'Bạn có thể nạp bộ 10 chủ đề giao tiếp thực chiến có sẵn vào tài khoản của mình.',
      actions: [
        { label: 'Nạp bộ dữ liệu mẫu (132 từ + 10 bài nói)', icon: 'download', variant: 'primary', size: 'md', onClickAttr: 'handleImportPersonalPack()' }
      ]
    });
    return;
  }

  const activeIdx = Math.max(
    0,
    cards.findIndex((c) => c.id === activeSpeakingId)
  );
  const card = cards[activeIdx];
  activeSpeakingId = card.id;

  const t = speakingTimers[card.id] || { duration: 60, seconds: 60, running: false, interval: null };
  const practicedTotal = cards.filter((c) => isTopicPracticed(c)).length;

  const sidebarItemsHtml = cards
    .map((c, idx) => {
      const isSelected = c.id === card.id;
      const done = isTopicPracticed(c);
      const { checked, total } = getKeywordProgress(c);
      const numStr = String(idx + 1).padStart(2, '0');
      const cls = isSelected
        ? 'bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)] text-[var(--text-primary)]'
        : 'bg-transparent border-transparent hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]';
      return `
        <button type="button" onclick="selectSpeakingCard('${escapeAttr(c.id)}')" aria-current="${isSelected ? 'true' : 'false'}" class="w-full text-left p-2.5 rounded-xl border transition flex items-start gap-2.5 ${cls}">
          <span class="w-6 h-6 rounded-lg text-[11px] font-bold num flex items-center justify-center shrink-0 mt-0.5 ${done ? 'bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)]' : isSelected ? 'bg-[var(--accent-brand)] text-white' : 'bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]'}">
            ${done ? iconSvg('check', 'w-3.5 h-3.5') : numStr}
          </span>
          <div class="min-w-0 flex-1">
            <div class="text-xs font-semibold leading-snug line-clamp-2 ${isSelected ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}">${escapeHtml(c.en)}</div>
            <div class="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span class="truncate">${escapeHtml(c.tag)}</span>
              <span class="num shrink-0">${checked}/${total}</span>
            </div>
          </div>
        </button>
      `;
    })
    .join('');

  const mobileSelectOptions = cards
    .map((c, idx) => {
      const numStr = String(idx + 1).padStart(2, '0');
      const doneMark = isTopicPracticed(c) ? ' [Đã luyện]' : '';
      return `<option value="${escapeAttr(c.id)}" ${c.id === card.id ? 'selected' : ''}>#${numStr} — ${escapeHtml(c.en)}${doneMark}</option>`;
    })
    .join('');

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-4 items-start">
      <!-- Desktop Master Sidebar -->
      <aside class="hidden lg:flex flex-col ui-card p-3 space-y-2" aria-label="Danh sách chủ đề luyện nói">
        <div class="px-2 py-1 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
          <span class="text-xs font-bold text-[var(--text-primary)]">Danh sách chủ đề</span>
          <span class="eb-badge eb-badge-sm eb-badge-neutral num">${practicedTotal}/${cards.length} đã luyện</span>
        </div>
        <div class="space-y-1 max-h-[560px] overflow-y-auto pr-0.5">
          ${sidebarItemsHtml}
        </div>
      </aside>

      <!-- Mobile Compact Topic Switcher -->
      <div class="lg:hidden ui-card p-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <label for="mobile-speaking-select" class="text-xs font-bold text-[var(--text-primary)] num">Chủ đề #${String(activeIdx + 1).padStart(2, '0')} / ${cards.length}</label>
          <div class="flex items-center gap-1">
            <button type="button" onclick="stepSpeakingCard(-1)" class="ui-btn ui-btn-secondary ui-btn-icon ui-btn-sm" aria-label="Chủ đề trước">${iconSvg('chevronLeft', 'w-4 h-4')}</button>
            <button type="button" onclick="stepSpeakingCard(1)" class="ui-btn ui-btn-secondary ui-btn-icon ui-btn-sm" aria-label="Chủ đề tiếp theo">${iconSvg('chevronRight', 'w-4 h-4')}</button>
          </div>
        </div>
        <select id="mobile-speaking-select" aria-label="Chọn chủ đề luyện nói" onchange="selectSpeakingCard(this.value)" class="ui-select text-xs font-semibold">
          ${mobileSelectOptions}
        </select>
      </div>

      <!-- Focused Studio Detail Card -->
      <article class="ui-card p-4 sm:p-6 space-y-5">
        <div class="flex flex-col xl:flex-row xl:items-start justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div class="min-w-0 space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="eb-badge eb-badge-brand">${escapeHtml(card.tag)}</span>
              <span class="eb-badge eb-badge-sm eb-badge-neutral num">CHỦ ĐỀ #${String(activeIdx + 1).padStart(2, '0')}</span>
              ${isTopicPracticed(card) ? `<span class="eb-badge eb-badge-sm eb-badge-success">${iconSvg('checkCircle2', 'w-3 h-3')}<span>Đã luyện</span></span>` : ''}
            </div>
            <h3 class="type-h1 text-[var(--text-primary)] eb-break-safe">${escapeHtml(card.en)}</h3>
            <p class="text-xs sm:text-sm text-[var(--text-muted)]">${escapeHtml(card.vi)}</p>
          </div>

          <!-- Decoupled Timer Studio Cluster (Large MM:SS clock + Preset + Controls) -->
          <div class="ui-card-inset p-3.5 flex flex-col gap-2.5 shrink-0 xl:min-w-[260px]">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <span class="text-[var(--accent-brand)]">${iconSvg('clock', 'w-4 h-4')}</span>
                <span id="timer-display-${card.id}" class="font-mono text-2xl font-extrabold tracking-tight num ${t.seconds <= 10 ? 'text-rose-500' : 'text-[var(--text-primary)]'}">${formatMMSS(t.seconds)}</span>
              </div>
              <div class="nested-frame-sm inline-flex items-center gap-0.5 bg-[var(--bg-surface)]" role="group" aria-label="Chọn thời lượng luyện nói">
                <button type="button" id="dur-60-${card.id}" onclick="setSpeakingDuration('${escapeAttr(card.id)}', 60)" aria-pressed="${String(t.duration === 60)}" class="nested-inner px-2.5 h-7 text-xs font-semibold num transition ${t.duration === 60 ? 'bg-[var(--accent-brand)] text-white shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}">60s</button>
                <button type="button" id="dur-90-${card.id}" onclick="setSpeakingDuration('${escapeAttr(card.id)}', 90)" aria-pressed="${String(t.duration === 90)}" class="nested-inner px-2.5 h-7 text-xs font-semibold num transition ${t.duration === 90 ? 'bg-[var(--accent-brand)] text-white shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}">90s</button>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="toggleSpeakingTimer('${escapeAttr(card.id)}')" id="timer-btn-${card.id}" class="ui-btn ui-btn-primary ui-btn-md flex-1">
                ${iconSvg(t.running ? 'pause' : 'play', 'w-4 h-4')}
                <span>${t.running ? 'Tạm dừng' : 'Bắt đầu'}</span>
              </button>
              <button type="button" onclick="resetSpeakingTimer('${escapeAttr(card.id)}')" class="ui-btn ui-btn-secondary ui-btn-icon ui-btn-md" aria-label="Đặt lại đồng hồ chủ đề #${activeIdx + 1}" title="Đặt lại">
                ${iconSvg('rotateCcw', 'w-4 h-4')}
              </button>
            </div>
          </div>
        </div>

        <div class="ui-card-inset p-4">
          <div class="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5 mb-2">
            <span class="text-[var(--accent-brand)]">${iconSvg('notebookPen', 'w-4 h-4')}</span>
            <span>Ý chính gợi nhớ (tự triển khai bằng lời của bạn)</span>
          </div>
          <ul class="space-y-1.5 text-sm text-[var(--text-primary)] leading-relaxed">
            ${card.bullets.map((b) => `<li class="eb-break-safe">• ${escapeHtml(b)}</li>`).join('')}
          </ul>
        </div>

        <div>
          <div class="text-xs font-semibold text-[var(--text-secondary)] mb-2.5">Từ khóa mục tiêu (tick khi bạn nói được):</div>
          <div class="flex flex-wrap gap-2">
            ${card.keywords
              .map((kw, kIdx) => {
                const key = `${card.id}_${kIdx}`;
                const checked = Boolean(speakingChecked[key]);
                return `
                <button type="button" id="sp-kw-${key}" onclick="toggleSpeakingKeyword('${escapeAttr(key)}')" aria-pressed="${checked}" class="eb-chip eb-btn-touch px-3 py-1.5 text-xs font-semibold border transition ${checked ? 'bg-[var(--semantic-success-soft)] border-[var(--semantic-success-border)] text-[var(--semantic-success-text)]' : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent-brand)]'}">
                  <span class="kw-icon shrink-0" aria-hidden="true">${iconSvg(checked ? 'checkCircle2' : 'circle', 'w-3.5 h-3.5')}</span>
                  <span>${escapeHtml(kw)}</span>
                </button>
              `;
              })
              .join('')}
          </div>
        </div>

        <details class="group rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] overflow-hidden">
          <summary class="flex items-center justify-between px-4 py-3 text-xs sm:text-sm font-semibold text-[var(--accent-brand-text)] cursor-pointer select-none">
            <span class="inline-flex items-center gap-2">${iconSvg('bookOpen', 'w-4 h-4')}<span>Xem bài mẫu tham khảo</span></span>
            <span class="text-[var(--text-muted)] group-open:rotate-180 transition-transform" aria-hidden="true">${iconSvg('chevronDown', 'w-4 h-4')}</span>
          </summary>
          <div class="px-4 pb-4 pt-3 border-t border-[var(--border-hairline)] space-y-3">
            <p class="text-sm text-[var(--text-primary)] leading-relaxed measure eb-break-safe">"${escapeHtml(card.sample)}"</p>
            <button type="button" onclick="speakText('${escapeAttr(card.sample)}')" class="ui-btn ui-btn-primary ui-btn-sm num">
              ${iconSvg('volume2', 'w-3.5 h-3.5')}
              <span>Nghe bài mẫu (${speechRate}x)</span>
            </button>
          </div>
        </details>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
          <button type="button" onclick="stepSpeakingCard(-1)" class="ui-btn ui-btn-secondary ui-btn-sm">
            ${iconSvg('arrowLeft', 'w-3.5 h-3.5')}
            <span>Chủ đề trước</span>
          </button>
          <button type="button" onclick="stepSpeakingCard(1)" class="ui-btn ui-btn-secondary ui-btn-sm">
            <span>Chủ đề kế tiếp</span>
            ${iconSvg('arrowRight', 'w-3.5 h-3.5')}
          </button>
        </div>
      </article>
    </div>
  `;
}

export function toggleSpeakingKeyword(key: string): void {
  const next = !speakingChecked[key];
  speakingChecked[key] = next;
  renderSpeakingSection();
}

function updateTimerDisplay(id: string, seconds: number, duration: number, running: boolean): void {
  const disp = document.getElementById(`timer-display-${id}`);
  const btn = document.getElementById(`timer-btn-${id}`);
  const b60 = document.getElementById(`dur-60-${id}`);
  const b90 = document.getElementById(`dur-90-${id}`);
  if (disp) {
    disp.textContent = formatMMSS(seconds);
    disp.className = `font-mono text-2xl font-extrabold tracking-tight num ${seconds <= 10 ? 'text-rose-500' : 'text-[var(--text-primary)]'}`;
  }
  if (btn) {
    btn.innerHTML = `${iconSvg(running ? 'pause' : 'play', 'w-4 h-4')}<span>${running ? 'Tạm dừng' : 'Bắt đầu'}</span>`;
  }
  if (b60) {
    b60.setAttribute('aria-pressed', String(duration === 60));
    b60.className = `nested-inner px-2.5 h-7 text-xs font-semibold num transition ${duration === 60 ? 'bg-[var(--accent-brand)] text-white shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`;
  }
  if (b90) {
    b90.setAttribute('aria-pressed', String(duration === 90));
    b90.className = `nested-inner px-2.5 h-7 text-xs font-semibold num transition ${duration === 90 ? 'bg-[var(--accent-brand)] text-white shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`;
  }
}

export function setSpeakingDuration(id: string, sec: number): void {
  if (speakingTimers[id]?.interval !== null && speakingTimers[id]?.interval !== undefined) {
    clearInterval(speakingTimers[id].interval);
  }
  speakingTimers[id] = { duration: sec, seconds: sec, running: false, interval: null };
  updateTimerDisplay(id, sec, sec, false);
}

export function toggleSpeakingTimer(id: string): void {
  if (!speakingTimers[id]) {
    speakingTimers[id] = { duration: 60, seconds: 60, running: false, interval: null };
  }
  const t = speakingTimers[id];
  if (t.running) {
    if (t.interval !== null) clearInterval(t.interval);
    t.interval = null;
    t.running = false;
    updateTimerDisplay(id, t.seconds, t.duration, false);
    return;
  }

  if (t.seconds <= 0) t.seconds = t.duration;
  t.running = true;
  updateTimerDisplay(id, t.seconds, t.duration, true);

  t.interval = window.setInterval(() => {
    t.seconds--;
    if (t.seconds <= 0) {
      t.seconds = 0;
      if (t.interval !== null) clearInterval(t.interval);
      t.interval = null;
      t.running = false;
      completedSpeakingIds.add(id);
      updateTimerDisplay(id, 0, t.duration, false);
      playChime('step');
      showToast(`Hết ${t.duration} giây luyện nói! Làm tốt lắm.`, 'clock', { variant: 'success' });
      renderSpeakingSection();
    } else {
      updateTimerDisplay(id, t.seconds, t.duration, true);
    }
  }, 1000);
}

export function resetSpeakingTimer(id: string): void {
  const dur = speakingTimers[id]?.duration || 60;
  if (speakingTimers[id]?.interval !== null && speakingTimers[id]?.interval !== undefined) {
    clearInterval(speakingTimers[id].interval);
  }
  speakingTimers[id] = { duration: dur, seconds: dur, running: false, interval: null };
  updateTimerDisplay(id, dur, dur, false);
}
