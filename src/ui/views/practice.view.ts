import { getAllCategories, getAllSpotFixQuestions, getAllVocab } from '../../core/state-ops';
import { GAP_FILL_DIALOGUE, GAP_FILL_PRACTICAL } from '../../data/curriculum';
import type { BestScores, VocabItem } from '../../schemas/app.schema';
import { speakText as speakRaw } from '../../services/speech.service';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml, pickBetterScoreLabel, shuffleArray } from '../../utils/helpers';
import { showToast } from '../ui-kit';

type QuizMode = 'spotFix' | 'gapFill' | 'reflex';
type ReflexMode = 'en2vi' | 'vi2en' | 'listen';

interface SpotFixState {
  idx: number;
  score: number;
  answered: boolean;
  selected: number | null;
  finished: boolean;
}

interface GapFillState {
  dialogue: Record<number, string>;
  practical: Record<number, string>;
  checkedD: boolean;
  checkedP: boolean;
}

interface ReflexQuestion {
  word: VocabItem;
  options: VocabItem[];
}

interface ReflexState {
  category: string;
  mode: ReflexMode;
  questions: ReflexQuestion[];
  idx: number;
  score: number;
  answered: boolean;
  selected: number | null;
  finished: boolean;
  results: Array<{ word: VocabItem; correct: boolean }>;
}

let quizMode: QuizMode = 'spotFix';
let sfState: SpotFixState = { idx: 0, score: 0, answered: false, selected: null, finished: false };
let gfState: GapFillState = { dialogue: {}, practical: {}, checkedD: false, checkedP: false };
let rxState: ReflexState = {
  category: 'Tất cả',
  mode: 'en2vi',
  questions: [],
  idx: 0,
  score: 0,
  answered: false,
  selected: null,
  finished: false,
  results: []
};

export function resetPracticeRuntime(): void {
  sfState = { idx: 0, score: 0, answered: false, selected: null, finished: false };
  gfState = { dialogue: {}, practical: {}, checkedD: false, checkedP: false };
  rxState = {
    category: 'Tất cả',
    mode: 'en2vi',
    questions: [],
    idx: 0,
    score: 0,
    answered: false,
    selected: null,
    finished: false,
    results: []
  };
}

export function setQuizMode(mode: QuizMode): void {
  quizMode = mode;
  if (quizMode === 'reflex' && rxState.questions.length === 0) {
    startReflexQuiz();
  }
  renderQuizSection();
}

function recordQuizSession(right: number, total: number, modeKey: keyof BestScores, label: string): void {
  appStore.getState().updateAppState(
    (draft) => {
      draft.quizSessions = (draft.quizSessions || 0) + 1;
      draft.quizTotalRight = (draft.quizTotalRight || 0) + right;
      draft.quizTotalQ = (draft.quizTotalQ || 0) + total;
      draft.bestScores[modeKey] = pickBetterScoreLabel(draft.bestScores[modeKey], label);
    },
    { triggerSync: true }
  );
}

export function renderQuizSection(): void {
  const { appState } = appStore.getState();

  const sfDesc = document.getElementById('quiz-spotfix-desc');
  if (sfDesc) {
    sfDesc.textContent = `${getAllSpotFixQuestions(appState).length} câu trắc nghiệm lỗi Việt–Anh`;
  }

  document.querySelectorAll<HTMLElement>('.quiz-mode-btn').forEach((btn) => {
    const active = btn.dataset.qmode === quizMode;
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? 'quiz-mode-btn text-left p-4 rounded-2xl border-2 border-indigo-600 bg-indigo-50/40 dark:bg-indigo-950/30 shadow-xs transition'
      : 'quiz-mode-btn text-left p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition';
  });

  if (quizMode === 'spotFix') renderSpotFix();
  else if (quizMode === 'gapFill') renderGapFill();
  else renderReflexQuiz();
}

