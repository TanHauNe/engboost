import { Badge, Button, EmptyState, renderVocabGridSkeleton } from '../../components/ui';
import { getAllCategories, getAllVocab } from '../../core/state-ops';
import type { VocabItem, WordStatus } from '../../schemas/app.schema';
import { speakText as speakRaw } from '../../services/speech.service';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml, shuffleArray } from '../../utils/helpers';
import { isAnyModalOpen, showToast } from '../ui-kit';

let vocabCategory = 'Tất cả';
let vocabMode: 'list' | 'flashcard' = 'list';
let filteredVocab: VocabItem[] = [];
let fcIndex = 0;
let fcFlipped = false;

export function resetVocabRuntime(): void {
  vocabCategory = 'Tất cả';
  vocabMode = 'list';
  filteredVocab = [];
  fcIndex = 0;
  fcFlipped = false;
  const searchEl = document.getElementById('vocab-search') as HTMLInputElement | null;
  const statusEl = document.getElementById('vocab-status-filter') as HTMLSelectElement | null;
  if (searchEl) searchEl.value = '';
  if (statusEl) statusEl.value = 'all';
}

export function setVocabCategory(cat: string): void {
  vocabCategory = cat || 'Tất cả';
  fcIndex = 0;
  fcFlipped = false;
  renderVocabSection();
}

export function setVocabMode(mode: 'list' | 'flashcard'): void {
  vocabMode = mode === 'flashcard' ? 'flashcard' : 'list';
  renderVocabSection();
}

export function resetVocabFilters(): void {
  vocabCategory = 'Tất cả';
  const searchEl = document.getElementById('vocab-search') as HTMLInputElement | null;
  const statusEl = document.getElementById('vocab-status-filter') as HTMLSelectElement | null;
  if (searchEl) searchEl.value = '';
  if (statusEl) statusEl.value = 'all';
  fcIndex = 0;
  fcFlipped = false;
  renderVocabSection();
}

export function onVocabFilterChange(): void {
  fcIndex = 0;
  fcFlipped = false;
  renderVocabSection();
}

