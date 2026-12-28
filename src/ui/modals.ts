import {
  buildVocabCsvContent,
  getAllVocab,
  parseBulkLines,
  parseGeminiImportText,
  type GeminiImportPreview
} from '../core/state-ops';
import { GEMINI_PROMPT_TEMPLATE, SAMPLE_GEMINI_JSON } from '../data/curriculum';
import { AddWordFormSchema, BackupFileSchema, sanitizeState } from '../schemas/app.schema';
import { appStore } from '../store/app.store';
import { copyToClipboard, downloadTextFile, escapeHtml, getTodayKey } from '../utils/helpers';
import { iconSvg } from '../utils/icons';
import { setButtonLoading, setFieldError } from '../components/ui';
import { closeModal, openModal, showToast } from './ui-kit';
import { resetDailyRuntime } from './views/daily.view';
import { resetPracticeRuntime } from './views/practice.view';
import { stopAllSpeakingTimers } from './views/speaking.view';

let geminiParsed: GeminiImportPreview = { vocab: [], grammar: [], mistakes: [] };

// =========================================================================
// 1. ADD / BULK IMPORT / EXPORT MODAL
// =========================================================================
export function openImportModal(tab: 'single' | 'bulk' | 'export' = 'single'): void {
  openModal('import-modal');
  switchModalTab(tab);
}

export function closeImportModal(): void {
  closeModal('import-modal');
}

export function switchModalTab(tab: 'single' | 'bulk' | 'export'): void {
  (['single', 'bulk', 'export'] as const).forEach((t) => {
    const panel = document.getElementById(`modal-panel-${t}`);
    const btn = document.getElementById(`mtab-${t}`);
    if (panel) {
      panel.classList.toggle('hidden', t !== tab);
      panel.classList.toggle('flex', t === tab);
    }
    if (btn) {
      btn.setAttribute('aria-pressed', String(t === tab));
      btn.className =
        t === tab
          ? 'nested-inner eb-btn-touch flex-1 h-8 inline-flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] text-[var(--accent-brand)] shadow-xs transition font-bold'
          : 'nested-inner eb-btn-touch flex-1 h-8 inline-flex items-center justify-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition font-semibold';
    }
  });
}