function renderSpotFix(): void {
  const ws = document.getElementById('quiz-workspace');
  if (!ws) return;
  const allQs = getAllSpotFixQuestions(appStore.getState().appState);
  if (!allQs.length) {
    ws.innerHTML = `
      <div class="text-center py-8 space-y-3">
        <p class="text-sm text-slate-500">Chưa có câu hỏi sửa lỗi nào trong tài khoản này.</p>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" onclick="openGeminiModal()" class="eb-btn-touch px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">✨ Nạp từ Gemini</button>
          <button type="button" onclick="handleImportPersonalPack()" class="eb-btn-touch px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">📦 Nạp bộ dữ liệu mẫu</button>
        </div>
      </div>
    `;
    return;
  }

  if (sfState.finished) {
    const pct = Math.round((sfState.score / allQs.length) * 100);
    ws.innerHTML = `
      <div class="text-center py-8 max-w-md mx-auto">
        <div class="text-5xl mb-3" aria-hidden="true">${pct >= 80 ? '🏆' : '💪'}</div>
        <h3 class="text-xl font-extrabold mb-1">Hoàn thành Sửa lỗi thực chiến!</h3>
        <p class="text-sm text-slate-600 dark:text-slate-300 mb-5">Bạn đúng <strong class="text-emerald-600">${sfState.score} / ${allQs.length}</strong> câu (${pct}%).</p>
        <button type="button" onclick="resetSpotFix()" class="eb-btn-touch px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition">↻ Làm lại bài tập</button>
      </div>
    `;
    return;
  }

  if (sfState.idx >= allQs.length) sfState.idx = 0;
  const q = allQs[sfState.idx];
  ws.innerHTML = `
    <div class="max-w-2xl mx-auto">
      <div class="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
        <span>Câu ${sfState.idx + 1} / ${allQs.length}</span>
        <span class="text-emerald-600 dark:text-emerald-400">Điểm: ${sfState.score}</span>
      </div>
      <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-5">
        <div class="h-full bg-indigo-600 transition-all" style="width: ${((sfState.idx + 1) / allQs.length) * 100}%"></div>
      </div>

      <div class="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 mb-4">
        <div class="text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400 mb-1">Câu hay nói nhầm:</div>
        <div class="text-sm sm:text-base font-bold text-rose-900 dark:text-rose-200 eb-break-safe">"${escapeHtml(q.wrong)}"</div>
      </div>

      <p class="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">Chọn cách sửa tự nhiên nhất:</p>
      <div class="space-y-2.5 mb-5">
        ${q.options
          .map((opt, idx) => {
            let cls = 'eb-btn-touch w-full text-left p-4 rounded-xl border text-sm font-medium transition eb-break-safe ';
            if (!sfState.answered) {
              cls += 'border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800 cursor-pointer';
            } else if (idx === q.answer) {
              cls += 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold';
            } else if (idx === sfState.selected && idx !== q.answer) {
              cls += 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300';
            } else {
              cls += 'border-slate-200 dark:border-slate-800 opacity-50';
            }
            return `
            <button type="button" ${sfState.answered ? 'disabled' : ''} onclick="answerSpotFix(${idx})" class="${cls}">
              <div class="flex items-center justify-between gap-2">
                <span>${escapeHtml(opt)}</span>
                ${sfState.answered && idx === q.answer ? '<span aria-hidden="true">✅</span>' : ''}
                ${sfState.answered && idx === sfState.selected && idx !== q.answer ? '<span aria-hidden="true">❌</span>' : ''}
              </div>
            </button>
          `;
          })
          .join('')}
      </div>

      ${
        sfState.answered
          ? `
        <div class="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-sm mb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 animate-fade-in">
          <div class="eb-break-safe"><strong>💡 Giải thích:</strong> ${escapeHtml(q.explain)}</div>
          <button type="button" onclick="speakText('${escapeAttr(q.options[q.answer])}')" class="eb-btn-touch shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 text-xs font-bold shadow-xs">🔊 Nghe</button>
        </div>
        <div class="flex justify-end">
          <button type="button" onclick="nextSpotFix()" class="eb-btn-touch px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
            ${sfState.idx + 1 === allQs.length ? 'Xem kết quả →' : 'Câu tiếp theo →'}
          </button>
        </div>
      `
          : ''
      }
    </div>
  `;
}

