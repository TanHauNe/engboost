import { EmptyState } from '../../components/ui';
import { getAllGrammar, getAllMistakes } from '../../core/state-ops';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml } from '../../utils/helpers';

let grammarSubTab: 'mistakes' | 'core' = 'mistakes';

export function setGrammarSubTab(sub: 'mistakes' | 'core'): void {
  grammarSubTab = sub === 'core' ? 'core' : 'mistakes';
  renderGrammarSection();
}

export function deleteCustomMistake(id: string): void {
  const run = (): void => {
    void appStore.getState().performOptimisticMutation({
      actionKey: `delete-mistake:${id}`,
      operation: 'delete',
      entity: 'mistake',
      entityId: id,
      payload: {},
      applyOptimistic: (draft) => {
        draft.customMistakes = draft.customMistakes.filter((m) => m.id !== id);
      },
      successToast: { message: 'Đã xóa lỗi sai!', icon: '🗑️' },
      onRetry: run
    });
  };
  run();
  renderGrammarSection();
}

export function deleteCustomGrammar(id: string): void {
  const run = (): void => {
    void appStore.getState().performOptimisticMutation({
      actionKey: `delete-grammar:${id}`,
      operation: 'delete',
      entity: 'grammar',
      entityId: id,
      payload: {},
      applyOptimistic: (draft) => {
        draft.customGrammar = draft.customGrammar.filter((g) => g.id !== id);
      },
      successToast: { message: 'Đã xóa mục ngữ pháp!', icon: '🗑️' },
      onRetry: run
    });
  };
  run();
  renderGrammarSection();
}