export async function handleAddSingleWord(e: Event): Promise<void> {
  e.preventDefault();
  const termInput = document.getElementById('new-term') as HTMLInputElement | null;
  const meaningInput = document.getElementById('new-meaning') as HTMLInputElement | null;
  const submitBtn = document.getElementById('add-single-word-submit') as HTMLButtonElement | null;
  setFieldError(termInput, null);
  setFieldError(meaningInput, null);

  const getVal = (id: string): string => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
    return (el?.value || '').trim();
  };

  const parsed = AddWordFormSchema.safeParse({
    term: getVal('new-term'),
    meaning: getVal('new-meaning'),
    type: getVal('new-type') || 'phr',
    ipa: getVal('new-ipa'),
    category: getVal('new-category') || 'Giao tiếp Hằng ngày & Small Talk',
    example: getVal('new-example'),
    note: getVal('new-note')
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === 'term') setFieldError(termInput, issue.message);
      if (issue.path[0] === 'meaning') setFieldError(meaningInput, issue.message);
    }
    showToast(parsed.error.issues[0]?.message || 'Thông tin từ mới chưa hợp lệ!', '⚠️');
    return;
  }

  const current = appStore.getState().appState;
  const exists = getAllVocab(current).some((v) => v.term.trim().toLowerCase() === parsed.data.term.toLowerCase());
  if (exists) {
    setFieldError(termInput, `Từ "${parsed.data.term}" đã có trong kho từ vựng!`);
    showToast(`Từ "${parsed.data.term}" đã có trong kho từ vựng!`, '⚠️');
    return;
  }

  const now = Date.now();
  const tempId = `temp_vocab_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const wordPayload = {
    id: tempId,
    ...parsed.data,
    createdAt: new Date(now).toISOString()
  };

  const runMutation = (): Promise<unknown> =>
    appStore.getState().performOptimisticMutation({
      actionKey: `add-vocab:${parsed.data.term.toLowerCase()}`,
      operation: 'create',
      entity: 'vocab',
      entityId: tempId,
      payload: wordPayload,
      applyOptimistic: (draft) => {
        draft.customVocab.unshift(wordPayload);
      },
      successToast: { message: `Đã thêm "${parsed.data.term}" vào kho từ!`, icon: '✨' },
      onRetry: () => {
        void runMutation();
      }
    });

  if (e.target instanceof HTMLFormElement) e.target.reset();
  setButtonLoading(submitBtn, true, 'Đang lưu...');
  closeImportModal();
  try {
    await runMutation();
  } finally {
    setButtonLoading(submitBtn, false);
  }
}

export function updateBulkPreview(): void {
  const ta = document.getElementById('bulk-textarea') as HTMLTextAreaElement | null;
  const countEl = document.getElementById('bulk-preview-count');
  if (!ta || !countEl) return;

  const existingTerms = new Set(
    getAllVocab(appStore.getState().appState).map((v) => v.term.trim().toLowerCase())
  );
  const parsed = parseBulkLines(ta.value, existingTerms);
  const freshCount = parsed.filter((x) => !x.isDup).length;
  const dupCount = parsed.length - freshCount;
  countEl.textContent =
    dupCount > 0
      ? `Nhận diện: ${freshCount} từ mới (${dupCount} từ trùng sẽ bỏ qua)`
      : `Nhận diện: ${freshCount} từ hợp lệ`;
}

export function handleBulkImport(): void {
  const ta = document.getElementById('bulk-textarea') as HTMLTextAreaElement | null;
  if (!ta) return;

  const existingTerms = new Set(
    getAllVocab(appStore.getState().appState).map((v) => v.term.trim().toLowerCase())
  );
  const parsed = parseBulkLines(ta.value, existingTerms)
    .filter((x) => !x.isDup)
    .map((item) => ({
      id: item.id,
      term: item.term,
      ipa: item.ipa,
      type: item.type,
      category: item.category,
      meaning: item.meaning,
      example: item.example,
      note: item.note,
      createdAt: item.createdAt
    }));

  if (parsed.length === 0) {
    showToast('Chưa có dòng mới hợp lệ để nhập!', '⚠️');
    return;
  }

  appStore.getState().updateAppState(
    (draft) => {
      draft.customVocab = [...parsed, ...draft.customVocab];
    },
    { triggerSync: true }
  );
  ta.value = '';
  updateBulkPreview();
  closeImportModal();
  showToast(`Đã nhập thành công ${parsed.length} từ mới!`, '🎉');
}

export function exportVocab(format: 'csv' | 'json'): void {
  const all = getAllVocab(appStore.getState().appState);
  if (format === 'json') {
    downloadTextFile(JSON.stringify(all, null, 2), 'engboost_vocab.json', 'application/json');
    showToast('Đã tải xuống engboost_vocab.json', '📤');
  } else {
    downloadTextFile(buildVocabCsvContent(all), 'engboost_vocab.csv', 'text/csv;charset=utf-8;');
    showToast('Đã tải xuống engboost_vocab.csv', '📤');
  }
}

// =========================================================================
// 2. SMART IMPORT FROM GEMINI MODAL
// =========================================================================
export function openGeminiModal(): void {
  const promptBox = document.getElementById('gemini-prompt-box');
  const lastEl = document.getElementById('gemini-last-import');
  if (promptBox) promptBox.textContent = GEMINI_PROMPT_TEMPLATE;
  const lastLog = appStore.getState().appState.importLogs[0];
  if (lastEl) lastEl.textContent = lastLog ? `Lần nạp gần nhất: ${lastLog}` : '';
  openModal('gemini-modal');
  parseGeminiInput();
}

export function closeGeminiModal(): void {
  closeModal('gemini-modal');
}

export async function copyGeminiPrompt(): Promise<void> {
  const ok = await copyToClipboard(GEMINI_PROMPT_TEMPLATE);
  const btn = document.getElementById('copy-prompt-btn');
  if (ok) {
    if (btn) btn.innerHTML = `${iconSvg('check', 'w-3.5 h-3.5')}<span>Đã copy!</span>`;
    showToast('Đã copy câu lệnh mẫu! Dán vào Gemini ngay nhé.', 'copy', { variant: 'success' });
    window.setTimeout(() => {
      if (btn) btn.innerHTML = `${iconSvg('copy', 'w-3.5 h-3.5')}<span>Copy câu lệnh</span>`;
    }, 2000);
  } else {
    showToast('Không thể copy tự động, bạn bôi đen copy thủ công nhé.', 'alertTriangle', { variant: 'warning' });
  }
}

export function loadSampleGeminiJson(): void {
  const input = document.getElementById('gemini-json-input') as HTMLTextAreaElement | null;
  if (input) input.value = SAMPLE_GEMINI_JSON;
  parseGeminiInput();
  showToast('Đã điền dữ liệu mẫu để bạn xem trước!', 'flaskConical');
}

export function clearGeminiInput(): void {
  const input = document.getElementById('gemini-json-input') as HTMLTextAreaElement | null;
  if (input) input.value = '';
  parseGeminiInput();
}

export function parseGeminiInput(): void {
  const input = document.getElementById('gemini-json-input') as HTMLTextAreaElement | null;
  const errBox = document.getElementById('gemini-error-box');
  const prevWrap = document.getElementById('gemini-preview-wrap');
  const confirmBtn = document.getElementById('gemini-confirm-btn') as HTMLButtonElement | null;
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
    geminiParsed = parseGeminiImportText(raw, appStore.getState().appState);
    errBox.classList.add('hidden');
    renderGeminiPreview();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Định dạng JSON không hợp lệ';
    errBox.innerHTML = `<span class="shrink-0 mt-0.5">${iconSvg('alertCircle', 'w-4 h-4')}</span><span>Chưa đọc được JSON: ${escapeHtml(msg)}. Hãy kiểm tra xem bạn đã copy trọn vẹn khối \`\`\`json ... \`\`\` từ Gemini chưa nhé!</span>`;
    errBox.classList.remove('hidden');
    prevWrap.classList.add('hidden');
    confirmBtn.disabled = true;
  }
}

