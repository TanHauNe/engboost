// @ts-check
/**
 * Tab 2: Vocabulary Bank (Live Search, Filters, List Grid & 3D Flashcards with Keyboard Shortcuts).
 */
(function initVocabView(root) {
  'use strict';

  let vocabCategory = 'Tất cả';
  let vocabMode = 'list'; // 'list' | 'flashcard'
  let filteredVocab = [];
  let fcIndex = 0;
  let fcFlipped = false;

  function setVocabCategory(cat) {
    vocabCategory = cat || 'Tất cả';
    fcIndex = 0;
    fcFlipped = false;
    renderVocabSection();
  }

  function setVocabMode(mode) {
    vocabMode = mode === 'flashcard' ? 'flashcard' : 'list';
    renderVocabSection();
  }

  function resetVocabFilters() {
    vocabCategory = 'Tất cả';
    const searchEl = /** @type {HTMLInputElement | null} */ (document.getElementById('vocab-search'));
    const statusEl = /** @type {HTMLSelectElement | null} */ (document.getElementById('vocab-status-filter'));
    if (searchEl) searchEl.value = '';
    if (statusEl) statusEl.value = 'all';
    fcIndex = 0;
    fcFlipped = false;
    renderVocabSection();
  }

  function onVocabFilterChange() {
    fcIndex = 0;
    fcFlipped = false;
    renderVocabSection();
  }

  function quickStudyUnmastered() {
    vocabCategory = 'Tất cả';
    const searchEl = /** @type {HTMLInputElement | null} */ (document.getElementById('vocab-search'));
    const statusEl = /** @type {HTMLSelectElement | null} */ (document.getElementById('vocab-status-filter'));
    if (searchEl) searchEl.value = '';
    if (statusEl) statusEl.value = 'unmastered';
    vocabMode = 'flashcard';
    fcIndex = 0;
    fcFlipped = false;
    root.EngBoostApp.switchMainTab('vocab');
    shuffleFlashcards(false);
    root.EngBoostUI.showToast('Bắt đầu ôn Flashcard các từ chưa thuộc!', '🃏');
  }

  function setWordStatus(id, status) {
    const app = root.EngBoostApp;
    const state = app.getState();
    if (state.statusMap[id] === status) {
      delete state.statusMap[id];
    } else {
      state.statusMap[id] = status;
    }
    app.saveState(true, true);
    renderVocabSection();
  }

  function deleteCustomVocab(id) {
    const app = root.EngBoostApp;
    const state = app.getState();
    state.customVocab = state.customVocab.filter(v => v.id !== id);
    delete state.statusMap[id];
    app.saveState(true, true);
    renderVocabSection();
    root.EngBoostUI.showToast('Đã xóa từ vựng khỏi kho!', '🗑️');
  }

  function renderVocabSection() {
    const U = root.EngBoostUtils;
    const S = root.EngBoostState;
    const state = root.EngBoostApp.getState();

    const catWrap = document.getElementById('vocab-categories');
    if (catWrap) {
      const allCats = ['Tất cả', ...S.getAllCategories(state)];
      catWrap.innerHTML = allCats.map(cat => {
        const active = cat === vocabCategory;
        const cls = active
          ? 'px-3 py-1.5 rounded-full text-xs font-semibold bg-indigo-600 text-white shadow-xs transition'
          : 'px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition';
        return `<button type="button" onclick="setVocabCategory('${U.escapeAttr(cat)}')" aria-pressed="${active}" class="${cls}">${U.escapeHtml(cat)}</button>`;
      }).join('');
    }

    const listBtn = document.getElementById('mode-list-btn');
    const fcBtn = document.getElementById('mode-flashcard-btn');
    const actMode = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs transition';
    const idlMode = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition';
    if (listBtn) {
      listBtn.className = vocabMode === 'list' ? actMode : idlMode;
      listBtn.setAttribute('aria-pressed', String(vocabMode === 'list'));
    }
    if (fcBtn) {
      fcBtn.className = vocabMode === 'flashcard' ? actMode : idlMode;
      fcBtn.setAttribute('aria-pressed', String(vocabMode === 'flashcard'));
    }

    const searchEl = /** @type {HTMLInputElement | null} */ (document.getElementById('vocab-search'));
    const statusEl = /** @type {HTMLSelectElement | null} */ (document.getElementById('vocab-status-filter'));
    const query = (searchEl?.value || '').trim().toLowerCase();
    const statusFilter = statusEl?.value || 'all';
    const all = S.getAllVocab(state);

    filteredVocab = all.filter(item => {
      if (vocabCategory !== 'Tất cả' && item.category !== vocabCategory) return false;
      const st = state.statusMap[item.id] || 'new';
      if (statusFilter === 'custom') {
        if (!String(item.id).startsWith('custom_') && !String(item.id).startsWith('bulk_') && !String(item.id).startsWith('gem_')) return false;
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

    if (filteredVocab.length === 0) {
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

  function renderFlashcard() {
    const card = filteredVocab[fcIndex];
    if (!card) return;
    const state = root.EngBoostApp.getState();
    const st = state.statusMap[card.id];
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val ?? '');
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
        stBadge.className = 'px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300';
      } else if (st === 'review') {
        stBadge.textContent = '📌 Cần ôn';
        stBadge.className = 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300';
      } else {
        stBadge.className = 'hidden';
      }
    }

    const inner = document.getElementById('fc-inner');
    if (inner) inner.classList.toggle('rotate-y-180', fcFlipped);
  }

  function flipFlashcard() {
    fcFlipped = !fcFlipped;
    const inner = document.getElementById('fc-inner');
    if (inner) inner.classList.toggle('rotate-y-180', fcFlipped);
  }

  function nextFlashcard() {
    if (!filteredVocab.length) return;
    fcFlipped = false;
    fcIndex = (fcIndex + 1) % filteredVocab.length;
    renderFlashcard();
  }

  function prevFlashcard() {
    if (!filteredVocab.length) return;
    fcFlipped = false;
    fcIndex = (fcIndex - 1 + filteredVocab.length) % filteredVocab.length;
    renderFlashcard();
  }

  function shuffleFlashcards(notify = true) {
    filteredVocab = root.EngBoostUtils.shuffleArray(filteredVocab);
    fcIndex = 0;
    fcFlipped = false;
    renderFlashcard();
    if (notify) root.EngBoostUI.showToast('Đã trộn ngẫu nhiên bộ thẻ!', '🔀');
  }

  function speakCurrentCard(kind) {
    const card = filteredVocab[fcIndex];
    if (!card) return;
    root.EngBoostApp.speakText(kind === 'example' && card.example ? card.example : card.term);
  }

  function setCardStatusCurrent(status) {
    const card = filteredVocab[fcIndex];
    if (!card) return;
    const app = root.EngBoostApp;
    app.getState().statusMap[card.id] = status;
    app.saveState(true, true);
    root.EngBoostUI.showToast(
      status === 'mastered' ? 'Đã đánh dấu thuộc!' : 'Đã thêm vào Cần ôn!',
      status === 'mastered' ? '🎉' : '📌'
    );
    nextFlashcard();
  }

  function renderVocabList() {
    const U = root.EngBoostUtils;
    const state = root.EngBoostApp.getState();
    const listView = document.getElementById('vocab-list-view');
    if (!listView) return;

    listView.innerHTML = filteredVocab.map(item => {
      const st = state.statusMap[item.id];
      const isCustom = String(item.id).startsWith('custom_') || String(item.id).startsWith('bulk_') || String(item.id).startsWith('gem_');
      const borderCls = st === 'mastered'
        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/20 dark:bg-emerald-950/20'
        : st === 'review'
        ? 'border-amber-300 dark:border-amber-800 bg-amber-50/20 dark:bg-amber-950/20'
        : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900';

      return `
        <article class="rounded-2xl border ${borderCls} shadow-xs p-4 flex flex-col justify-between hover:shadow-md transition min-w-0">
          <div>
            <div class="flex items-start justify-between gap-2 mb-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span class="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${U.escapeHtml(item.category)}</span>
                  ${isCustom ? '<span class="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">✨ Mới thêm</span>' : ''}
                </div>
                <h3 class="text-base font-extrabold leading-snug eb-break-safe">${U.escapeHtml(item.term)}</h3>
                <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ${item.type ? `<span class="italic text-indigo-600 dark:text-indigo-400 font-semibold">(${U.escapeHtml(item.type)})</span>` : ''}
                  ${item.ipa ? `<span class="font-mono ml-1">${U.escapeHtml(item.ipa)}</span>` : ''}
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="speakText('${U.escapeAttr(item.term)}')" class="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-600 dark:text-indigo-300 flex items-center justify-center transition" aria-label="Nghe phát âm ${U.escapeAttr(item.term)}" title="Nghe phát âm">🔊</button>
                ${isCustom ? `<button type="button" onclick="deleteCustomVocab('${U.escapeAttr(item.id)}')" class="w-9 h-10 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 flex items-center justify-center text-xs transition" aria-label="Xóa từ ${U.escapeAttr(item.term)}" title="Xóa từ này">🗑️</button>` : ''}
              </div>
            </div>

            <p class="text-sm font-semibold mb-2 eb-break-safe">${U.escapeHtml(item.meaning)}</p>

            ${item.example ? `
              <div class="text-xs text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5 flex items-start justify-between gap-2 mb-2">
                <span class="eb-break-safe">"${U.escapeHtml(item.example)}"</span>
                <button type="button" onclick="speakText('${U.escapeAttr(item.example)}')" class="shrink-0 w-7 h-7 rounded-lg text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 dark:hover:bg-slate-700 not-italic flex items-center justify-center" aria-label="Nghe câu ví dụ" title="Nghe ví dụ">🔊</button>
              </div>
            ` : ''}

            ${item.note ? `<p class="text-[11px] text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/50 rounded-lg px-2.5 py-1.5 eb-break-safe">💡 ${U.escapeHtml(item.note)}</p>` : ''}
          </div>

          <div class="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <button type="button" onclick="setWordStatus('${U.escapeAttr(item.id)}', 'review')" aria-pressed="${st === 'review'}" class="eb-btn-touch flex-1 text-xs font-semibold py-2 rounded-lg transition ${st === 'review' ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-700'}">📌 Cần ôn</button>
            <button type="button" onclick="setWordStatus('${U.escapeAttr(item.id)}', 'mastered')" aria-pressed="${st === 'mastered'}" class="eb-btn-touch flex-1 text-xs font-semibold py-2 rounded-lg transition ${st === 'mastered' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-700'}">✓ Đã thuộc</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function initKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (root.EngBoostUI.isAnyModalOpen()) return;
      if (root.EngBoostApp.getCurrentTab() !== 'vocab' || vocabMode !== 'flashcard') return;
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

  root.EngBoostVocabView = {
    setVocabCategory,
    setVocabMode,
    resetVocabFilters,
    onVocabFilterChange,
    quickStudyUnmastered,
    setWordStatus,
    deleteCustomVocab,
    renderVocabSection,
    flipFlashcard,
    nextFlashcard,
    prevFlashcard,
    shuffleFlashcards,
    speakCurrentCard,
    setCardStatusCurrent,
    initKeyboardShortcuts
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