export function renderGrammarSection(): void {
  const { appState } = appStore.getState();
  const allMistakes = getAllMistakes(appState);
  const allGrammar = getAllGrammar(appState);

  const mcEl = document.getElementById('gsub-mistakes-count');
  const gcEl = document.getElementById('gsub-grammar-count');
  if (mcEl) mcEl.textContent = String(allMistakes.length);
  if (gcEl) gcEl.textContent = String(allGrammar.length);

  document.querySelectorAll<HTMLElement>('.grammar-sub-btn').forEach((btn) => {
    const active = btn.dataset.gsub === grammarSubTab;
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? 'grammar-sub-btn ui-btn ui-btn-primary ui-btn-md'
      : 'grammar-sub-btn ui-btn ui-btn-secondary ui-btn-md';
  });

  const container = document.getElementById('grammar-content');
  if (!container) return;

  if (grammarSubTab === 'mistakes') {
    if (allMistakes.length === 0) {
      container.innerHTML = EmptyState({
        emoji: '🚨',
        title: 'Chưa có lỗi sai nào trong tài khoản này',
        description: 'Nạp lỗi sai từ buổi học Gemini hoặc nạp bộ 16 lỗi Việt → Anh có sẵn.',
        actions: [
          { label: 'Nạp từ Gemini', icon: 'sparkles', variant: 'primary', size: 'md', onClickAttr: 'openGeminiModal()' },
          { label: 'Nạp bộ dữ liệu mẫu', icon: 'download', variant: 'secondary', size: 'md', onClickAttr: 'handleImportPersonalPack()' }
        ]
      });
      return;
    }
    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${allMistakes
          .map((m, i) => {
            const isCustom = Boolean(m.id);
            const isUserAdded = Boolean(m.id && !m.id.startsWith('base_m_'));
            return `
            <article class="eb-card border ${isUserAdded ? 'border-indigo-300 dark:border-indigo-800' : 'border-slate-200/80 dark:border-slate-800'} p-4 sm:p-5 flex flex-col justify-between">
              <div>
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div class="flex items-center gap-2">
                    <span class="eb-badge eb-badge-sm eb-badge-neutral">Lỗi #${i + 1}</span>
                    ${isUserAdded ? '<span class="eb-badge eb-badge-sm eb-badge-brand">✨ Mới thêm</span>' : ''}
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="speakText('${escapeAttr(m.right)}')" class="eb-btn-touch inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition">🔊 Nghe câu đúng</button>
                    ${isCustom && m.id ? `<button type="button" onclick="deleteCustomMistake('${escapeAttr(m.id)}')" class="w-9 h-9 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600 flex items-center justify-center text-xs transition" aria-label="Xóa lỗi sai này" title="Xóa">🗑️</button>` : ''}
                  </div>
                </div>
                <div class="space-y-2 mb-3">
                  <div class="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900 text-sm">
                    <span class="shrink-0" aria-hidden="true">❌</span>
                    <span class="text-rose-800 dark:text-rose-300 line-through font-medium eb-break-safe">${escapeHtml(m.wrong)}</span>
                  </div>
                  <div class="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900 text-sm">
                    <span class="shrink-0" aria-hidden="true">✅</span>
                    <span class="text-emerald-900 dark:text-emerald-200 font-bold eb-break-safe">${escapeHtml(m.right)}</span>
                  </div>
                </div>
              </div>
              <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 eb-break-safe">💡 ${escapeHtml(m.tip || m.reason || '')}</p>
            </article>
          `;
          })
          .join('')}
      </div>
    `;
  } else {
    if (allGrammar.length === 0) {
      container.innerHTML = EmptyState({
        emoji: '💡',
        title: 'Chưa có điểm ngữ pháp nào trong tài khoản này',
        description: 'Nạp điểm ngữ pháp từ Gemini hoặc nạp bộ 6 chủ điểm cốt lõi có sẵn.',
        actions: [
          { label: 'Nạp từ Gemini', icon: 'sparkles', variant: 'primary', size: 'md', onClickAttr: 'openGeminiModal()' },
          { label: 'Nạp bộ dữ liệu mẫu', icon: 'download', variant: 'secondary', size: 'md', onClickAttr: 'handleImportPersonalPack()' }
        ]
      });
      return;
    }
    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${allGrammar
          .map((g) => {
            const isCustom = Boolean(g.id);
            const isUserAdded = Boolean(g.id && !g.id.startsWith('base_g_'));
            const rulesHtml = (g.rules || [])
              .map((r) => {
                if (typeof r === 'string') {
                  return `<li class="text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/70 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 eb-break-safe">• ${escapeHtml(r)}</li>`;
                }
                return `<li class="text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/70 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 eb-break-safe">
                  <strong class="text-indigo-700 dark:text-indigo-300">${escapeHtml(r.pattern)}</strong>${r.explanation ? `: ${escapeHtml(r.explanation)}` : ''}
                  ${r.example ? `<div class="italic text-slate-500 dark:text-slate-400 mt-0.5">"${escapeHtml(r.example)}"</div>` : ''}
                </li>`;
              })
              .join('');
            return `
            <article class="eb-card border ${isUserAdded ? 'border-indigo-300 dark:border-indigo-800' : 'border-slate-200/80 dark:border-slate-800'} p-4 sm:p-5 flex flex-col justify-between">
              <div>
                <div class="flex items-start justify-between gap-2 mb-1.5">
                  <div class="min-w-0">
                    ${isUserAdded ? `<div class="flex flex-wrap items-center gap-1.5 mb-1.5"><span class="eb-badge eb-badge-sm eb-badge-brand">✨ Mới thêm</span>${g.tag ? `<span class="eb-badge eb-badge-sm eb-badge-neutral">${escapeHtml(g.tag)}</span>` : ''}</div>` : ''}
                    <h3 class="text-base font-extrabold eb-break-safe">${escapeHtml(g.title)}</h3>
                  </div>
                  ${isCustom && g.id ? `<button type="button" onclick="deleteCustomGrammar('${escapeAttr(g.id)}')" class="w-9 h-9 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600 flex items-center justify-center text-xs transition shrink-0" aria-label="Xóa mục ngữ pháp này" title="Xóa">🗑️</button>` : ''}
                </div>
                <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-3 eb-break-safe">${escapeHtml(g.desc || g.summary || '')}</p>
                <ul class="space-y-2 mb-4">${rulesHtml}</ul>
              </div>
              ${
                g.example
                  ? `
                <div class="bg-indigo-50/70 dark:bg-indigo-950/40 rounded-xl p-3 flex items-start justify-between gap-2">
                  <p class="text-xs sm:text-sm font-medium text-indigo-950 dark:text-indigo-200 italic eb-break-safe">"${escapeHtml(g.example)}"</p>
                  <button type="button" onclick="speakText('${escapeAttr(g.example)}')" class="shrink-0 w-9 h-9 rounded-lg bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shadow-xs" aria-label="Nghe câu ví dụ ngữ pháp" title="Nghe ví dụ">🔊</button>
                </div>
              `
                  : g.tip
                    ? `<div class="bg-amber-50/80 dark:bg-amber-950/30 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-200 eb-break-safe">💡 ${escapeHtml(g.tip)}</div>`
                    : ''
              }
            </article>
          `;
          })
          .join('')}
      </div>
    `;
  }
}