export function toggleGeminiItem(group: keyof GeminiImportPreview, idx: number): void {
  const list = geminiParsed[group];
  if (list && list[idx]) {
    list[idx].selected = !list[idx].selected;
    renderGeminiPreview();
  }
}

function renderGeminiPreview(): void {
  const prevWrap = document.getElementById('gemini-preview-wrap');
  const listEl = document.getElementById('gemini-preview-list');
  const sumEl = document.getElementById('gemini-preview-summary');
  const confirmBtn = document.getElementById('gemini-confirm-btn') as HTMLButtonElement | null;
  if (!prevWrap || !listEl || !sumEl || !confirmBtn) return;

  const vSel = geminiParsed.vocab.filter((x) => x.selected).length;
  const gSel = geminiParsed.grammar.filter((x) => x.selected).length;
  const mSel = geminiParsed.mistakes.filter((x) => x.selected).length;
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
    html += `<div class="rounded-xl border border-[var(--border-hairline)] p-3 space-y-1.5">
      <div class="text-xs font-extrabold text-[var(--accent-brand-text)] flex items-center gap-1.5 num">${iconSvg('bookOpen', 'w-3.5 h-3.5')}<span>Từ vựng (${geminiParsed.vocab.length})</span></div>
      ${geminiParsed.vocab
        .map(
          (v, i) => `
        <label class="flex items-start gap-2.5 text-xs cursor-pointer p-1.5 rounded-lg hover:bg-[var(--bg-surface-subtle)]">
          <input type="checkbox" ${v.selected ? 'checked' : ''} onchange="toggleGeminiItem('vocab', ${i})" class="mt-0.5 rounded accent-indigo-600" />
          <div class="flex-1 min-w-0 eb-break-safe space-y-1">
            <div>
              <span class="font-bold">${escapeHtml(v.term)}</span>
              <span class="text-[var(--text-muted)]"> — ${escapeHtml(v.meaning)}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="eb-badge eb-badge-sm eb-badge-neutral">${escapeHtml(v.category)}</span>
              ${v.isDup ? '<span class="eb-badge eb-badge-sm eb-badge-warning">Trùng (tự bỏ qua)</span>' : ''}
            </div>
          </div>
        </label>
      `
        )
        .join('')}
    </div>`;
  }

  if (geminiParsed.grammar.length > 0) {
    html += `<div class="rounded-xl border border-[var(--border-hairline)] p-3 space-y-1.5">
      <div class="text-xs font-extrabold text-[var(--semantic-success-text)] flex items-center gap-1.5 num">${iconSvg('lightbulb', 'w-3.5 h-3.5')}<span>Ngữ pháp (${geminiParsed.grammar.length})</span></div>
      ${geminiParsed.grammar
        .map(
          (g, i) => `
        <label class="flex items-start gap-2.5 text-xs cursor-pointer p-1.5 rounded-lg hover:bg-[var(--bg-surface-subtle)]">
          <input type="checkbox" ${g.selected ? 'checked' : ''} onchange="toggleGeminiItem('grammar', ${i})" class="mt-0.5 rounded accent-emerald-600" />
          <div class="flex-1 min-w-0 eb-break-safe space-y-1">
            <div class="font-bold">${escapeHtml(g.title)}</div>
            ${g.desc ? `<div class="text-[var(--text-muted)]">${escapeHtml(g.desc)}</div>` : ''}
            ${g.isDup ? '<div><span class="eb-badge eb-badge-sm eb-badge-warning">Trùng (tự bỏ qua)</span></div>' : ''}
          </div>
        </label>
      `
        )
        .join('')}
    </div>`;
  }

  if (geminiParsed.mistakes.length > 0) {
    html += `<div class="rounded-xl border border-[var(--border-hairline)] p-3 space-y-1.5">
      <div class="text-xs font-extrabold text-[var(--semantic-danger-text)] flex items-center gap-1.5 num">${iconSvg('alertTriangle', 'w-3.5 h-3.5')}<span>Lỗi sai cần tránh (${geminiParsed.mistakes.length})</span></div>
      ${geminiParsed.mistakes
        .map(
          (m, i) => `
        <label class="flex items-start gap-2.5 text-xs cursor-pointer p-1.5 rounded-lg hover:bg-[var(--bg-surface-subtle)]">
          <input type="checkbox" ${m.selected ? 'checked' : ''} onchange="toggleGeminiItem('mistakes', ${i})" class="mt-0.5 rounded accent-rose-600" />
          <div class="flex-1 min-w-0 eb-break-safe space-y-1">
            <div>
              <span class="line-through text-[var(--semantic-danger-text)]">${escapeHtml(m.wrong)}</span> → <span class="font-bold text-[var(--semantic-success-text)]">${escapeHtml(m.right)}</span>
            </div>
            ${m.isDup ? '<div><span class="eb-badge eb-badge-sm eb-badge-warning">Trùng (tự bỏ qua)</span></div>' : ''}
          </div>
        </label>
      `
        )
        .join('')}
    </div>`;
  }

  listEl.innerHTML = html;
}

