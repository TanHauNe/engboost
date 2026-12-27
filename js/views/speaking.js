// @ts-check
/**
 * Tab 5: Speaking Studio (10 Personalized Practical Cards + 60s/90s Timers).
 * - Proper DOM update on resetSpeakingTimer
 * - Non-destructive keyword toggle (preserves <details> open state and running timers)
 * - Clean interval cleanup when switching tabs
 */
(function initSpeakingView(root) {
  'use strict';

  /** @type {Record<string, { duration: number, seconds: number, running: boolean, interval: number | null }>} */
  const speakingTimers = {};

  /** @type {Record<string, boolean>} */
  const speakingChecked = {};

  function stopAllSpeakingTimers() {
    Object.values(speakingTimers).forEach(t => {
      if (t && t.interval !== null) {
        clearInterval(t.interval);
        t.interval = null;
      }
      if (t) t.running = false;
    });
  }

  function renderSpeakingSection() {
    const container = document.getElementById('speaking-list');
    if (!container) return;
    const U = root.EngBoostUtils;
    const cards = root.EngBoostData.SPEAKING_CARDS;
    const speechRate = root.EngBoostApp.getState().speechRate || 1.0;

    container.innerHTML = cards.map((card, idx) => {
      const t = speakingTimers[card.id] || { duration: 60, seconds: 60, running: false, interval: null };
      return `
        <article class="eb-card border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
          <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 mb-1">
                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">${U.escapeHtml(card.tag)}</span>
                <span class="text-xs text-slate-400 font-semibold">#${idx + 1}</span>
              </div>
              <h3 class="text-base sm:text-lg font-extrabold leading-snug eb-break-safe">${U.escapeHtml(card.en)}</h3>
              <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">${U.escapeHtml(card.vi)}</p>
            </div>

            <div class="flex items-center gap-1.5 shrink-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 self-start">
              <button type="button" id="dur-60-${card.id}" onclick="setSpeakingDuration('${U.escapeAttr(card.id)}', 60)" class="px-2 py-1 rounded text-[11px] font-bold transition ${t.duration === 60 ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'}">60s</button>
              <button type="button" id="dur-90-${card.id}" onclick="setSpeakingDuration('${U.escapeAttr(card.id)}', 90)" class="px-2 py-1 rounded text-[11px] font-bold transition ${t.duration === 90 ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'}">90s</button>
              <span id="timer-display-${card.id}" class="font-mono text-sm font-extrabold w-10 text-center ${t.seconds <= 10 ? 'text-rose-600' : ''}">${t.seconds}s</span>
              <button type="button" onclick="toggleSpeakingTimer('${U.escapeAttr(card.id)}')" id="timer-btn-${card.id}" class="eb-btn-touch px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition">${t.running ? 'Dừng' : 'Bắt đầu'}</button>
              <button type="button" onclick="resetSpeakingTimer('${U.escapeAttr(card.id)}')" class="eb-btn-touch px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-xs font-semibold transition" aria-label="Đặt lại đồng hồ chủ đề #${idx + 1}" title="Đặt lại">↻</button>
            </div>
          </div>

          <div class="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 mb-3.5">
            <div class="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">📝 Ý chính gợi nhớ (tự triển khai bằng lời của bạn):</div>
            <ul class="space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              ${card.bullets.map(b => `<li class="eb-break-safe">• ${U.escapeHtml(b)}</li>`).join('')}
            </ul>
          </div>

          <div class="mb-4">
            <div class="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Từ khóa mục tiêu (tick khi bạn nói được):</div>
            <div class="flex flex-wrap gap-2">
              ${card.keywords.map((kw, kIdx) => {
                const key = `${card.id}_${kIdx}`;
                const checked = Boolean(speakingChecked[key]);
                return `
                  <button type="button" id="sp-kw-${key}" onclick="toggleSpeakingKeyword('${U.escapeAttr(key)}')" aria-pressed="${checked}" class="eb-btn-touch inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${checked ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-400 text-emerald-700 dark:text-emerald-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400'}">
                    <span class="kw-icon" aria-hidden="true">${checked ? '✅' : '○'}</span><span>${U.escapeHtml(kw)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <details class="group rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 overflow-hidden">
            <summary class="flex items-center justify-between px-4 py-3 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer select-none">
              <span>📖 Xem bài mẫu tham khảo</span>
              <span class="text-xs text-slate-400 group-open:rotate-180 transition-transform" aria-hidden="true">▼</span>
            </summary>
            <div class="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-slate-700">
              <p class="text-sm text-slate-700 dark:text-slate-200 leading-relaxed mb-3 eb-break-safe">"${U.escapeHtml(card.sample)}"</p>
              <button type="button" onclick="speakText('${U.escapeAttr(card.sample)}')" class="eb-btn-touch inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition">
                🔊 Nghe bài mẫu (${speechRate}x)
              </button>
            </div>
          </details>
        </article>
      `;
    }).join('');
  }

  function toggleSpeakingKeyword(key) {
    const next = !speakingChecked[key];
    speakingChecked[key] = next;
    const btn = document.getElementById(`sp-kw-${key}`);
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(next));
    btn.className = `eb-btn-touch inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${next ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-400 text-emerald-700 dark:text-emerald-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400'}`;
    const iconEl = btn.querySelector('.kw-icon');
    if (iconEl) iconEl.textContent = next ? '✅' : '○';
  }

  function updateTimerDisplay(id, seconds, duration, running) {
    const disp = document.getElementById(`timer-display-${id}`);
    const btn = document.getElementById(`timer-btn-${id}`);
    const b60 = document.getElementById(`dur-60-${id}`);
    const b90 = document.getElementById(`dur-90-${id}`);
    if (disp) {
      disp.textContent = `${seconds}s`;
      disp.className = `font-mono text-sm font-extrabold w-10 text-center ${seconds <= 10 ? 'text-rose-600' : ''}`;
    }
    if (btn) btn.textContent = running ? 'Dừng' : 'Bắt đầu';
    if (b60) b60.className = `px-2 py-1 rounded text-[11px] font-bold transition ${duration === 60 ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'}`;
    if (b90) b90.className = `px-2 py-1 rounded text-[11px] font-bold transition ${duration === 90 ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'}`;
  }

  function setSpeakingDuration(id, sec) {
    if (speakingTimers[id]?.interval !== null && speakingTimers[id]?.interval !== undefined) {
      clearInterval(speakingTimers[id].interval);
    }
    speakingTimers[id] = { duration: sec, seconds: sec, running: false, interval: null };
    updateTimerDisplay(id, sec, sec, false);
  }

  function toggleSpeakingTimer(id) {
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
        updateTimerDisplay(id, 0, t.duration, false);
        root.EngBoostSpeech.playChime('step');
        root.EngBoostUI.showToast(`Hết ${t.duration} giây luyện nói! Làm tốt lắm!`, '⏱️');
      } else {
        updateTimerDisplay(id, t.seconds, t.duration, true);
      }
    }, 1000);
  }

  function resetSpeakingTimer(id) {
    const dur = speakingTimers[id]?.duration || 60;
    if (speakingTimers[id]?.interval !== null && speakingTimers[id]?.interval !== undefined) {
      clearInterval(speakingTimers[id].interval);
    }
    speakingTimers[id] = { duration: dur, seconds: dur, running: false, interval: null };
    updateTimerDisplay(id, dur, dur, false);
  }

  root.EngBoostSpeakingView = {
    stopAllSpeakingTimers,
    renderSpeakingSection,
    toggleSpeakingKeyword,
    setSpeakingDuration,
    toggleSpeakingTimer,
    resetSpeakingTimer
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
