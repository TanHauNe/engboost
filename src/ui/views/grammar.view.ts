import { EmptyState } from '../../components/ui';
import { getAllGrammar, getAllMistakes } from '../../core/state-ops';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml } from '../../utils/helpers';
import { iconSvg } from '../../utils/icons';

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
      successToast: { message: 'Đã xóa lỗi sai!', icon: 'trash2' },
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
      successToast: { message: 'Đã xóa mục ngữ pháp!', icon: 'trash2' },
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
        icon: 'alertTriangle',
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
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        ${allMistakes
          .map((m, i) => {
            const isCustom = Boolean(m.id);
            const isUserAdded = Boolean(m.id && !m.id.startsWith('base_m_'));
            const numLabel = `LỖI #${String(i + 1).padStart(2, '0')}`;
            return `
            <article class="ui-card ${isUserAdded ? 'border-[var(--accent-brand-border)]' : ''} p-4 sm:p-5 flex flex-col justify-between h-full">
              <div>
                <div class="flex items-center justify-between gap-2 mb-3.5">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="eb-badge eb-badge-sm eb-badge-neutral num tracking-wide uppercase">${numLabel}</span>
                    ${isUserAdded ? '<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-brand-soft)] text-[var(--accent-brand-text)]">Mới</span>' : ''}
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="speakText('${escapeAttr(m.right)}')" class="ui-btn ui-btn-secondary ui-btn-sm text-[var(--semantic-success-text)]">
                      ${iconSvg('volume2', 'w-3.5 h-3.5 shrink-0')}
                      <span>Nghe câu đúng</span>
                    </button>
                    ${
                      isCustom && m.id
                        ? `<button type="button" onclick="deleteCustomMistake('${escapeAttr(m.id)}')" class="ui-btn ui-btn-ghost ui-btn-icon ui-btn-sm text-[var(--text-muted)] hover:text-rose-500" aria-label="Xóa lỗi sai ${numLabel}" title="Xóa">${iconSvg('trash2', 'w-3.5 h-3.5')}</button>`
                        : ''
                    }
                  </div>
                </div>

                <div class="space-y-2 mb-3.5">
                  <div class="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-[var(--semantic-danger-soft)]/70 border border-[var(--semantic-danger-border)]/70 text-[13px]">
                    <span class="shrink-0 mt-0.5 text-[var(--semantic-danger-text)] opacity-85" aria-hidden="true">${iconSvg('xCircle', 'w-4 h-4')}</span>
                    <span class="text-[var(--semantic-danger-text)]/90 line-through decoration-rose-500/60 font-medium leading-relaxed eb-break-safe">${escapeHtml(m.wrong)}</span>
                  </div>
                  <div class="flex items-start gap-2.5 px-3 py-3 rounded-xl bg-[var(--semantic-success-soft)] border border-[var(--semantic-success-border)] text-sm">
                    <span class="shrink-0 mt-0.5 text-[var(--semantic-success-text)]" aria-hidden="true">${iconSvg('checkCircle2', 'w-4 h-4')}</span>
                    <span class="text-[var(--text-primary)] font-semibold leading-relaxed eb-break-safe">${escapeHtml(m.right)}</span>
                  </div>
                </div>
              </div>

              ${
                m.tip || m.reason
                  ? `
                <div class="mt-auto pt-3 border-t border-[var(--border-hairline)] flex items-start gap-2 text-xs leading-relaxed text-[var(--text-secondary)] eb-break-safe">
                  <span class="shrink-0 mt-0.5 text-[var(--accent-brand-text)]">${iconSvg('lightbulb', 'w-3.5 h-3.5')}</span>
                  <span>${escapeHtml(m.tip || m.reason || '')}</span>
                </div>
              `
                  : ''
              }
            </article>
          `;
          })
          .join('')}
      </div>
    `;
  } else {
    if (allGrammar.length === 0) {
      container.innerHTML = EmptyState({
        icon: 'lightbulb',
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
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        ${allGrammar
          .map((g) => {
            const isCustom = Boolean(g.id);
            const isUserAdded = Boolean(g.id && !g.id.startsWith('base_g_'));
            const rulesHtml = (g.rules || [])
              .map((r) => {
                if (typeof r === 'string') {
                  return `<li class="text-xs sm:text-[13px] leading-relaxed bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] rounded-xl px-3 py-2 text-[var(--text-primary)] eb-break-safe">• ${escapeHtml(r)}</li>`;
                }
                return `<li class="text-xs sm:text-[13px] leading-relaxed bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] rounded-xl px-3 py-2 text-[var(--text-primary)] eb-break-safe">
                  <strong class="text-[var(--accent-brand-text)]">${escapeHtml(r.pattern)}</strong>${r.explanation ? `: ${escapeHtml(r.explanation)}` : ''}
                  ${r.example ? `<div class="italic text-[var(--text-muted)] mt-0.5">"${escapeHtml(r.example)}"</div>` : ''}
                </li>`;
              })
              .join('');
            return `
            <article class="ui-card ${isUserAdded ? 'border-[var(--accent-brand-border)]' : ''} p-4 sm:p-5 flex flex-col justify-between h-full">
              <div>
                <div class="flex items-start justify-between gap-2 mb-1.5">
                  <div class="min-w-0">
                    ${
                      isUserAdded
                        ? `<div class="flex flex-wrap items-center gap-1.5 mb-1.5"><span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-brand-soft)] text-[var(--accent-brand-text)]">Mới</span>${g.tag ? `<span class="eb-badge eb-badge-sm eb-badge-neutral">${escapeHtml(g.tag)}</span>` : ''}</div>`
                        : ''
                    }
                    <h3 class="type-h3 eb-break-safe">${escapeHtml(g.title)}</h3>
                  </div>
                  ${
                    isCustom && g.id
                      ? `<button type="button" onclick="deleteCustomGrammar('${escapeAttr(g.id)}')" class="ui-btn ui-btn-ghost ui-btn-icon ui-btn-sm text-[var(--text-muted)] hover:text-rose-500 shrink-0" aria-label="Xóa mục ngữ pháp ${escapeAttr(g.title)}" title="Xóa">${iconSvg('trash2', 'w-3.5 h-3.5')}</button>`
                      : ''
                  }
                </div>
                <p class="text-xs sm:text-sm text-[var(--text-secondary)] mb-3.5 leading-relaxed eb-break-safe">${escapeHtml(g.desc || g.summary || '')}</p>
                <ul class="space-y-2 mb-4">${rulesHtml}</ul>
              </div>
              ${
                g.example
                  ? `
                <div class="mt-auto border-l-2 border-[var(--accent-brand)] pl-3 py-1 flex items-start justify-between gap-2">
                  <p class="text-xs sm:text-sm font-medium text-[var(--text-secondary)] italic eb-break-safe">"${escapeHtml(g.example)}"</p>
                  <button type="button" onclick="speakText('${escapeAttr(g.example)}')" class="ui-btn ui-btn-ghost ui-btn-icon ui-btn-sm text-[var(--accent-brand)] shrink-0" aria-label="Nghe câu ví dụ ngữ pháp" title="Nghe ví dụ">${iconSvg('volume2', 'w-4 h-4')}</button>
                </div>
              `
                  : g.tip
                    ? `<div class="mt-auto pt-3 border-t border-[var(--border-hairline)] flex items-start gap-2 text-xs text-[var(--text-secondary)] eb-break-safe"><span class="shrink-0 mt-0.5 text-[var(--accent-brand-text)]">${iconSvg('lightbulb', 'w-3.5 h-3.5')}</span><span>${escapeHtml(g.tip)}</span></div>`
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
