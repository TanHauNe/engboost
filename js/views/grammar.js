// @ts-check
/**
 * Tab 3: Grammar & Common Vietnamese-to-English Mistakes View.
 */
(function initGrammarView(root) {
  'use strict';

  let grammarSubTab = 'mistakes';

  function setGrammarSubTab(sub) {
    grammarSubTab = sub === 'core' ? 'core' : 'mistakes';
    renderGrammarSection();
  }

  function deleteCustomMistake(id) {
    const app = root.EngBoostApp;
    const state = app.getState();
    state.customMistakes = state.customMistakes.filter(m => m.id !== id);
    app.saveState(true, true);
    renderGrammarSection();
    root.EngBoostUI.showToast('Đã xóa lỗi sai vừa nhập!', '🗑️');
  }

  function deleteCustomGrammar(id) {
    const app = root.EngBoostApp;
    const state = app.getState();
    state.customGrammar = state.customGrammar.filter(g => g.id !== id);
    app.saveState(true, true);
    renderGrammarSection();
    root.EngBoostUI.showToast('Đã xóa mục ngữ pháp vừa nhập!', '🗑️');
  }

  function renderGrammarSection() {
    const U = root.EngBoostUtils;
    const S = root.EngBoostState;
    const state = root.EngBoostApp.getState();

    const allMistakes = S.getAllMistakes(state);
    const allGrammar = S.getAllGrammar(state);

    const mcEl = document.getElementById('gsub-mistakes-count');
    const gcEl = document.getElementById('gsub-grammar-count');
    if (mcEl) mcEl.textContent = String(allMistakes.length);
    if (gcEl) gcEl.textContent = String(allGrammar.length);

    document.querySelectorAll('.grammar-sub-btn').forEach(btn => {
      if (!(btn instanceof HTMLElement)) return;
      const active = btn.dataset.gsub === grammarSubTab;
      btn.setAttribute('aria-pressed', String(active));
      btn.className = active
        ? 'grammar-sub-btn eb-btn-touch px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 text-white shadow-sm transition'
        : 'grammar-sub-btn eb-btn-touch px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition';
    });

    const container = document.getElementById('grammar-content');
    if (!container) return;

    if (grammarSubTab === 'mistakes') {
      container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${allMistakes.map((m, i) => {
            const isCustom = Boolean(m.id);
            return `
              <article class="eb-card border ${isCustom ? 'border-indigo-300 dark:border-indigo-800' : 'border-slate-200/80 dark:border-slate-800'} p-4 sm:p-5 flex flex-col justify-between">
                <div>
                  <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div class="flex items-center gap-2">
                      <span class="text-xs font-bold text-slate-500 dark:text-slate-400">Lỗi #${i + 1}</span>
                      ${isCustom ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">✨ Mới thêm</span>' : ''}
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button type="button" onclick="speakText('${U.escapeAttr(m.right)}')" class="eb-btn-touch inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition">🔊 Nghe câu đúng</button>
                      ${isCustom ? `<button type="button" onclick="deleteCustomMistake('${U.escapeAttr(m.id)}')" class="w-9 h-9 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600 flex items-center justify-center text-xs transition" aria-label="Xóa lỗi sai này" title="Xóa">🗑️</button>` : ''}
                    </div>
                  </div>
                  <div class="space-y-2 mb-3">
                    <div class="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900 text-sm">
                      <span class="shrink-0" aria-hidden="true">❌</span>
                      <span class="text-rose-800 dark:text-rose-300 line-through font-medium eb-break-safe">${U.escapeHtml(m.wrong)}</span>
                    </div>
                    <div class="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900 text-sm">
                      <span class="shrink-0" aria-hidden="true">✅</span>
                      <span class="text-emerald-900 dark:text-emerald-200 font-bold eb-break-safe">${U.escapeHtml(m.right)}</span>
                    </div>
                  </div>
                </div>
                <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 eb-break-safe">💡 ${U.escapeHtml(m.tip || m.reason || '')}</p>
              </article>
            `;
          }).join('')}
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${allGrammar.map(g => {
            const isCustom = Boolean(g.id);
            const rulesHtml = (g.rules || []).map(r => {
              if (typeof r === 'string') {
                return `<li class="text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/70 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 eb-break-safe">• ${U.escapeHtml(r)}</li>`;
              }
              return `<li class="text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/70 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 eb-break-safe">
                <strong class="text-indigo-700 dark:text-indigo-300">${U.escapeHtml(r.pattern || '')}</strong>${r.explanation ? `: ${U.escapeHtml(r.explanation)}` : ''}
                ${r.example ? `<div class="italic text-slate-500 dark:text-slate-400 mt-0.5">"${U.escapeHtml(r.example)}"</div>` : ''}
              </li>`;
            }).join('');
            return `
              <article class="eb-card border ${isCustom ? 'border-indigo-300 dark:border-indigo-800' : 'border-slate-200/80 dark:border-slate-800'} p-4 sm:p-5 flex flex-col justify-between">
                <div>
                  <div class="flex items-start justify-between gap-2 mb-1.5">
                    <div class="min-w-0">
                      ${isCustom ? `<div class="flex flex-wrap items-center gap-1.5 mb-1"><span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">✨ Mới thêm</span>${g.tag ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${U.escapeHtml(g.tag)}</span>` : ''}</div>` : ''}
                      <h3 class="text-base font-extrabold eb-break-safe">${U.escapeHtml(g.title)}</h3>
                    </div>
                    ${isCustom ? `<button type="button" onclick="deleteCustomGrammar('${U.escapeAttr(g.id)}')" class="w-9 h-9 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600 flex items-center justify-center text-xs transition shrink-0" aria-label="Xóa mục ngữ pháp này" title="Xóa">🗑️</button>` : ''}
                  </div>
                  <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-3 eb-break-safe">${U.escapeHtml(g.desc || g.summary || '')}</p>
                  <ul class="space-y-2 mb-4">${rulesHtml}</ul>
                </div>
                ${g.example ? `
                  <div class="bg-indigo-50/70 dark:bg-indigo-950/40 rounded-xl p-3 flex items-start justify-between gap-2">
                    <p class="text-xs sm:text-sm font-medium text-indigo-950 dark:text-indigo-200 italic eb-break-safe">"${U.escapeHtml(g.example)}"</p>
                    <button type="button" onclick="speakText('${U.escapeAttr(g.example)}')" class="shrink-0 w-9 h-9 rounded-lg bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shadow-xs" aria-label="Nghe câu ví dụ ngữ pháp" title="Nghe ví dụ">🔊</button>
                  </div>
                ` : (g.tip ? `<div class="bg-amber-50/80 dark:bg-amber-950/30 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-200 eb-break-safe">💡 ${U.escapeHtml(g.tip)}</div>` : '')}
              </article>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  root.EngBoostGrammarView = {
    setGrammarSubTab,
    deleteCustomMistake,
    deleteCustomGrammar,
    renderGrammarSection
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
