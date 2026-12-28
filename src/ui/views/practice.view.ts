import { EmptyState } from '../../components/ui';
import { getAllCategories, getAllSpotFixQuestions, getAllVocab } from '../../core/state-ops';
import { GAP_FILL_DIALOGUE, GAP_FILL_PRACTICAL } from '../../data/curriculum';
import type { BestScores, VocabItem } from '../../schemas/app.schema';
import { speakText as speakRaw } from '../../services/speech.service';
import { appStore } from '../../store/app.store';
import { escapeAttr, escapeHtml, pickBetterScoreLabel, shuffleArray } from '../../utils/helpers';
import { iconSvg } from '../../utils/icons';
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
  const gfDesc = document.getElementById('quiz-gapfill-desc');
  if (gfDesc) {
    const gfTotal = GAP_FILL_DIALOGUE.items.length + GAP_FILL_PRACTICAL.length;
    gfDesc.textContent = `${gfTotal} câu (Christina & Manosh + thực tế)`;
  }

  document.querySelectorAll<HTMLElement>('.quiz-mode-btn').forEach((btn) => {
    const active = btn.dataset.qmode === quizMode;
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? 'quiz-mode-btn nested-inner sm:rounded-2xl text-center sm:text-left px-2 py-2 sm:p-4 border border-transparent sm:border-2 sm:border-[var(--accent-brand)] bg-[var(--bg-surface)] sm:bg-[var(--accent-brand-soft)] text-[var(--accent-brand)] sm:text-[var(--text-primary)] shadow-xs transition min-w-0'
      : 'quiz-mode-btn nested-inner sm:rounded-2xl text-center sm:text-left px-2 py-2 sm:p-4 border border-transparent sm:border-[var(--border-hairline)] bg-transparent sm:bg-[var(--bg-surface)] text-[var(--text-muted)] sm:text-[var(--text-primary)] hover:text-[var(--text-primary)] sm:hover:border-[var(--border-strong)] transition min-w-0';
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
    ws.innerHTML = EmptyState({
      icon: 'target',
      title: 'Chưa có câu hỏi sửa lỗi nào',
      description: 'Nạp lỗi sai từ Gemini hoặc nạp bộ dữ liệu mẫu để bắt đầu luyện tập.',
      className: 'border-0 shadow-none bg-transparent py-6',
      actions: [
        { label: 'Nạp từ Gemini', icon: 'sparkles', variant: 'primary', size: 'md', onClickAttr: 'openGeminiModal()' },
        { label: 'Nạp bộ dữ liệu mẫu', icon: 'download', variant: 'secondary', size: 'md', onClickAttr: 'handleImportPersonalPack()' }
      ]
    });
    return;
  }

  if (sfState.finished) {
    const pct = Math.round((sfState.score / allQs.length) * 100);
    ws.innerHTML = `
      <div class="text-center py-8 max-w-md mx-auto space-y-3">
        <div class="w-12 h-12 rounded-2xl bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)] flex items-center justify-center mx-auto">${iconSvg(pct >= 80 ? 'trophy' : 'zap', 'w-6 h-6')}</div>
        <h3 class="type-h2">Hoàn thành Sửa lỗi thực chiến!</h3>
        <p class="type-body text-[var(--text-secondary)] num">Bạn đúng <strong class="text-[var(--semantic-success-text)]">${sfState.score} / ${allQs.length}</strong> câu (${pct}%).</p>
        <div class="pt-2">
          <button type="button" onclick="resetSpotFix()" class="ui-btn ui-btn-primary ui-btn-lg">
            ${iconSvg('rotateCcw', 'w-4 h-4')}
            <span>Làm lại bài tập</span>
          </button>
        </div>
      </div>
    `;
    return;
  }

  if (sfState.idx >= allQs.length) sfState.idx = 0;
  const q = allQs[sfState.idx];
  ws.innerHTML = `
    <div class="max-w-2xl mx-auto">
      <div class="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)] mb-2 num">
        <span>Câu ${sfState.idx + 1} / ${allQs.length}</span>
        <span class="text-[var(--semantic-success-text)]">Điểm: ${sfState.score}</span>
      </div>
      <div class="w-full h-1.5 bg-[var(--bg-surface-subtle)] rounded-full overflow-hidden mb-3.5 sm:mb-5">
        <div class="h-full bg-[var(--accent-brand)] transition-all" style="width: ${((sfState.idx + 1) / allQs.length) * 100}%"></div>
      </div>

      <div class="p-3.5 sm:p-4 rounded-xl bg-[var(--semantic-danger-soft)] border border-[var(--semantic-danger-border)] mb-3.5 sm:mb-4">
        <div class="text-[11px] font-bold uppercase tracking-wide text-[var(--semantic-danger-text)] mb-1">Câu hay nói nhầm</div>
        <div class="text-sm sm:text-base font-bold text-[var(--text-primary)] eb-break-safe">"${escapeHtml(q.wrong)}"</div>
      </div>

      <p class="text-xs font-semibold text-[var(--text-muted)] mb-2">Chọn cách sửa tự nhiên nhất:</p>
      <div class="space-y-2 sm:space-y-2.5 mb-4">
        ${q.options
          .map((opt, idx) => {
            let cls = 'eb-btn-touch w-full text-left px-3.5 py-3 sm:p-4 rounded-xl border text-sm font-medium transition eb-break-safe ';
            if (!sfState.answered) {
              cls += 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer';
            } else if (idx === q.answer) {
              cls += 'border-emerald-500 bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)] font-bold';
            } else if (idx === sfState.selected && idx !== q.answer) {
              cls += 'border-rose-400 bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger-text)]';
            } else {
              cls += 'border-[var(--border-hairline)] opacity-50';
            }
            return `
            <button type="button" ${sfState.answered ? 'disabled' : ''} onclick="answerSpotFix(${idx})" class="${cls}">
              <div class="flex items-center justify-between gap-2">
                <span>${escapeHtml(opt)}</span>
                ${sfState.answered && idx === q.answer ? `<span class="shrink-0 text-[var(--semantic-success-text)]" aria-hidden="true">${iconSvg('checkCircle2', 'w-4 h-4')}</span>` : ''}
                ${sfState.answered && idx === sfState.selected && idx !== q.answer ? `<span class="shrink-0 text-[var(--semantic-danger-text)]" aria-hidden="true">${iconSvg('xCircle', 'w-4 h-4')}</span>` : ''}
              </div>
            </button>
          `;
          })
          .join('')}
      </div>

      ${
        sfState.answered
          ? `
        <div class="ui-alert ui-alert-warning flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4 animate-fade-in">
          <div class="flex items-start gap-2 eb-break-safe">
            <span class="shrink-0 mt-0.5">${iconSvg('lightbulb', 'w-4 h-4')}</span>
            <span><strong>Giải thích:</strong> ${escapeHtml(q.explain)}</span>
          </div>
          <button type="button" onclick="speakText('${escapeAttr(q.options[q.answer])}')" class="ui-btn ui-btn-secondary ui-btn-sm shrink-0">
            ${iconSvg('volume2', 'w-3.5 h-3.5')}
            <span>Nghe</span>
          </button>
        </div>
        <div class="flex justify-end">
          <button type="button" onclick="nextSpotFix()" class="ui-btn ui-btn-primary ui-btn-md">
            <span>${sfState.idx + 1 === allQs.length ? 'Xem kết quả' : 'Câu tiếp theo'}</span>
            ${iconSvg('arrowRight', 'w-4 h-4')}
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
    .map((w) => `<span class="px-2.5 py-1 rounded-lg bg-[var(--accent-brand-soft)] text-[var(--accent-brand-text)] text-xs font-semibold">${escapeHtml(w)}</span>`)
    .join('');

  const dialogueHtml = GAP_FILL_DIALOGUE.items
    .map((item, idx) => {
      const val = gfState.dialogue[idx] || '';
      const ok = gfState.checkedD && val === item.answer;
      const bad = gfState.checkedD && val !== item.answer;
      const selCls = ok
        ? 'border-emerald-500 bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)] font-bold'
        : bad
          ? 'border-rose-400 bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger-text)] font-bold'
          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent-brand-text)] font-semibold';

      return `
        <div class="text-sm leading-relaxed py-1.5">
          <span>${escapeHtml(item.prefix)}</span>
          <select aria-label="Chỗ trống số ${idx + 1}" ${gfState.checkedD ? 'disabled' : ''} onchange="setGapDialogue(${idx}, this.value)" class="inline-block mx-1 my-0.5 px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm ${selCls}">
            <option value="">-- chọn từ --</option>
            ${GAP_FILL_DIALOGUE.wordBank.map((w) => `<option value="${escapeAttr(w)}" ${val === w ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}
          </select>
          <span>${escapeHtml(item.suffix)}</span>
          ${bad ? `<span class="ml-1 text-xs font-bold text-[var(--semantic-success-text)]">(Đúng: ${escapeHtml(item.answer)})</span>` : ''}
        </div>
      `;
    })
    .join('');

  const practicalHtml = GAP_FILL_PRACTICAL.map((item, idx) => {
    const val = gfState.practical[idx] || '';
    const escapedSentence = escapeHtml(item.sentence).replace(
      '___',
      '<span class="px-2 py-0.5 rounded bg-[var(--accent-brand-soft)] text-[var(--accent-brand-text)] font-bold">_____</span>'
    );
    return `
      <div class="p-4 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
        <p class="text-sm font-medium mb-2.5 eb-break-safe num">${idx + 1}. ${escapedSentence}</p>
        <div class="flex flex-wrap gap-2">
          ${item.options
            .map((opt) => {
              let cls = 'ui-btn ui-btn-sm transition ';
              if (!gfState.checkedP) {
                cls += val === opt ? 'ui-btn-primary' : 'ui-btn-secondary';
              } else if (opt === item.answer) {
                cls += 'ui-btn-accent';
              } else if (val === opt) {
                cls += 'ui-btn-danger';
              } else {
                cls += 'ui-btn-secondary opacity-45';
              }
              return `<button type="button" ${gfState.checkedP ? 'disabled' : ''} onclick="setGapPractical(${idx}, '${escapeAttr(opt)}')" class="${cls}">${escapeHtml(opt)}</button>`;
            })
            .join('')}
        </div>
        ${
          gfState.checkedP
            ? `<p class="text-xs text-[var(--text-secondary)] mt-2.5 flex items-start gap-1.5 eb-break-safe"><span class="shrink-0 mt-0.5 text-[var(--accent-brand-text)]">${iconSvg('lightbulb', 'w-3.5 h-3.5')}</span><span>${escapeHtml(item.explain)}</span></p>`
            : ''
        }
      </div>
    `;
  }).join('');

  ws.innerHTML = `
    <div class="space-y-8">
      <div>
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="type-h3 num">Phần A: Hội thoại Christina &amp; Manosh (${GAP_FILL_DIALOGUE.items.length} chỗ trống)</h3>
          <div class="flex gap-2">
            <button type="button" ${gfState.checkedD ? 'disabled' : ''} onclick="checkGapD()" class="ui-btn ui-btn-primary ui-btn-sm">
              ${gfState.checkedD ? iconSvg('check', 'w-3.5 h-3.5') : ''}
              <span>${gfState.checkedD ? 'Đã kiểm tra' : 'Kiểm tra Phần A'}</span>
            </button>
            <button type="button" onclick="resetGapD()" class="ui-btn ui-btn-secondary ui-btn-sm">Làm lại</button>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5 mb-3 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">${bankHtml}</div>
        <div class="p-4 rounded-xl border border-[var(--border-hairline)] space-y-1">${dialogueHtml}</div>
      </div>

      <div>
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="type-h3 num">Phần B: ${GAP_FILL_PRACTICAL.length} câu thực tế Đời sống &amp; Công việc IT</h3>
          <div class="flex gap-2">
            <button type="button" ${gfState.checkedP ? 'disabled' : ''} onclick="checkGapP()" class="ui-btn ui-btn-primary ui-btn-sm">
              ${gfState.checkedP ? iconSvg('check', 'w-3.5 h-3.5') : ''}
              <span>${gfState.checkedP ? 'Đã kiểm tra' : 'Kiểm tra Phần B'}</span>
            </button>
            <button type="button" onclick="resetGapP()" class="ui-btn ui-btn-secondary ui-btn-sm">Làm lại</button>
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
  showToast(`Phần A: Đúng ${score} / ${total}!`, score >= total - 1 ? 'trophy' : 'zap', {
    variant: score >= total - 1 ? 'success' : 'neutral'
  });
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
  showToast(`Phần B: Đúng ${score} / ${total}!`, score >= total - 2 ? 'trophy' : 'zap', {
    variant: score >= total - 2 ? 'success' : 'neutral'
  });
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
    <div class="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 mb-4 border-b border-[var(--border-hairline)]">
      <div class="flex flex-wrap items-center gap-2">
        <select aria-label="Chọn chủ đề phản xạ" onchange="setReflexCategory(this.value)" class="ui-select w-auto text-xs font-semibold">
          <option value="Tất cả" ${rxState.category === 'Tất cả' ? 'selected' : ''}>Tất cả chủ đề</option>
          <option value="Từ chưa thuộc" ${rxState.category === 'Từ chưa thuộc' ? 'selected' : ''}>Chỉ từ chưa thuộc</option>
          ${getAllCategories(appState).map((c) => `<option value="${escapeAttr(c)}" ${rxState.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
        <select aria-label="Chọn kiểu câu hỏi phản xạ" onchange="setReflexMode(this.value)" class="ui-select w-auto text-xs font-semibold">
          <option value="en2vi" ${rxState.mode === 'en2vi' ? 'selected' : ''}>Anh → Việt</option>
          <option value="vi2en" ${rxState.mode === 'vi2en' ? 'selected' : ''}>Việt → Anh</option>
          <option value="listen" ${rxState.mode === 'listen' ? 'selected' : ''}>Nghe phát âm → Chọn nghĩa</option>
        </select>
      </div>
      <button type="button" onclick="startReflexQuiz(); renderReflexQuiz();" class="ui-btn ui-btn-secondary ui-btn-md">
        ${iconSvg('shuffle', 'w-4 h-4')}
        <span>Bộ 10 câu mới</span>
      </button>
    </div>
  `;

  if (rxState.finished) {
    const pct = rxState.questions.length > 0 ? Math.round((rxState.score / rxState.questions.length) * 100) : 0;
    ws.innerHTML =
      headerControls +
      `
      <div class="max-w-xl mx-auto">
        <div class="text-center mb-5 space-y-2">
          <div class="w-12 h-12 rounded-2xl bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)] flex items-center justify-center mx-auto">${iconSvg(pct >= 80 ? 'trophy' : 'zap', 'w-6 h-6')}</div>
          <h3 class="type-h2 num">Kết quả Phản xạ: ${rxState.score} / ${rxState.questions.length} (${pct}%)</h3>
          <p class="type-caption">Bạn có thể đánh dấu "Đã thuộc" ngay cho các từ đã nắm chắc bên dưới.</p>
        </div>
        <div class="space-y-2 mb-5">
          ${rxState.results
            .map((r) => {
              const isM = appState.statusMap[r.word.id] === 'mastered';
              return `
              <div class="flex items-center justify-between gap-2 p-3 rounded-xl border ${r.correct ? 'border-[var(--semantic-success-border)] bg-[var(--semantic-success-soft)]/50' : 'border-[var(--semantic-danger-border)] bg-[var(--semantic-danger-soft)]/50'} text-xs sm:text-sm">
                <div class="min-w-0 eb-break-safe flex items-start gap-2">
                  <span class="shrink-0 mt-0.5 ${r.correct ? 'text-[var(--semantic-success-text)]' : 'text-[var(--semantic-danger-text)]'}">${iconSvg(r.correct ? 'checkCircle2' : 'xCircle', 'w-4 h-4')}</span>
                  <span><strong class="text-[var(--text-primary)]">${escapeHtml(r.word.term)}</strong> <span class="text-[var(--text-secondary)]">— ${escapeHtml(r.word.meaning)}</span></span>
                </div>
                <button type="button" onclick="markReflexWordMastered('${escapeAttr(r.word.id)}')" class="ui-btn ui-btn-sm shrink-0 ${isM ? 'ui-btn-accent' : 'ui-btn-secondary'}">
                  ${iconSvg(isM ? 'check' : 'plus', 'w-3.5 h-3.5')}
                  <span>${isM ? 'Đã thuộc' : 'Đánh dấu thuộc'}</span>
                </button>
              </div>
            `;
            })
            .join('')}
        </div>
        <div class="text-center">
          <button type="button" onclick="startReflexQuiz(); renderReflexQuiz();" class="ui-btn ui-btn-primary ui-btn-lg">
            ${iconSvg('shuffle', 'w-4 h-4')}
            <span>Chơi vòng mới (10 từ khác)</span>
          </button>
        </div>
      </div>
    `;
    return;
  }

  const current = rxState.questions[rxState.idx];
  if (!current) {
    ws.innerHTML =
      headerControls +
      EmptyState({
        icon: 'zap',
        title: 'Cần tối thiểu 4 từ vựng',
        description: 'Thêm từ mới hoặc nạp bộ 132 từ mẫu để tạo bài tập phản xạ nhanh.',
        className: 'border-0 shadow-none bg-transparent py-6',
        actions: [
          { label: 'Thêm từ mới', icon: 'plus', variant: 'primary', size: 'md', onClickAttr: "openImportModal('single')" },
          { label: 'Nạp bộ 132 từ mẫu', icon: 'download', variant: 'secondary', size: 'md', onClickAttr: 'handleImportPersonalPack()' }
        ]
      });
    return;
  }

  let promptHtml = '';
  if (rxState.mode === 'en2vi') {
    promptHtml = `
      <div class="flex items-center justify-center gap-3 mb-2">
        <span class="text-2xl sm:text-3xl font-extrabold tracking-tight eb-break-safe">${escapeHtml(current.word.term)}</span>
        <button type="button" onclick="speakText('${escapeAttr(current.word.term)}')" class="ui-btn ui-btn-secondary ui-btn-icon text-[var(--accent-brand)] shrink-0" aria-label="Nghe phát âm ${escapeAttr(current.word.term)}">
          ${iconSvg('volume2', 'w-4 h-4')}
        </button>
      </div>
      <p class="type-caption">Chọn nghĩa tiếng Việt đúng:</p>
    `;
  } else if (rxState.mode === 'vi2en') {
    promptHtml = `
      <div class="text-xl sm:text-2xl font-extrabold mb-2 eb-break-safe">${escapeHtml(current.word.meaning)}</div>
      <p class="type-caption">Chọn từ / cụm từ tiếng Anh đúng:</p>
    `;
  } else {
    promptHtml = `
      <button type="button" onclick="speakText('${escapeAttr(current.word.term)}')" class="ui-btn ui-btn-primary ui-btn-lg mx-auto mb-3 px-6">
        ${iconSvg('volume2', 'w-4 h-4')}
        <span>Bấm để nghe phát âm</span>
      </button>
      <p class="type-caption">Nghe và chọn nghĩa tiếng Việt tương ứng:</p>
    `;
  }

  ws.innerHTML =
    headerControls +
    `
    <div class="max-w-xl mx-auto">
      <div class="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)] mb-3 num">
        <span>Câu ${rxState.idx + 1} / ${rxState.questions.length}</span>
        <span class="text-[var(--semantic-success-text)]">Đúng: ${rxState.score}</span>
      </div>

      <div class="text-center py-3 sm:py-4 mb-3 sm:mb-4">${promptHtml}</div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
        ${current.options
          .map((opt, idx) => {
            const label = rxState.mode === 'vi2en' ? opt.term : opt.meaning;
            const isCorrectOpt = opt.id === current.word.id;
            let cls = 'eb-btn-touch text-left px-3.5 py-3 sm:p-4 rounded-xl border text-sm font-semibold transition eb-break-safe ';
            if (!rxState.answered) {
              cls += 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer';
            } else if (isCorrectOpt) {
              cls += 'border-emerald-500 bg-[var(--semantic-success-soft)] text-[var(--semantic-success-text)]';
            } else if (idx === rxState.selected) {
              cls += 'border-rose-400 bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger-text)]';
            } else {
              cls += 'border-[var(--border-hairline)] opacity-45';
            }
            return `<button type="button" ${rxState.answered ? 'disabled' : ''} onclick="answerReflex(${idx})" class="${cls}">${escapeHtml(label)}</button>`;
          })
          .join('')}
      </div>

      ${
        rxState.answered
          ? `
        <div class="ui-card-inset p-3.5 text-xs sm:text-sm mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="eb-break-safe"><strong>${escapeHtml(current.word.term)}</strong>: ${escapeHtml(current.word.meaning)}${current.word.example ? `<div class="italic text-[var(--text-muted)] mt-0.5">"${escapeHtml(current.word.example)}"</div>` : ''}</div>
          <button type="button" onclick="nextReflex()" class="ui-btn ui-btn-primary ui-btn-md shrink-0">
            <span>Tiếp theo</span>
            ${iconSvg('arrowRight', 'w-4 h-4')}
          </button>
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
