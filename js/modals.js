// @ts-check
/**
 * Modals controller:
 * - Add Single Word / Bulk Import / Export Vocab
 * - Smart Import from Gemini (Prompt Copy, JSON Parser, XSS-safe Live Preview)
 * - Full JSON Backup & Restore (with strict schema validation)
 */
(function initEngBoostModals(root) {
  'use strict';

  let geminiParsed = { vocab: [], grammar: [], mistakes: [] };

  // =========================================================================
  // 1. ADD / BULK IMPORT / EXPORT MODAL
  // =========================================================================
  function openImportModal(tab = 'single') {
    root.EngBoostUI.openModal('import-modal');
    switchModalTab(tab);
  }

  function closeImportModal() {
    root.EngBoostUI.closeModal('import-modal');
  }

  function switchModalTab(tab) {
    ['single', 'bulk', 'export'].forEach(t => {
      const panel = document.getElementById(`modal-panel-${t}`);
      const btn = document.getElementById(`mtab-${t}`);
      if (panel) panel.classList.toggle('hidden', t !== tab);
      if (btn) {
        btn.setAttribute('aria-pressed', String(t === tab));
        btn.className = t === tab
          ? 'eb-btn-touch flex-1 py-2 rounded-lg bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs transition'
          : 'eb-btn-touch flex-1 py-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition';
      }
    });
  }

  function handleAddSingleWord(e) {
    e.preventDefault();
    const getVal = (id) => {
      const el = /** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null} */ (document.getElementById(id));
      return (el?.value || '').trim();
    };

    const term = getVal('new-term');
    const meaning = getVal('new-meaning');
    if (!term || !meaning) {
      root.EngBoostUI.showToast('Vui lòng nhập đầy đủ từ tiếng Anh và nghĩa tiếng Việt!', '⚠️');
      return;
    }

    const app = root.EngBoostApp;
    const state = app.getState();
    const exists = root.EngBoostState.getAllVocab(state)
      .some(v => v.term.trim().toLowerCase() === term.toLowerCase());
    if (exists) {
      root.EngBoostUI.showToast(`Từ "${term}" đã có trong kho từ vựng!`, '⚠️');
      return;
    }

    const now = Date.now();
    state.customVocab.unshift({
      id: `custom_${now}`,
      term,
      type: getVal('new-type') || 'phr',
      ipa: getVal('new-ipa'),
      category: getVal('new-category') || 'Giao tiếp Hằng ngày & Small Talk',
      meaning,
      example: getVal('new-example'),
      note: getVal('new-note'),
      createdAt: new Date(now).toISOString()
    });

    if (e.target instanceof HTMLFormElement) e.target.reset();
    app.saveState(true, true);
    closeImportModal();
    root.EngBoostUI.showToast(`Đã thêm "${term}" vào kho từ!`, '✨');
    if (app.getCurrentTab() === 'vocab') root.EngBoostVocabView.renderVocabSection();
  }

  function updateBulkPreview() {
    const ta = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('bulk-textarea'));
    const countEl = document.getElementById('bulk-preview-count');
    if (!ta || !countEl) return;

    const state = root.EngBoostApp.getState();
    const existingTerms = new Set(root.EngBoostState.getAllVocab(state).map(v => v.term.trim().toLowerCase()));
    const parsed = root.EngBoostState.parseBulkLines(ta.value, existingTerms);
    const freshCount = parsed.filter(x => !x.isDup).length;
    const dupCount = parsed.length - freshCount;
    countEl.textContent = dupCount > 0
      ? `Nhận diện: ${freshCount} từ mới (${dupCount} từ trùng sẽ bỏ qua)`
      : `Nhận diện: ${freshCount} từ hợp lệ`;
  }

  function handleBulkImport() {
    const ta = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('bulk-textarea'));
    if (!ta) return;

    const app = root.EngBoostApp;
    const state = app.getState();
    const existingTerms = new Set(root.EngBoostState.getAllVocab(state).map(v => v.term.trim().toLowerCase()));
    const parsed = root.EngBoostState.parseBulkLines(ta.value, existingTerms)
      .filter(x => !x.isDup)
      .map(({ isDup: _ignored, ...clean }) => clean);

    if (parsed.length === 0) {
      root.EngBoostUI.showToast('Chưa có dòng mới hợp lệ để nhập!', '⚠️');
      return;
    }

    state.customVocab = [...parsed, ...state.customVocab];
    ta.value = '';
    updateBulkPreview();
    app.saveState(true, true);
    closeImportModal();
    root.EngBoostUI.showToast(`Đã nhập thành công ${parsed.length} từ mới!`, '🎉');
    if (app.getCurrentTab() === 'vocab') root.EngBoostVocabView.renderVocabSection();
  }

  function exportVocab(format) {
    const all = root.EngBoostState.getAllVocab(root.EngBoostApp.getState());
    if (format === 'json') {
      root.EngBoostUtils.downloadTextFile(JSON.stringify(all, null, 2), 'engboost_vocab.json', 'application/json');
      root.EngBoostUI.showToast('Đã tải xuống engboost_vocab.json', '📤');
    } else {
      const csv = root.EngBoostState.buildVocabCsvContent(all);
      root.EngBoostUtils.downloadTextFile(csv, 'engboost_vocab.csv', 'text/csv;charset=utf-8;');
      root.EngBoostUI.showToast('Đã tải xuống engboost_vocab.csv', '📤');
    }
  }

  // =========================================================================
  // 2. SMART IMPORT FROM GEMINI MODAL
  // =========================================================================
  function openGeminiModal() {
    const promptBox = document.getElementById('gemini-prompt-box');
    const lastEl = document.getElementById('gemini-last-import');
    if (promptBox) promptBox.textContent = root.EngBoostData.GEMINI_PROMPT_TEMPLATE;
    const state = root.EngBoostApp.getState();
    const lastLog = state.importLogs && state.importLogs[0];
    if (lastEl) lastEl.textContent = lastLog ? `Lần nạp gần nhất: ${lastLog}` : '';
    root.EngBoostUI.openModal('gemini-modal');
    parseGeminiInput();
  }

  function closeGeminiModal() {
    root.EngBoostUI.closeModal('gemini-modal');
  }

  async function copyGeminiPrompt() {
    const ok = await root.EngBoostUtils.copyToClipboard(root.EngBoostData.GEMINI_PROMPT_TEMPLATE);
    const btn = document.getElementById('copy-prompt-btn');
    if (ok) {
      if (btn) btn.innerHTML = '<span>✅ Đã copy!</span>';
      root.EngBoostUI.showToast('Đã copy câu lệnh mẫu! Dán vào Gemini ngay nhé.', '📋');
      window.setTimeout(() => {
        if (btn) btn.innerHTML = '<span>📋 Copy câu lệnh</span>';
      }, 2000);
    } else {
      root.EngBoostUI.showToast('Không thể copy tự động, bạn bôi đen copy thủ công nhé.', '⚠️');
    }
  }

  function loadSampleGeminiJson() {
    const input = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('gemini-json-input'));
    if (input) input.value = root.EngBoostData.SAMPLE_GEMINI_JSON;
    parseGeminiInput();
    root.EngBoostUI.showToast('Đã điền dữ liệu mẫu để bạn xem trước!', '🧪');
  }

  function clearGeminiInput() {
    const input = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('gemini-json-input'));
    if (input) input.value = '';
    parseGeminiInput();
  }

  function parseGeminiInput() {
    const input = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('gemini-json-input'));
    const errBox = document.getElementById('gemini-error-box');
    const prevWrap = document.getElementById('gemini-preview-wrap');
    const confirmBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('gemini-confirm-btn'));
    if (!input || !errBox || !prevWrap || !confirmBtn) return;

    const raw = input.value.trim();
    if (!raw) {
      errBox.classList.add('hidden');
      prevWrap.classList.add('hidden');
      confirmBtn.disabled = true;
      geminiParsed = { vocab: [], grammar: [], mistakes: [] };
      return;
    }

    try {
      geminiParsed = root.EngBoostState.parseGeminiImportText(raw, root.EngBoostApp.getState());
      errBox.classList.add('hidden');
      renderGeminiPreview();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Định dạng JSON không hợp lệ';
      errBox.textContent = `⚠️ Chưa đọc được JSON: ${msg}. Hãy kiểm tra xem bạn đã copy trọn vẹn khối \`\`\`json ... \`\`\` từ Gemini chưa nhé!`;
      errBox.classList.remove('hidden');
      prevWrap.classList.add('hidden');
      confirmBtn.disabled = true;
    }
  }

  function toggleGeminiItem(group, idx) {
    if (geminiParsed[group] && geminiParsed[group][idx]) {
      geminiParsed[group][idx].selected = !geminiParsed[group][idx].selected;
      renderGeminiPreview();
    }
  }

  function renderGeminiPreview() {
    const U = root.EngBoostUtils;
    const prevWrap = document.getElementById('gemini-preview-wrap');
    const listEl = document.getElementById('gemini-preview-list');
    const sumEl = document.getElementById('gemini-preview-summary');
    const confirmBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('gemini-confirm-btn'));
    if (!prevWrap || !listEl || !sumEl || !confirmBtn) return;

    const vSel = geminiParsed.vocab.filter(x => x.selected).length;
    const gSel = geminiParsed.grammar.filter(x => x.selected).length;
    const mSel = geminiParsed.mistakes.filter(x => x.selected).length;
    const totalSel = vSel + gSel + mSel;
    const totalFound = geminiParsed.vocab.length + geminiParsed.grammar.length + geminiParsed.mistakes.length;

    if (totalFound === 0) {
      prevWrap.classList.add('hidden');
      confirmBtn.disabled = true;
      return;
    }

    prevWrap.classList.remove('hidden');
    confirmBtn.disabled = totalSel === 0;
    sumEl.textContent = `Sẽ nạp: ${vSel} từ vựng • ${gSel} ngữ pháp • ${mSel} lỗi sai`;

    let html = '';

    if (geminiParsed.vocab.length > 0) {
      html += `<div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
        <div class="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">📚 Từ vựng (${geminiParsed.vocab.length})</div>
        ${geminiParsed.vocab.map((v, i) => `
          <label class="flex items-start gap-2.5 text-xs cursor-pointer p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60">
            <input type="checkbox" ${v.selected ? 'checked' : ''} onchange="toggleGeminiItem('vocab', ${i})" class="mt-0.5 rounded accent-indigo-600" />
            <div class="flex-1 min-w-0 eb-break-safe">
              <span class="font-bold">${U.escapeHtml(v.term)}</span>
              <span class="text-slate-500 dark:text-slate-400"> — ${U.escapeHtml(v.meaning)}</span>
              <span class="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${U.escapeHtml(v.category)}</span>
              ${v.isDup ? '<span class="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">Trùng (tự bỏ qua)</span>' : ''}
            </div>
          </label>
        `).join('')}
      </div>`;
    }

    if (geminiParsed.grammar.length > 0) {
      html += `<div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
        <div class="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">💡 Ngữ pháp (${geminiParsed.grammar.length})</div>
        ${geminiParsed.grammar.map((g, i) => `
          <label class="flex items-start gap-2.5 text-xs cursor-pointer p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60">
            <input type="checkbox" ${g.selected ? 'checked' : ''} onchange="toggleGeminiItem('grammar', ${i})" class="mt-0.5 rounded accent-emerald-600" />
            <div class="flex-1 min-w-0 eb-break-safe">
              <span class="font-bold">${U.escapeHtml(g.title)}</span>
              ${g.desc ? `<div class="text-slate-500 dark:text-slate-400">${U.escapeHtml(g.desc)}</div>` : ''}
              ${g.isDup ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">Trùng (tự bỏ qua)</span>' : ''}
            </div>
          </label>
        `).join('')}
      </div>`;
    }

    if (geminiParsed.mistakes.length > 0) {
      html += `<div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
        <div class="text-xs font-extrabold text-rose-600 dark:text-rose-400">🚨 Lỗi sai cần tránh (${geminiParsed.mistakes.length})</div>
        ${geminiParsed.mistakes.map((m, i) => `
          <label class="flex items-start gap-2.5 text-xs cursor-pointer p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60">
            <input type="checkbox" ${m.selected ? 'checked' : ''} onchange="toggleGeminiItem('mistakes', ${i})" class="mt-0.5 rounded accent-rose-600" />
            <div class="flex-1 min-w-0 eb-break-safe">
              <span class="line-through text-rose-600 dark:text-rose-400">${U.escapeHtml(m.wrong)}</span> → <span class="font-bold text-emerald-700 dark:text-emerald-300">${U.escapeHtml(m.right)}</span>
              ${m.isDup ? '<span class="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">Trùng (tự bỏ qua)</span>' : ''}
            </div>
          </label>
        `).join('')}
      </div>`;
    }

    listEl.innerHTML = html;
  }

  function confirmGeminiImport() {
    const ts = Date.now();
    const newV = geminiParsed.vocab.filter(x => x.selected).map((v, i) => ({
      id: `gem_v_${ts}_${i}`,
      term: v.term,
      ipa: v.ipa,
      type: v.type,
      category: v.category,
      meaning: v.meaning,
      example: v.example,
      note: v.note,
      createdAt: new Date(ts + i).toISOString()
    }));
    const newG = geminiParsed.grammar.filter(x => x.selected).map((g, i) => ({
      id: `gem_g_${ts}_${i}`,
      title: g.title,
      tag: g.tag,
      desc: g.desc,
      rules: g.rules,
      example: g.example,
      tip: g.tip,
      createdAt: new Date(ts + i).toISOString()
    }));
    const newM = geminiParsed.mistakes.filter(x => x.selected).map((m, i) => ({
      id: `gem_m_${ts}_${i}`,
      wrong: m.wrong,
      right: m.right,
      tip: m.tip,
      category: m.category,
      createdAt: new Date(ts + i).toISOString()
    }));

    if (newV.length + newG.length + newM.length === 0) return;

    const app = root.EngBoostApp;
    const state = app.getState();
    state.customVocab = [...newV, ...state.customVocab];
    state.customGrammar = [...newG, ...state.customGrammar];
    state.customMistakes = [...newM, ...state.customMistakes];

    const stamp = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    state.importLogs = [
      `${stamp} (+${newV.length} từ, +${newG.length} ngữ pháp, +${newM.length} lỗi)`,
      ...(state.importLogs || [])
    ].slice(0, 15);

    app.saveState(true, true);
    clearGeminiInput();
    closeGeminiModal();
    app.renderCurrentTab();
    root.EngBoostUI.showToast(`Đã nạp thành công: +${newV.length} từ, +${newG.length} ngữ pháp, +${newM.length} lỗi!`, '🎉');
  }

  // =========================================================================
  // 3. BACKUP & RESTORE MODAL
  // =========================================================================
  function openBackupModal() {
    root.EngBoostUI.openModal('backup-modal');
  }

  function closeBackupModal() {
    root.EngBoostUI.closeModal('backup-modal');
  }

  function exportFullBackup() {
    const cleanState = root.EngBoostState.sanitizeState(root.EngBoostApp.getState());
    const payload = JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), state: cleanState }, null, 2);
    const filename = `engboost_backup_${root.EngBoostUtils.getTodayKey()}.json`;
    root.EngBoostUtils.downloadTextFile(payload, filename, 'application/json');
    root.EngBoostUI.showToast('Đã tải xuống file sao lưu toàn bộ dữ liệu!', '💾');
  }

  function handleRestoreBackup(event) {
    const input = event.target;
    const file = input?.files && input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const rawText = String(e.target?.result || '');
        const parsed = JSON.parse(rawText);
        const restoredRaw = parsed && typeof parsed === 'object' && parsed.state ? parsed.state : parsed;
        if (!restoredRaw || typeof restoredRaw !== 'object' || Array.isArray(restoredRaw)) {
          throw new Error('File không đúng định dạng EngBoost.');
        }
        const hasRecognizedKey = ['statusMap', 'customVocab', 'dailyHistory', 'bestScores', 'customGrammar', 'customMistakes']
          .some(k => Object.prototype.hasOwnProperty.call(restoredRaw, k));
        if (!hasRecognizedKey) {
          throw new Error('File JSON không chứa dữ liệu tiến độ EngBoost.');
        }

        const sanitized = root.EngBoostState.sanitizeState(restoredRaw);
        root.EngBoostApp.replaceStateFromBackup(sanitized);
        closeBackupModal();
        root.EngBoostUI.showToast('Khôi phục toàn bộ dữ liệu thành công!', '🎉');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'File sao lưu không hợp lệ!';
        root.EngBoostUI.showToast(msg, '⚠️');
      } finally {
        if (input) input.value = '';
      }
    };
    reader.onerror = () => {
      root.EngBoostUI.showToast('Không thể đọc file từ thiết bị!', '❌');
      if (input) input.value = '';
    };
    reader.readAsText(file);
  }

  root.EngBoostModals = {
    openImportModal,
    closeImportModal,
    switchModalTab,
    handleAddSingleWord,
    updateBulkPreview,
    handleBulkImport,
    exportVocab,
    openGeminiModal,
    closeGeminiModal,
    copyGeminiPrompt,
    loadSampleGeminiJson,
    clearGeminiInput,
    parseGeminiInput,
    toggleGeminiItem,
    confirmGeminiImport,
    openBackupModal,
    closeBackupModal,
    exportFullBackup,
    handleRestoreBackup
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
