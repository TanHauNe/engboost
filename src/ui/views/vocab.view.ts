import { Badge, Button, EmptyState, renderVocabGridSkeleton } from '../../components/ui';
import { VOCAB_PAGE_SIZE, getAllCategories, getAllVocab, isSourceOnlyNote } from '../../core/state-ops';
import type { VocabItem, WordStatus } from '../../schemas/app.schema';
import { speakText as speakRaw } from '../../services/speech.service';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml, shuffleArray } from '../../utils/helpers';
import { iconSvg } from '../../utils/icons';
import { isAnyModalOpen, showToast } from '../ui-kit';

export type VocabDensity = 'full' | 'compact';

const VOCAB_DENSITY_STORAGE_KEY = 'engboost_vocab_density';

let vocabCategory = 'Tất cả';
let vocabMode: 'list' | 'flashcard' = 'list';
let vocabDensity: VocabDensity = readStoredDensity();
let visibleLimit = VOCAB_PAGE_SIZE;
let filteredVocab: VocabItem[] = [];
let fcIndex = 0;
let fcFlipped = false;
const expandedVocabIds = new Set<string>();

function readStoredDensity(): VocabDensity {
  if (typeof localStorage === 'undefined') return 'full';
  try {
    return localStorage.getItem(VOCAB_DENSITY_STORAGE_KEY) === 'compact' ? 'compact' : 'full';
  } catch (err) {
    console.warn('Could not read vocab density preference:', err);
    return 'full';
  }
}

export function resetVocabRuntime(): void {
  vocabCategory = 'Tất cả';
  vocabMode = 'list';
  visibleLimit = VOCAB_PAGE_SIZE;
  filteredVocab = [];
  fcIndex = 0;
  fcFlipped = false;
  expandedVocabIds.clear();
  const searchEl = document.getElementById('vocab-search') as HTMLInputElement | null;
  const statusEl = document.getElementById('vocab-status-filter') as HTMLSelectElement | null;
  if (searchEl) searchEl.value = '';
  if (statusEl) statusEl.value = 'all';
}

export function setVocabCategory(cat: string): void {
  vocabCategory = cat || 'Tất cả';
  visibleLimit = VOCAB_PAGE_SIZE;
  fcIndex = 0;
  fcFlipped = false;
  renderVocabSection();
}

export function setVocabMode(mode: 'list' | 'flashcard'): void {
  vocabMode = mode === 'flashcard' ? 'flashcard' : 'list';
  renderVocabSection();
}

export function setVocabDensity(density: VocabDensity): void {
  vocabDensity = density === 'compact' ? 'compact' : 'full';
  expandedVocabIds.clear();
  try {
    localStorage.setItem(VOCAB_DENSITY_STORAGE_KEY, vocabDensity);
  } catch (err) {
    console.warn('Could not persist vocab density preference:', err);
  }
  renderVocabSection();
}

export function toggleVocabCardExpand(id: string): void {
  if (vocabDensity !== 'compact') return;
  if (window.getSelection()?.toString().trim()) return;
  if (expandedVocabIds.has(id)) {
    expandedVocabIds.delete(id);
  } else {
    expandedVocabIds.add(id);
  }
  renderVocabList();
}

export function loadMoreVocab(): void {
  visibleLimit += VOCAB_PAGE_SIZE;
  renderVocabList();
}

export function showAllVocab(): void {
  visibleLimit = Math.max(filteredVocab.length, VOCAB_PAGE_SIZE);
  renderVocabList();
}

export function resetVocabFilters(): void {
  vocabCategory = 'Tất cả';
  visibleLimit = VOCAB_PAGE_SIZE;
  const searchEl = document.getElementById('vocab-search') as HTMLInputElement | null;
  const statusEl = document.getElementById('vocab-status-filter') as HTMLSelectElement | null;
  if (searchEl) searchEl.value = '';
  if (statusEl) statusEl.value = 'all';
  fcIndex = 0;
  fcFlipped = false;
  renderVocabSection();
}