export function prepareQuickStudyUnmastered(): void {
  vocabCategory = 'Tất cả';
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
          : 'eb-chip px-3 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition';
        return `<button type="button" onclick="setVocabCategory('${escapeAttr(cat)}')" aria-pressed="${active}" class="${cls}">${escapeHtml(cat)}</button>`;
      })
      .join('');
  }

  const listBtn = document.getElementById('mode-list-btn');
  const fcBtn = document.getElementById('mode-flashcard-btn');
  const actMode = 'nested-inner px-3 h-7 text-xs font-semibold bg-[var(--bg-surface)] text-[var(--accent-brand)] shadow-xs transition';
  const idlMode = 'nested-inner px-3 h-7 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition';
  if (listBtn) {
    listBtn.className = vocabMode === 'list' ? actMode : idlMode;
    listBtn.setAttribute('aria-pressed', String(vocabMode === 'list'));
  }
  if (fcBtn) {
    fcBtn.className = vocabMode === 'flashcard' ? actMode : idlMode;
    fcBtn.setAttribute('aria-pressed', String(vocabMode === 'flashcard'));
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
      if (!item.id.startsWith('custom_') && !item.id.startsWith('bulk_') && !item.id.startsWith('gem_')) return false;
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
  if (!emptyEl || !fcView || !listView) return;

  if (appStore.getState().initialDataLoading) {
    emptyEl.classList.add('hidden');
    fcView.classList.add('hidden');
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
    return;
  }

  emptyEl.classList.add('hidden');
  if (vocabMode === 'flashcard') {
    fcView.classList.remove('hidden');
    listView.classList.add('hidden');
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
    if (card.note) {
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

function renderVocabList(): void {
  const { appState, outboxItems } = appStore.getState();
  const listView = document.getElementById('vocab-list-view');
  if (!listView) return;

  const outboxByEntityId = new Map(
    outboxItems
      .filter((it) => it.entity === 'vocab' || it.entity === 'status')
      .map((it) => [it.entityId, it])
  );

  listView.innerHTML = filteredVocab
    .map((item) => {
      const st = appState.statusMap[item.id];
      const pendingOp = outboxByEntityId.get(item.id);
      const isCustom =
        item.id.startsWith('custom_') ||
        item.id.startsWith('bulk_') ||
        item.id.startsWith('gem_') ||
        item.id.startsWith('temp_vocab_');
      const borderCls =
        pendingOp?.status === 'failed'
          ? 'border-rose-400/70'
          : st === 'mastered'
            ? 'border-emerald-400/50 bg-emerald-500/[0.04]'
            : st === 'review'
              ? 'border-amber-400/50 bg-amber-500/[0.04]'
              : '';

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
            <div class="mt-2 p-2.5 rounded-xl bg-[var(--semantic-danger-soft)] border border-[var(--semantic-danger-border)] text-[11px] space-y-1.5">
              <div class="text-[var(--semantic-danger-text)] font-medium eb-break-safe">${escapeHtml(pendingOp.lastError || 'Không thể đồng bộ mục này.')}</div>
              <div class="flex gap-1.5">
                ${Button({ label: 'Thử lại', variant: 'secondary', size: 'sm', onClickAttr: `handleRetryOutboxItem('${escapeAttr(pendingOp.id)}')` })}
                ${Button({ label: 'Bỏ thay đổi', variant: 'danger', size: 'sm', onClickAttr: `handleDiscardOutboxItem('${escapeAttr(pendingOp.id)}')` })}
              </div>
            </div>
          `
          : '';

      return `
        <article data-vocab-id="${escapeAttr(item.id)}" class="ui-card ${borderCls} p-4 flex flex-col justify-between hover:shadow-md transition min-w-0">
          <div>
            <div class="flex items-start justify-between gap-2 mb-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 mb-2">
                  <span class="eb-badge eb-badge-sm eb-badge-neutral">${escapeHtml(item.category)}</span>
                  ${isCustom ? '<span class="eb-badge eb-badge-sm eb-badge-brand">✨ Mới thêm</span>' : ''}
                  ${outboxBadgeHtml}
                </div>
                <h3 class="text-base font-extrabold leading-snug eb-break-safe">${escapeHtml(item.term)}</h3>
                <div class="text-xs text-[var(--text-muted)] mt-0.5">
                  ${item.type ? `<span class="italic text-[var(--accent-brand-text)] font-semibold">(${escapeHtml(item.type)})</span>` : ''}
                  ${item.ipa ? `<span class="font-mono ml-1">${escapeHtml(item.ipa)}</span>` : ''}
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="speakText('${escapeAttr(item.term)}')" class="ui-btn ui-btn-secondary ui-btn-icon text-[var(--accent-brand-text)] bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)]" aria-label="Nghe phát âm ${escapeAttr(item.term)}" title="Nghe phát âm">🔊</button>
                <button type="button" onclick="deleteCustomVocab('${escapeAttr(item.id)}')" class="ui-btn ui-btn-ghost ui-btn-icon text-[var(--text-muted)] hover:text-rose-500" aria-label="Xóa từ ${escapeAttr(item.term)}" title="Xóa từ này">🗑️</button>
              </div>
            </div>

            <p class="text-sm font-semibold mb-2 eb-break-safe">${escapeHtml(item.meaning)}</p>

            ${
              item.example
                ? `
              <div class="text-xs text-[var(--text-secondary)] italic bg-[var(--bg-surface-subtle)] rounded-xl p-2.5 flex items-start justify-between gap-2 mb-2">
                <span class="eb-break-safe">"${escapeHtml(item.example)}"</span>
                <button type="button" onclick="speakText('${escapeAttr(item.example)}')" class="shrink-0 w-7 h-7 rounded-lg text-[var(--accent-brand-text)] hover:bg-[var(--bg-surface-hover)] not-italic flex items-center justify-center" aria-label="Nghe câu ví dụ" title="Nghe ví dụ">🔊</button>
              </div>
            `
                : ''
            }

            ${item.note ? `<p class="text-[11px] text-[var(--accent-brand-text)] bg-[var(--accent-brand-soft)] rounded-lg px-2.5 py-1.5 eb-break-safe">💡 ${escapeHtml(item.note)}</p>` : ''}
            ${outboxActionsHtml}
          </div>

          <div class="mt-3 pt-3 border-t border-[var(--border-hairline)] flex items-center gap-2">
            <button type="button" onclick="setWordStatus('${escapeAttr(item.id)}', 'review')" aria-pressed="${st === 'review'}" class="ui-btn ui-btn-sm flex-1 ${st === 'review' ? 'bg-amber-500 text-white' : 'ui-btn-secondary'}">📌 Cần ôn</button>
            <button type="button" onclick="setWordStatus('${escapeAttr(item.id)}', 'mastered')" aria-pressed="${st === 'mastered'}" class="ui-btn ui-btn-sm flex-1 ${st === 'mastered' ? 'ui-btn-accent' : 'ui-btn-secondary'}">✓ Đã thuộc</button>
          </div>
        </article>
      `;
    })
    .join('');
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