export function confirmGeminiImport(): void {
  const ts = Date.now();
  const newV = geminiParsed.vocab
    .filter((x) => x.selected)
    .map((v, i) => ({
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
  const newG = geminiParsed.grammar
    .filter((x) => x.selected)
    .map((g, i) => ({
      id: `gem_g_${ts}_${i}`,
      title: g.title,
      tag: g.tag,
      desc: g.desc,
      rules: g.rules,
      example: g.example,
      tip: g.tip,
      createdAt: new Date(ts + i).toISOString()
    }));
  const newM = geminiParsed.mistakes
    .filter((x) => x.selected)
    .map((m, i) => ({
      id: `gem_m_${ts}_${i}`,
      wrong: m.wrong,
      right: m.right,
      tip: m.tip,
      category: m.category,
      createdAt: new Date(ts + i).toISOString()
    }));

  if (newV.length + newG.length + newM.length === 0) return;

  const stamp = new Date().toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit'
  });

  appStore.getState().updateAppState(
    (draft) => {
      draft.customVocab = [...newV, ...draft.customVocab];
      draft.customGrammar = [...newG, ...draft.customGrammar];
      draft.customMistakes = [...newM, ...draft.customMistakes];
      draft.importLogs = [
        `${stamp} (+${newV.length} từ, +${newG.length} ngữ pháp, +${newM.length} lỗi)`,
        ...draft.importLogs
      ].slice(0, 15);
    },
    { triggerSync: true }
  );

  clearGeminiInput();
  closeGeminiModal();
  showToast(`Đã nạp thành công: +${newV.length} từ, +${newG.length} ngữ pháp, +${newM.length} lỗi!`, '🎉');
}

// =========================================================================
// 3. BACKUP & RESTORE MODAL (Strict Zod validation)
// =========================================================================
export function openBackupModal(): void {
  openModal('backup-modal');
}

export function closeBackupModal(): void {
  closeModal('backup-modal');
}

export function exportFullBackup(): void {
  const cleanState = sanitizeState(appStore.getState().appState);
  const payload = JSON.stringify({ version: 3, exportedAt: new Date().toISOString(), state: cleanState }, null, 2);
  downloadTextFile(payload, `engboost_backup_${getTodayKey()}.json`, 'application/json');
  showToast('Đã tải xuống file sao lưu toàn bộ dữ liệu!', '💾');
}

export function handleRestoreBackup(event: Event): void {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const rawText = String(e.target?.result || '');
      const parsedJson: unknown = JSON.parse(rawText);
      const wrapped = BackupFileSchema.safeParse(parsedJson);
      const candidate = wrapped.success ? wrapped.data.state : parsedJson;

      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new Error('File không đúng định dạng EngBoost.');
      }
      const hasRecognizedKey = ['statusMap', 'customVocab', 'dailyHistory', 'bestScores', 'customGrammar', 'customMistakes'].some(
        (k) => Object.prototype.hasOwnProperty.call(candidate, k)
      );
      if (!hasRecognizedKey) {
        throw new Error('File JSON không chứa dữ liệu tiến độ EngBoost.');
      }

      const sanitized = sanitizeState(candidate);
      resetDailyRuntime();
      resetPracticeRuntime();
      stopAllSpeakingTimers();
      appStore.getState().replaceAppState(sanitized, { triggerSync: true });
      closeBackupModal();
      showToast('Khôi phục toàn bộ dữ liệu thành công!', '🎉');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File sao lưu không hợp lệ!', '⚠️');
    } finally {
      if (input) input.value = '';
    }
  };
  reader.onerror = () => {
    showToast('Không thể đọc file từ thiết bị!', '❌');
    if (input) input.value = '';
  };
  reader.readAsText(file);
}