export function onVocabFilterChange(): void {
  visibleLimit = VOCAB_PAGE_SIZE;
  fcIndex = 0;
  fcFlipped = false;
  renderVocabSection();
}

export function prepareQuickStudyUnmastered(): void {
  vocabCategory = 'Tất cả';
  visibleLimit = VOCAB_PAGE_SIZE;
  const searchEl = document.getElementById('vocab-search') as HTMLInputElement | null;
  const statusEl = document.getElementById('vocab-status-filter') as HTMLSelectElement | null;
  if (searchEl) searchEl.value = '';
  if (statusEl) statusEl.value = 'unmastered';
  vocabMode = 'flashcard';
  fcIndex = 0;
  fcFlipped = false;
}

export function setWordStatus(id: string, status: WordStatus): void {
  const run = (): void => {
    void appStore.getState().performOptimisticMutation({
      actionKey: `status:${id}`,
      operation: 'update',
      entity: 'status',
      entityId: id,
      payload: { status },
      applyOptimistic: (draft) => {
        if (draft.statusMap[id] === status) {
          delete draft.statusMap[id];
        } else {
          draft.statusMap[id] = status;
        }
      },
      onRetry: run
    });
  };
  run();
  renderVocabSection();
}

export function deleteCustomVocab(id: string): void {
  const word = appStore.getState().appState.customVocab.find((v) => v.id === id);
  const run = (): void => {
    void appStore.getState().performOptimisticMutation({
      actionKey: `delete-vocab:${id}`,
      operation: 'delete',
      entity: 'vocab',
      entityId: id,
      payload: { term: word?.term || id },
      applyOptimistic: (draft) => {
        draft.customVocab = draft.customVocab.filter((v) => v.id !== id);
        delete draft.statusMap[id];
      },
      successToast: { message: 'Đã xóa từ vựng khỏi kho!', icon: '🗑️' },
      onRetry: run
    });
  };
  run();
  renderVocabSection();
}