export function answerSpotFix(idx: number): void {
  if (sfState.answered) return;
  const allQs = getAllSpotFixQuestions(appStore.getState().appState);
  if (!allQs[sfState.idx]) return;
  sfState.answered = true;
  sfState.selected = idx;
  if (idx === allQs[sfState.idx].answer) sfState.score++;
  renderSpotFix();
}

export function nextSpotFix(): void {
  const allQs = getAllSpotFixQuestions(appStore.getState().appState);
  if (sfState.idx + 1 >= allQs.length) {
    sfState.finished = true;
    recordQuizSession(sfState.score, allQs.length, 'spotFix', `${sfState.score}/${allQs.length}`);
  } else {
    sfState.idx++;
    sfState.answered = false;
    sfState.selected = null;
  }
  renderSpotFix();
}

export function resetSpotFix(): void {
  sfState = { idx: 0, score: 0, answered: false, selected: null, finished: false };
  renderSpotFix();
}

function renderGapFill(): void {
  const ws = document.getElementById('quiz-workspace');
  if (!ws) return;

  const bankHtml = GAP_FILL_DIALOGUE.wordBank
    .map((w) => `<span class="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-semibold">${escapeHtml(w)}</span>`)
    .join('');

  const dialogueHtml = GAP_FILL_DIALOGUE.items
    .map((item, idx) => {
      const val = gfState.dialogue[idx] || '';
      const ok = gfState.checkedD && val === item.answer;
      const bad = gfState.checkedD && val !== item.answer;
      const selCls = ok
        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold'
        : bad
          ? 'border-rose-400 bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-bold'
          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-semibold';

      return `
        <div class="text-sm leading-relaxed py-1.5">
          <span>${escapeHtml(item.prefix)}</span>
          <select aria-label="Chỗ trống số ${idx + 1}" ${gfState.checkedD ? 'disabled' : ''} onchange="setGapDialogue(${idx}, this.value)" class="inline-block mx-1 my-0.5 px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm ${selCls}">
            <option value="">-- chọn từ --</option>
            ${GAP_FILL_DIALOGUE.wordBank.map((w) => `<option value="${escapeAttr(w)}" ${val === w ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}
          </select>
          <span>${escapeHtml(item.suffix)}</span>
          ${bad ? `<span class="ml-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">(Đúng: ${escapeHtml(item.answer)})</span>` : ''}
        </div>
      `;
    })
    .join('');

  const practicalHtml = GAP_FILL_PRACTICAL.map((item, idx) => {
    const val = gfState.practical[idx] || '';
    const escapedSentence = escapeHtml(item.sentence).replace(
      '___',
      '<span class="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-200 font-bold">_____</span>'
    );
    return `
      <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
        <p class="text-sm font-medium mb-2.5 eb-break-safe">${idx + 1}. ${escapedSentence}</p>
        <div class="flex flex-wrap gap-2">
          ${item.options
            .map((opt) => {
              let cls = 'eb-btn-touch px-3 py-1.5 rounded-lg text-xs font-semibold border transition ';
              if (!gfState.checkedP) {
                cls +=
                  val === opt
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-indigo-400';
              } else if (opt === item.answer) {
                cls += 'bg-emerald-600 text-white border-emerald-600';
              } else if (val === opt) {
                cls += 'bg-rose-500 text-white border-rose-500';
              } else {
                cls += 'bg-white dark:bg-slate-900 opacity-45 border-slate-200 dark:border-slate-700';
              }
              return `<button type="button" ${gfState.checkedP ? 'disabled' : ''} onclick="setGapPractical(${idx}, '${escapeAttr(opt)}')" class="${cls}">${escapeHtml(opt)}</button>`;
            })
            .join('')}
        </div>
        ${gfState.checkedP ? `<p class="text-xs text-slate-600 dark:text-slate-300 mt-2.5 eb-break-safe">💡 ${escapeHtml(item.explain)}</p>` : ''}
      </div>
    `;
  }).join('');

  ws.innerHTML = `
    <div class="space-y-8">
      <div>
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="text-base font-bold">Phần A: Hội thoại Christina &amp; Manosh (${GAP_FILL_DIALOGUE.items.length} chỗ trống)</h3>
          <div class="flex gap-2">
            <button type="button" ${gfState.checkedD ? 'disabled' : ''} onclick="checkGapD()" class="eb-btn-touch px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition">
              ${gfState.checkedD ? '✓ Đã kiểm tra' : 'Kiểm tra Phần A'}
            </button>
            <button type="button" onclick="resetGapD()" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold transition">Làm lại</button>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5 mb-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">${bankHtml}</div>
        <div class="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-1">${dialogueHtml}</div>
      </div>

      <div>
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="text-base font-bold">Phần B: ${GAP_FILL_PRACTICAL.length} câu thực tế Đời sống &amp; Công việc IT</h3>
          <div class="flex gap-2">
            <button type="button" ${gfState.checkedP ? 'disabled' : ''} onclick="checkGapP()" class="eb-btn-touch px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition">
              ${gfState.checkedP ? '✓ Đã kiểm tra' : 'Kiểm tra Phần B'}
            </button>
            <button type="button" onclick="resetGapP()" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold transition">Làm lại</button>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${practicalHtml}</div>
      </div>
    </div>
  `;
}

export function setGapDialogue(idx: number, val: string): void {
  gfState.dialogue[idx] = val;
}

export function setGapPractical(idx: number, val: string): void {
  if (gfState.checkedP) return;
  gfState.practical[idx] = val;
  renderGapFill();
}

export function resetGapD(): void {
  gfState.dialogue = {};
  gfState.checkedD = false;
  renderGapFill();
}

export function resetGapP(): void {
  gfState.practical = {};
  gfState.checkedP = false;
  renderGapFill();
}

export function checkGapD(): void {
  if (gfState.checkedD) return;
  gfState.checkedD = true;
  let score = 0;
  GAP_FILL_DIALOGUE.items.forEach((it, i) => {
    if (gfState.dialogue[i] === it.answer) score++;
  });
  const total = GAP_FILL_DIALOGUE.items.length;
  recordQuizSession(score, total, 'gapFill', `${score}/${total} (A)`);
  showToast(`Phần A: Đúng ${score} / ${total}!`, score >= total - 1 ? '🎉' : '💪');
  renderGapFill();
}

export function checkGapP(): void {
  if (gfState.checkedP) return;
  gfState.checkedP = true;
  let score = 0;
  GAP_FILL_PRACTICAL.forEach((it, i) => {
    if (gfState.practical[i] === it.answer) score++;
  });
  const total = GAP_FILL_PRACTICAL.length;
  recordQuizSession(score, total, 'gapFill', `${score}/${total} (B)`);
  showToast(`Phần B: Đúng ${score} / ${total}!`, score >= total - 2 ? '🎉' : '💪');
  renderGapFill();
}

export function startReflexQuiz(): void {
  const { appState } = appStore.getState();
  const all = getAllVocab(appState);
  let pool = all;
  if (rxState.category === 'Từ chưa thuộc') {
    pool = all.filter((v) => appState.statusMap[v.id] !== 'mastered');
  } else if (rxState.category !== 'Tất cả') {
    pool = all.filter((v) => v.category === rxState.category);
  }
  if (pool.length < 4) pool = all;

  const picked = all.length >= 4 ? shuffleArray(pool).slice(0, Math.min(10, pool.length)) : [];
  rxState.questions = picked.map((word) => {
    const distractors = shuffleArray(all.filter((v) => v.id !== word.id)).slice(0, 3);
    const options = shuffleArray([word, ...distractors]);
    return { word, options };
  });
  rxState.idx = 0;
  rxState.score = 0;
  rxState.answered = false;
  rxState.selected = null;
  rxState.finished = false;
  rxState.results = [];
}

export function setReflexCategory(cat: string): void {
  rxState.category = cat;
  startReflexQuiz();
  renderReflexQuiz();
}

export function setReflexMode(mode: ReflexMode): void {
  rxState.mode = mode;
  startReflexQuiz();
  renderReflexQuiz();
}

export function markReflexWordMastered(wordId: string): void {
  appStore.getState().updateAppState(
    (draft) => {
      draft.statusMap[wordId] = 'mastered';
    },
    { triggerSync: true }
  );
  renderReflexQuiz();
}

export function renderReflexQuiz(): void {
  const ws = document.getElementById('quiz-workspace');
  if (!ws) return;
  const { appState } = appStore.getState();

  const headerControls = `
    <div class="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
      <div class="flex flex-wrap items-center gap-2">
        <select aria-label="Chọn chủ đề phản xạ" onchange="setReflexCategory(this.value)" class="eb-btn-touch px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
          <option value="Tất cả" ${rxState.category === 'Tất cả' ? 'selected' : ''}>Tất cả chủ đề</option>
          <option value="Từ chưa thuộc" ${rxState.category === 'Từ chưa thuộc' ? 'selected' : ''}>Chỉ từ chưa thuộc</option>
          ${getAllCategories(appState).map((c) => `<option value="${escapeAttr(c)}" ${rxState.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
        <select aria-label="Chọn kiểu câu hỏi phản xạ" onchange="setReflexMode(this.value)" class="eb-btn-touch px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
          <option value="en2vi" ${rxState.mode === 'en2vi' ? 'selected' : ''}>Anh → Việt</option>
          <option value="vi2en" ${rxState.mode === 'vi2en' ? 'selected' : ''}>Việt → Anh</option>
          <option value="listen" ${rxState.mode === 'listen' ? 'selected' : ''}>Nghe 🔊 → Chọn nghĩa</option>
        </select>
      </div>
      <button type="button" onclick="startReflexQuiz(); renderReflexQuiz();" class="eb-btn-touch px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold transition">🔀 Bộ 10 câu mới</button>
    </div>
  `;

  if (rxState.finished) {
    const pct = rxState.questions.length > 0 ? Math.round((rxState.score / rxState.questions.length) * 100) : 0;
    ws.innerHTML =
      headerControls +
      `
      <div class="max-w-xl mx-auto">
        <div class="text-center mb-5">
          <div class="text-4xl mb-2" aria-hidden="true">${pct >= 80 ? '⚡' : '💪'}</div>
          <h3 class="text-lg font-extrabold">Kết quả Phản xạ: ${rxState.score} / ${rxState.questions.length} (${pct}%)</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Bạn có thể đánh dấu "Đã thuộc" ngay cho các từ đã nắm chắc bên dưới.</p>
        </div>
        <div class="space-y-2 mb-5">
          ${rxState.results
            .map((r) => {
              const isM = appState.statusMap[r.word.id] === 'mastered';
              return `
              <div class="flex items-center justify-between gap-2 p-3 rounded-xl border ${r.correct ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20'} text-xs sm:text-sm">
                <div class="min-w-0 eb-break-safe">
                  <span class="font-bold">${r.correct ? '✅' : '❌'} ${escapeHtml(r.word.term)}</span>
                  <span class="text-slate-500 dark:text-slate-400"> — ${escapeHtml(r.word.meaning)}</span>
                </div>
                <button type="button" onclick="markReflexWordMastered('${escapeAttr(r.word.id)}')" class="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold ${isM ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400'}">
                  ${isM ? '✓ Đã thuộc' : '+ Đánh dấu thuộc'}
                </button>
              </div>
            `;
            })
            .join('')}
        </div>
        <div class="text-center">
          <button type="button" onclick="startReflexQuiz(); renderReflexQuiz();" class="eb-btn-touch px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">🔀 Chơi vòng mới (10 từ khác)</button>
        </div>
      </div>
    `;
    return;
  }

  const current = rxState.questions[rxState.idx];
  if (!current) {
    ws.innerHTML =
      headerControls +
      `
      <div class="text-center py-8 space-y-3">
        <p class="text-sm text-slate-500">Cần tối thiểu 4 từ vựng trong tài khoản để tạo bài tập phản xạ nhanh.</p>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" onclick="openImportModal('single')" class="eb-btn-touch px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">+ Thêm từ mới</button>
          <button type="button" onclick="handleImportPersonalPack()" class="eb-btn-touch px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">📦 Nạp bộ 132 từ mẫu</button>
        </div>
      </div>
    `;
    return;
  }

  let promptHtml = '';
  if (rxState.mode === 'en2vi') {
    promptHtml = `
      <div class="flex items-center justify-center gap-3 mb-2">
        <span class="text-2xl sm:text-3xl font-extrabold eb-break-safe">${escapeHtml(current.word.term)}</span>
        <button type="button" onclick="speakText('${escapeAttr(current.word.term)}')" class="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0" aria-label="Nghe phát âm ${escapeAttr(current.word.term)}">🔊</button>
      </div>
      <p class="text-xs text-slate-500 dark:text-slate-400">Chọn nghĩa tiếng Việt đúng:</p>
    `;
  } else if (rxState.mode === 'vi2en') {
    promptHtml = `
      <div class="text-xl sm:text-2xl font-extrabold mb-2 eb-break-safe">${escapeHtml(current.word.meaning)}</div>
      <p class="text-xs text-slate-500 dark:text-slate-400">Chọn từ / cụm từ tiếng Anh đúng:</p>
    `;
  } else {
    promptHtml = `
      <button type="button" onclick="speakText('${escapeAttr(current.word.term)}')" class="mx-auto mb-3 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-base shadow-sm inline-flex items-center gap-2 transition">
        <span aria-hidden="true">🔊</span><span>Bấm để nghe phát âm</span>
      </button>
      <p class="text-xs text-slate-500 dark:text-slate-400">Nghe và chọn nghĩa tiếng Việt tương ứng:</p>
    `;
  }

  ws.innerHTML =
    headerControls +
    `
    <div class="max-w-xl mx-auto">
      <div class="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
        <span>Câu ${rxState.idx + 1} / ${rxState.questions.length}</span>
        <span class="text-emerald-600 dark:text-emerald-400">Đúng: ${rxState.score}</span>
      </div>

      <div class="text-center py-4 mb-4">${promptHtml}</div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
        ${current.options
          .map((opt, idx) => {
            const label = rxState.mode === 'vi2en' ? opt.term : opt.meaning;
            const isCorrectOpt = opt.id === current.word.id;
            let cls = 'eb-btn-touch text-left p-4 rounded-xl border text-sm font-semibold transition eb-break-safe ';
            if (!rxState.answered) {
              cls += 'border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800 cursor-pointer';
            } else if (isCorrectOpt) {
              cls += 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200';
            } else if (idx === rxState.selected) {
              cls += 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';
            } else {
              cls += 'border-slate-200 dark:border-slate-800 opacity-45';
            }
            return `<button type="button" ${rxState.answered ? 'disabled' : ''} onclick="answerReflex(${idx})" class="${cls}">${escapeHtml(label)}</button>`;
          })
          .join('')}
      </div>

      ${
        rxState.answered
          ? `
        <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs sm:text-sm mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="eb-break-safe"><strong>${escapeHtml(current.word.term)}</strong>: ${escapeHtml(current.word.meaning)}${current.word.example ? `<div class="italic text-slate-500 dark:text-slate-400 mt-0.5">"${escapeHtml(current.word.example)}"</div>` : ''}</div>
          <button type="button" onclick="nextReflex()" class="eb-btn-touch shrink-0 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Tiếp →</button>
        </div>
      `
          : ''
      }
    </div>
  `;

  if (rxState.mode === 'listen' && !rxState.answered) {
    speakRaw(current.word.term, appState.speechRate);
  }
}

export function answerReflex(idx: number): void {
  if (rxState.answered) return;
  const cur = rxState.questions[rxState.idx];
  if (!cur || !cur.options[idx]) return;
  rxState.answered = true;
  rxState.selected = idx;
  const correct = cur.options[idx].id === cur.word.id;
  if (correct) rxState.score++;
  rxState.results.push({ word: cur.word, correct });
  renderReflexQuiz();
}

export function nextReflex(): void {
  if (rxState.idx + 1 >= rxState.questions.length) {
    rxState.finished = true;
    recordQuizSession(rxState.score, rxState.questions.length, 'reflex', `${rxState.score}/${rxState.questions.length}`);
  } else {
    rxState.idx++;
    rxState.answered = false;
    rxState.selected = null;
  }
  renderReflexQuiz();
}