export function renderVocabSection(): void {
  const { appState } = appStore.getState();

  const catWrap = document.getElementById('vocab-categories');
  if (catWrap) {
    const allCats = ['Tất cả', ...getAllCategories(appState)];
    catWrap.innerHTML = allCats
      .map((cat) => {
        const active = cat === vocabCategory;
        const cls = active
          ? 'eb-chip px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white shadow-xs transition'
          : 'eb-chip px-3 py-1.5 text-xs font-semibold bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition';
        return `<button type="button" onclick="setVocabCategory('${escapeAttr(cat)}')" aria-pressed="${active}" class="${cls}">${escapeHtml(cat)}</button>`;
      })
      .join('');
  }

  const listBtn = document.getElementById('mode-list-btn');
  const fcBtn = document.getElementById('mode-flashcard-btn');
  const actSeg =
    'nested-inner px-3 h-7 text-xs font-semibold bg-[var(--bg-surface)] text-[var(--accent-brand)] shadow-xs transition inline-flex items-center gap-1';
  const idlSeg =
    'nested-inner px-3 h-7 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition inline-flex items-center gap-1';

  if (listBtn) {
    listBtn.className = vocabMode === 'list' ? actSeg : idlSeg;
    listBtn.setAttribute('aria-pressed', String(vocabMode === 'list'));
  }
  if (fcBtn) {
    fcBtn.className = vocabMode === 'flashcard' ? actSeg : idlSeg;
    fcBtn.setAttribute('aria-pressed', String(vocabMode === 'flashcard'));
  }

  const densityGroup = document.getElementById('vocab-density-group');
  const densityFullBtn = document.getElementById('density-full-btn');
  const densityCompactBtn = document.getElementById('density-compact-btn');
  if (densityGroup) {
    densityGroup.classList.toggle('hidden', vocabMode !== 'list');
  }
  if (densityFullBtn) {
    densityFullBtn.className = vocabDensity === 'full' ? actSeg.replace('px-3', 'px-2.5') : idlSeg.replace('px-3', 'px-2.5');
    densityFullBtn.setAttribute('aria-pressed', String(vocabDensity === 'full'));
  }
  if (densityCompactBtn) {
    densityCompactBtn.className = vocabDensity === 'compact' ? actSeg.replace('px-3', 'px-2.5') : idlSeg.replace('px-3', 'px-2.5');
    densityCompactBtn.setAttribute('aria-pressed', String(vocabDensity === 'compact'));
  }

  const searchEl = document.getElementById('vocab-search') as HTMLInputElement | null;
  const statusEl = document.getElementById('vocab-status-filter') as HTMLSelectElement | null;
  const query = (searchEl?.value || '').trim().toLowerCase();
  const statusFilter = statusEl?.value || 'all';
  const all = getAllVocab(appState);

  filteredVocab = all.filter((item) => {
    if (vocabCategory !== 'Tất cả' && item.category !== vocabCategory) return false;
    const st = appState.statusMap[item.id] || 'new';
    if (statusFilter === 'custom') {
      if (
        !item.id.startsWith('custom_') &&
        !item.id.startsWith('bulk_') &&
        !item.id.startsWith('gem_') &&
        !item.id.startsWith('temp_vocab_')
      ) {
        return false;
      }
    } else if (statusFilter === 'unmastered') {
      if (st === 'mastered') return false;
    } else if (statusFilter !== 'all' && st !== statusFilter) {
      return false;
    }
    if (query) {
      const hay = `${item.term} ${item.meaning} ${item.example || ''} ${item.note || ''}`.toLowerCase();
      return hay.includes(query);
    }
    return true;
  });

  const emptyEl = document.getElementById('vocab-empty');
  const fcView = document.getElementById('vocab-flashcard-view');
  const listView = document.getElementById('vocab-list-view');
  const paginationEl = document.getElementById('vocab-pagination');
  if (!emptyEl || !fcView || !listView) return;

  if (appStore.getState().initialDataLoading) {
    emptyEl.classList.add('hidden');
    fcView.classList.add('hidden');
    paginationEl?.classList.add('hidden');
    listView.classList.remove('hidden');
    listView.innerHTML = renderVocabGridSkeleton(6);
    return;
  }

  if (filteredVocab.length === 0) {
    emptyEl.innerHTML = EmptyState({
      icon: 'search',
      title: 'Không tìm thấy từ vựng phù hợp',
      description: 'Thử đổi từ khóa, bộ lọc trạng thái, thêm từ mới hoặc nạp bộ 132 từ mẫu.',
      actions: [
        { label: 'Xem tất cả từ vựng', icon: 'rotateCcw', variant: 'primary', size: 'md', onClickAttr: 'resetVocabFilters()' },
        { label: 'Thêm từ mới', icon: 'plus', variant: 'secondary', size: 'md', onClickAttr: "openImportModal('single')" },
        { label: 'Nạp bộ 132 từ mẫu', icon: 'download', variant: 'secondary', size: 'md', onClickAttr: 'handleImportPersonalPack()' }
      ]
    });
    listView.innerHTML = '';
    emptyEl.classList.remove('hidden');
    fcView.classList.add('hidden');
    listView.classList.add('hidden');
    if (paginationEl) {
      paginationEl.innerHTML = '';
      paginationEl.classList.add('hidden');
    }
    return;
  }

  emptyEl.classList.add('hidden');
  if (vocabMode === 'flashcard') {
    fcView.classList.remove('hidden');
    listView.classList.add('hidden');
    if (paginationEl) {
      paginationEl.innerHTML = '';
      paginationEl.classList.add('hidden');
    }
    if (fcIndex >= filteredVocab.length) fcIndex = 0;
    renderFlashcard();
  } else {
    fcView.classList.add('hidden');
    listView.classList.remove('hidden');
    renderVocabList();
  }
}

export function renderFlashcard(): void {
  const card = filteredVocab[fcIndex];
  if (!card) return;
  const { appState } = appStore.getState();
  const st = appState.statusMap[card.id];
  const setText = (id: string, val: string): void => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('fc-counter', `Thẻ ${fcIndex + 1} / ${filteredVocab.length}`);
  setText('fc-category-badge', card.category);
  setText('fc-term', card.term);
  setText('fc-term-back', card.term);
  setText('fc-type', card.type ? `(${card.type})` : '');
  setText('fc-ipa', card.ipa || '');
  setText('fc-meaning', card.meaning);
  setText('fc-example', card.example ? `"${card.example}"` : 'Chưa có ví dụ.');

  const noteWrap = document.getElementById('fc-note-wrap');
  if (noteWrap) {
    if (card.note && !isSourceOnlyNote(card.note)) {
      noteWrap.classList.remove('hidden');
      setText('fc-note', card.note);
    } else {
      noteWrap.classList.add('hidden');
    }
  }

  const stBadge = document.getElementById('fc-status-badge');
  if (stBadge) {
    if (st === 'mastered') {
      stBadge.textContent = '✓ Đã thuộc';
      stBadge.className = 'eb-badge eb-badge-success';
    } else if (st === 'review') {
      stBadge.textContent = '📌 Cần ôn';
      stBadge.className = 'eb-badge eb-badge-warning';
    } else {
      stBadge.className = 'hidden';
    }
  }

  const inner = document.getElementById('fc-inner');
  if (inner) inner.classList.toggle('rotate-y-180', fcFlipped);
}

export function flipFlashcard(): void {
  if (window.getSelection()?.toString().trim()) return;
  fcFlipped = !fcFlipped;
  const inner = document.getElementById('fc-inner');
  if (inner) inner.classList.toggle('rotate-y-180', fcFlipped);
}

export function nextFlashcard(): void {
  if (!filteredVocab.length) return;
  fcFlipped = false;
  fcIndex = (fcIndex + 1) % filteredVocab.length;
  renderFlashcard();
}

export function prevFlashcard(): void {
  if (!filteredVocab.length) return;
  fcFlipped = false;
  fcIndex = (fcIndex - 1 + filteredVocab.length) % filteredVocab.length;
  renderFlashcard();
}

export function shuffleFlashcards(notify = true): void {
  filteredVocab = shuffleArray(filteredVocab);
  fcIndex = 0;
  fcFlipped = false;
  renderFlashcard();
  if (notify) showToast('Đã trộn ngẫu nhiên bộ thẻ!', '🔀');
}

export function speakCurrentCard(kind: 'term' | 'example'): void {
  const card = filteredVocab[fcIndex];
  if (!card) return;
  const text = kind === 'example' && card.example ? card.example : card.term;
  speakRaw(text, appStore.getState().appState.speechRate, (reason) => {
    showToast(reason, '⚠️', { durationMs: 4200 });
  });
}

export function setCardStatusCurrent(status: WordStatus): void {
  const card = filteredVocab[fcIndex];
  if (!card) return;
  appStore.getState().updateAppState(
    (draft) => {
      draft.statusMap[card.id] = status;
    },
    { triggerSync: true }
  );
  showToast(
    status === 'mastered' ? 'Đã đánh dấu thuộc!' : 'Đã thêm vào Cần ôn!',
    status === 'mastered' ? '🎉' : '📌'
  );
  nextFlashcard();
}

function renderVocabPagination(shownCount: number, totalCount: number): void {
  const paginationEl = document.getElementById('vocab-pagination');
  if (!paginationEl) return;

  if (totalCount <= VOCAB_PAGE_SIZE && shownCount >= totalCount) {
    paginationEl.innerHTML = '';
    paginationEl.classList.add('hidden');
    return;
  }

  const remaining = Math.max(0, totalCount - shownCount);
  const nextStep = Math.min(VOCAB_PAGE_SIZE, remaining);

  paginationEl.classList.remove('hidden');
  paginationEl.innerHTML = `
    <div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
      <p class="type-caption num">
        Đang hiển thị <strong class="text-[var(--text-primary)]">${shownCount}</strong> / <strong class="text-[var(--text-primary)]">${totalCount}</strong> từ vựng
      </p>
      ${
        remaining > 0
          ? `
        <div class="flex flex-wrap items-center gap-2">
          ${Button({
            label: `Xem thêm ${nextStep} từ`,
            variant: 'secondary',
            size: 'md',
            icon: 'chevronDown',
            onClickAttr: 'loadMoreVocab()'
          })}
          ${
            remaining > VOCAB_PAGE_SIZE
              ? Button({
                  label: `Hiện tất cả (${totalCount})`,
                  variant: 'ghost',
                  size: 'md',
                  onClickAttr: 'showAllVocab()'
                })
              : ''
          }
        </div>
      `
          : `<span class="type-caption text-[var(--semantic-success-text)] font-medium">Đã hiển thị đầy đủ danh sách</span>`
      }
    </div>
  `;
}

function renderVocabList(): void {
  const { appState, outboxItems } = appStore.getState();
  const listView = document.getElementById('vocab-list-view');
  if (!listView) return;

  const outboxByEntityId = new Map(
    outboxItems
      .filter((it) => it.entity === 'vocab' || it.entity === 'status')
      .map((it) => [it.entityId, it])
  );

  const visibleItems = filteredVocab.slice(0, visibleLimit);
  const isCompactMode = vocabDensity === 'compact';

  listView.innerHTML = visibleItems
    .map((item) => {
      const st = appState.statusMap[item.id];
      const pendingOp = outboxByEntityId.get(item.id);
      const isCustom =
        item.id.startsWith('custom_') ||
        item.id.startsWith('bulk_') ||
        item.id.startsWith('gem_') ||
        item.id.startsWith('temp_vocab_');

      const hasRealNote = Boolean(item.note && !isSourceOnlyNote(item.note));
      const sourceTooltip =
        item.note && isSourceOnlyNote(item.note)
          ? item.note.trim()
          : isCustom
            ? 'Mới thêm'
            : '';
      const hasExpandableDetail = Boolean(item.example || hasRealNote);
      const isExpanded = !isCompactMode || expandedVocabIds.has(item.id);

      // Subtle, low-glare card state borders (never harsh)
      const stateBorderCls =
        pendingOp?.status === 'failed'
          ? 'border-rose-500/45'
          : st === 'review'
            ? 'border-amber-500/35 dark:border-amber-400/25'
            : st === 'mastered'
              ? 'border-emerald-500/30 dark:border-emerald-400/25'
              : 'hover:border-[var(--border-strong)]';

      const outboxBadgeHtml = pendingOp
        ? pendingOp.status === 'failed'
          ? Badge({ text: 'Lỗi đồng bộ', variant: 'danger', size: 'sm' })
          : pendingOp.status === 'conflict'
            ? Badge({ text: 'Xung đột', variant: 'warning', size: 'sm' })
            : Badge({ text: 'Chờ đồng bộ', variant: 'warning', size: 'sm', dot: true })
        : '';

      const outboxActionsHtml =
        pendingOp && (pendingOp.status === 'failed' || pendingOp.status === 'conflict')
          ? `
            <div class="mt-3 pt-2.5 border-t border-[var(--semantic-danger-border)] text-xs space-y-2">
              <div class="text-[var(--semantic-danger-text)] font-medium eb-break-safe">${escapeHtml(pendingOp.lastError || 'Không thể đồng bộ mục này.')}</div>
              <div class="flex gap-1.5">
                ${Button({ label: 'Thử lại', variant: 'secondary', size: 'sm', onClickAttr: `handleRetryOutboxItem('${escapeAttr(pendingOp.id)}')` })}
                ${Button({ label: 'Bỏ thay đổi', variant: 'danger', size: 'sm', onClickAttr: `handleDiscardOutboxItem('${escapeAttr(pendingOp.id)}')` })}
              </div>
            </div>
          `
          : '';

      const exampleHtml =
        isExpanded && item.example
          ? `
            <div class="mt-3.5 border-l-2 border-[var(--border-strong)] pl-3 py-0.5 flex items-start justify-between gap-2">
              <p class="text-[13px] italic leading-relaxed text-[var(--text-muted)] eb-break-safe flex-1">"${escapeHtml(item.example)}"</p>
              <button type="button" onclick="event.stopPropagation(); speakText('${escapeAttr(item.example)}')" class="shrink-0 w-7 h-7 max-sm:w-9 max-sm:h-9 -mt-0.5 rounded-md text-[var(--text-muted)] hover:text-[var(--accent-brand)] hover:bg-[var(--bg-surface-subtle)] flex items-center justify-center transition" aria-label="Nghe câu ví dụ" title="Nghe ví dụ">
                ${iconSvg('volume2', 'w-3.5 h-3.5')}
              </button>
            </div>
          `
          : '';

      const noteHtml =
        isExpanded && hasRealNote
          ? `
            <p class="mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--text-muted)] eb-break-safe">
              <span class="shrink-0 mt-0.5 opacity-75 text-[var(--accent-brand-text)]">${iconSvg('lightbulb', 'w-3.5 h-3.5')}</span>
              <span>${escapeHtml(item.note)}</span>
            </p>
          `
          : '';

      const compactExpandToggleHtml =
        isCompactMode && hasExpandableDetail
          ? `
            <button type="button" onclick="event.stopPropagation(); toggleVocabCardExpand('${escapeAttr(item.id)}')" aria-expanded="${String(isExpanded)}" class="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-brand-text)] transition">
              <span>${isExpanded ? 'Thu gọn ví dụ' : 'Xem ví dụ & mẹo'}</span>
              ${iconSvg(isExpanded ? 'chevronUp' : 'chevronDown', 'w-3.5 h-3.5')}
            </button>
          `
          : '';

      const reviewActive = st === 'review';
      const masteredActive = st === 'mastered';

      const reviewBtnCls = reviewActive
        ? 'nested-inner h-8 max-sm:min-h-[40px] px-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-[var(--semantic-warning-soft)] text-[var(--semantic-warning-text)] shadow-2xs transition cursor-pointer'
        : 'nested-inner h-8 max-sm:min-h-[40px] px-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/60 transition cursor-pointer';

      const masteredBtnCls = masteredActive
        ? 'nested-inner h-8 max-sm:min-h-[40px] px-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)] shadow-2xs transition cursor-pointer'
        : 'nested-inner h-8 max-sm:min-h-[40px] px-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/60 transition cursor-pointer';

      const cardClickAttr =
        isCompactMode && hasExpandableDetail
          ? `onclick="toggleVocabCardExpand('${escapeAttr(item.id)}')"`
          : '';

      return `
        <article data-vocab-id="${escapeAttr(item.id)}" ${cardClickAttr} class="ui-card ${stateBorderCls} ${isCompactMode && hasExpandableDetail ? 'cursor-pointer' : ''} p-4 sm:p-5 flex flex-col h-full transition-colors min-w-0">
          <!-- 1. Locked Single-Row Header (never wraps or shifts heading axis) -->
          <div class="flex items-center justify-between gap-2 h-7 mb-2.5 min-w-0">
            <div class="flex items-center gap-1.5 min-w-0 flex-1">
              <span class="w-1.5 h-1.5 rounded-full shrink-0 ${st === 'mastered' ? 'bg-emerald-500/80' : st === 'review' ? 'bg-amber-500/80' : 'bg-[var(--text-muted)]/45'}" aria-hidden="true"></span>
              <span class="text-xs font-medium text-[var(--text-muted)] truncate" title="${escapeAttr(item.category)}">${escapeHtml(item.category)}</span>
              ${
                isCustom
                  ? `<span class="w-1.5 h-1.5 rounded-full bg-[var(--accent-brand)] ring-2 ring-[var(--accent-brand-soft)] shrink-0" title="${escapeAttr(sourceTooltip || 'Mới thêm')}" aria-label="${escapeAttr(sourceTooltip || 'Mới thêm')}"></span>`
                  : ''
              }
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              ${outboxBadgeHtml}
              <button type="button" onclick="event.stopPropagation(); speakText('${escapeAttr(item.term)}')" class="w-7 h-7 max-sm:w-9 max-sm:h-9 rounded-lg text-[var(--text-muted)] hover:text-[var(--accent-brand)] hover:bg-[var(--bg-surface-subtle)] flex items-center justify-center transition" aria-label="Nghe phát âm ${escapeAttr(item.term)}" title="Nghe phát âm">
                ${iconSvg('volume2', 'w-4 h-4')}
              </button>
              <button type="button" onclick="event.stopPropagation(); deleteCustomVocab('${escapeAttr(item.id)}')" class="w-7 h-7 max-sm:w-9 max-sm:h-9 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--semantic-danger-soft)] flex items-center justify-center transition" aria-label="Xóa từ ${escapeAttr(item.term)}" title="Xóa từ này">
                ${iconSvg('trash2', 'w-3.5 h-3.5')}
              </button>
            </div>
          </div>

          <!-- 2. Clear 3-Level Typography Hierarchy: Term -> Type/IPA -> Meaning -->
          <div class="flex-1 flex flex-col min-w-0">
            <h3 class="text-[19px] font-semibold tracking-tight leading-snug text-[var(--text-primary)] eb-break-safe">${escapeHtml(item.term)}</h3>

            <div class="mt-0.5 min-h-[18px] flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)] leading-snug">
              ${item.type ? `<span class="italic font-medium">${escapeHtml(item.type)}</span>` : ''}
              ${item.ipa ? `<span class="font-mono opacity-85">${escapeHtml(item.ipa)}</span>` : ''}
            </div>

            <p class="mt-2.5 text-sm font-medium leading-relaxed text-[var(--text-primary)]/85 eb-break-safe">${escapeHtml(item.meaning)}</p>

            <!-- 3. Border-left Example & Lightweight Tip (zero nested boxes) -->
            ${exampleHtml}
            ${noteHtml}
            ${compactExpandToggleHtml}
            ${outboxActionsHtml}
          </div>

          <!-- 4. Calm Segmented Action Footer (aligned uniformly at card baseline) -->
          <div class="mt-auto pt-4" onclick="event.stopPropagation()">
            <div class="nested-frame-sm grid grid-cols-2 gap-1 bg-[var(--bg-surface-subtle)]/75 border-transparent" role="group" aria-label="Trạng thái học của từ ${escapeAttr(item.term)}">
              <button type="button" onclick="setWordStatus('${escapeAttr(item.id)}', 'review')" aria-pressed="${String(reviewActive)}" class="${reviewBtnCls}">
                ${iconSvg('bookmark', 'w-3.5 h-3.5 shrink-0')}<span>Cần ôn</span>
              </button>
              <button type="button" onclick="setWordStatus('${escapeAttr(item.id)}', 'mastered')" aria-pressed="${String(masteredActive)}" class="${masteredBtnCls}">
                ${iconSvg('check', 'w-3.5 h-3.5 shrink-0')}<span>Đã thuộc</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  renderVocabPagination(visibleItems.length, filteredVocab.length);
}

export function initVocabKeyboardShortcuts(): void {
  document.addEventListener('keydown', (e) => {
    if (isAnyModalOpen()) return;
    if (appStore.getState().currentTab !== 'vocab' || vocabMode !== 'flashcard') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.code === 'Space') {
      e.preventDefault();
      flipFlashcard();
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      nextFlashcard();
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      prevFlashcard();
    } else if (e.key === '1') {
      setCardStatusCurrent('review');
    } else if (e.key === '2') {
      setCardStatusCurrent('mastered');
    }
  });
}
