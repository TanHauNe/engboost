import {
  ALLOWED_TARGETS,
  AppState,
  DailyRecord,
  DailyRecordSchema,
  GrammarItem,
  MistakeItem,
  SpeakingCardItem,
  VocabItem,
  sanitizeState
} from '../schemas/app.schema';
import {
  CATEGORIES,
  CORE_GRAMMAR_DATA,
  DEFAULT_VOCAB,
  MISTAKES_DATA,
  SPEAKING_CARDS,
  SPOT_FIX_QUESTIONS,
  type SpotFixQuestion
} from '../data/curriculum';
import {
  extractJsonFromText,
  formatLocalDateKey,
  getItemTimestamp,
  getTodayKey,
  hashString,
  isValidDateKey,
  pickBetterScoreLabel
} from '../utils/helpers';

export const LEGACY_STORAGE_KEY = 'engboost_v2_state';
export const GUEST_STORAGE_KEY = 'engboost_v2_state_guest';
export const VOCAB_PAGE_SIZE = 24;
export const VOCAB_PAGE_SIZE_MOBILE = 12;

/**
 * Pure helper: formats remaining time in the current local day cleanly.
 * Shows exact minutes when under 1 hour (never "Còn ~0h").
 */
export function formatTimeLeftToday(now: Date = new Date()): string {
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const remainingMins = Math.max(1, Math.ceil((endOfDay.getTime() - now.getTime()) / 60_000));
  if (remainingMins < 60) {
    return `Còn ${remainingMins} phút`;
  }
  const hours = Math.floor(remainingMins / 60);
  const mins = remainingMins % 60;
  return mins === 0 ? `Còn ${hours} giờ` : `Còn ${hours}h ${mins}p`;
}

/**
 * Normalizes a stored best-score label ("9/10") so its denominator always aligns
 * with the live question count of that quiz mode when available.
 */
export function formatBestScoreForMode(rawLabel: string | null | undefined, expectedTotal: number): string {
  if (!rawLabel || !rawLabel.trim()) return 'Chưa làm';
  const match = rawLabel.trim().match(/^(\d+)\s*\/\s*(\d+)(.*)$/);
  if (!match) return `Tốt nhất: ${rawLabel.trim()}`;
  const score = Number(match[1]);
  const storedTotal = Number(match[2]);
  const suffix = (match[3] || '').trim();
  if (!Number.isFinite(score) || !Number.isFinite(storedTotal) || storedTotal <= 0) {
    return 'Chưa làm';
  }
  if (expectedTotal > 0 && storedTotal !== expectedTotal && !suffix) {
    const clampedScore = Math.min(score, expectedTotal);
    return `Tốt nhất: ${clampedScore}/${expectedTotal}`;
  }
  return suffix ? `Tốt nhất: ${score}/${storedTotal} ${suffix}` : `Tốt nhất: ${score}/${storedTotal}`;
}

const SOURCE_ONLY_NOTE_PATTERNS = [
  /^nhập từ gemini\.?$/i,
  /^từ nhập từ gemini\.?$/i,
  /^nhập nhanh từ gemini\.?$/i,
  /^từ nhập hàng loạt\.?$/i,
  /^imported from gemini\.?$/i,
  /^gemini import\.?$/i
];

/**
 * Pure helper: returns true when `note` only contains boilerplate import source metadata
 * (e.g., "Nhập từ Gemini") rather than an actionable learning tip.
 */
export function isSourceOnlyNote(note: string | null | undefined): boolean {
  const trimmed = (note ?? '').trim();
  if (!trimmed) return true;
  return SOURCE_ONLY_NOTE_PATTERNS.some((re) => re.test(trimmed));
}

export function getAccountStorageKey(uid: string | null): string {
  return uid ? `engboost_v2_state_uid_${uid}` : GUEST_STORAGE_KEY;
}

export function getMigrationFlagKey(uid: string): string {
  return `engboost_migrated_legacy_to_${uid}`;
}

export function mergeById<T extends { id?: string; createdAt?: string | null }>(
  localArr: readonly T[] = [],
  remoteArr: readonly T[] = []
): T[] {
  const map = new Map<string, T>();
  const order = new Map<string, number>();
  let seq = 0;

  for (const item of localArr) {
    if (item && item.id) {
      map.set(item.id, item);
      order.set(item.id, seq++);
    }
  }
  for (const item of remoteArr) {
    if (item && item.id) {
      const existing = map.get(item.id);
      if (!existing || getItemTimestamp(item) > getItemTimestamp(existing)) {
        map.set(item.id, item);
      }
      if (!order.has(item.id)) {
        order.set(item.id, seq++);
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const ta = getItemTimestamp(a);
    const tb = getItemTimestamp(b);
    if (tb !== ta) return tb - ta;
    return (order.get(a.id ?? '') ?? 0) - (order.get(b.id ?? '') ?? 0);
  });
}

export function mergeDailyHistory(
  localHist: Record<string, DailyRecord> = {},
  remoteHist: Record<string, DailyRecord> = {},
  localNewer = true
): Record<string, DailyRecord> {
  const merged: Record<string, DailyRecord> = {};
  const allDates = new Set([...Object.keys(localHist || {}), ...Object.keys(remoteHist || {})]);

  for (const date of allDates) {
    if (!isValidDateKey(date)) continue;
    const lParsed = localHist[date] ? DailyRecordSchema.safeParse(localHist[date]) : null;
    const rParsed = remoteHist[date] ? DailyRecordSchema.safeParse(remoteHist[date]) : null;
    const l = lParsed?.success ? lParsed.data : null;
    const r = rParsed?.success ? rParsed.data : null;

    if (!l && !r) continue;
    if (!l && r) {
      merged[date] = r;
      continue;
    }
    if (l && !r) {
      merged[date] = l;
      continue;
    }
    if (!l || !r) continue;

    const steps = {
      vocab: Boolean(l.steps.vocab || r.steps.vocab),
      quiz: Boolean(l.steps.quiz || r.steps.quiz),
      grammar: Boolean(l.steps.grammar || r.steps.grammar),
      speaking: Boolean(l.steps.speaking || r.steps.speaking)
    };

    const vocabDoneIds = Array.from(new Set([...l.vocabDoneIds, ...r.vocabDoneIds]));
    const baseVocabIds =
      r.vocabDoneIds.length > l.vocabDoneIds.length
        ? r.vocabIds
        : l.vocabDoneIds.length > r.vocabDoneIds.length
          ? l.vocabIds
          : localNewer
            ? l.vocabIds
            : r.vocabIds;
    const vocabIds = Array.from(new Set([...baseVocabIds, ...vocabDoneIds]));

    const speakingChecked: Record<string, boolean> = { ...r.speakingChecked, ...l.speakingChecked };

    const lNote = l.note.trim();
    const rNote = r.note.trim();
    const note = lNote && rNote ? (localNewer ? lNote : rNote) : lNote || rNote;

    const completed = Boolean(
      l.completed || r.completed || (steps.vocab && steps.quiz && steps.grammar && steps.speaking)
    );

    merged[date] = {
      steps,
      seconds: Math.max(l.seconds, r.seconds),
      completed,
      note,
      vocabIds,
      vocabDoneIds,
      quizScore: Math.max(l.quizScore, r.quizScore),
      quizTotal: Math.max(l.quizTotal, r.quizTotal),
      speakingSeconds: Math.max(l.speakingSeconds, r.speakingSeconds),
      speakingChecked
    };
  }

  return merged;
}

export function mergeAppStates(localRaw: unknown, remoteRaw: unknown): AppState {
  const local = sanitizeState(localRaw);
  const remote = sanitizeState(remoteRaw);

  const lTime = local.updatedAt ? Date.parse(local.updatedAt) : 0;
  const rTime = remote.updatedAt ? Date.parse(remote.updatedAt) : 0;
  const localNewer = lTime >= rTime;

  const statusMap = localNewer
    ? { ...remote.statusMap, ...local.statusMap }
    : { ...local.statusMap, ...remote.statusMap };

  const mergedImportLogs = Array.from(
    new Set([
      ...(localNewer ? local.importLogs : remote.importLogs),
      ...(localNewer ? remote.importLogs : local.importLogs)
    ])
  ).slice(0, 20);

  const lastStudyDate =
    [local.lastStudyDate, remote.lastStudyDate]
      .filter((d): d is string => Boolean(d))
      .sort()
      .pop() || null;

  const preferredPrefs = localNewer ? local : remote;

  return {
    statusMap,
    customVocab: mergeById(local.customVocab, remote.customVocab),
    customGrammar: mergeById(local.customGrammar, remote.customGrammar),
    customMistakes: mergeById(local.customMistakes, remote.customMistakes),
    customSpeaking: mergeById(local.customSpeaking, remote.customSpeaking),
    personalPackImported: Boolean(local.personalPackImported || remote.personalPackImported),
    importLogs: mergedImportLogs,
    dailyHistory: mergeDailyHistory(local.dailyHistory, remote.dailyHistory, localNewer),
    bestScores: {
      spotFix: pickBetterScoreLabel(local.bestScores.spotFix, remote.bestScores.spotFix),
      gapFill: pickBetterScoreLabel(local.bestScores.gapFill, remote.bestScores.gapFill),
      reflex: pickBetterScoreLabel(local.bestScores.reflex, remote.bestScores.reflex)
    },
    quizSessions: Math.max(local.quizSessions, remote.quizSessions),
    quizTotalRight: Math.max(local.quizTotalRight, remote.quizTotalRight),
    quizTotalQ: Math.max(local.quizTotalQ, remote.quizTotalQ),
    streak: Math.max(local.streak, remote.streak),
    lastStudyDate,
    dailyTargetMinutes: preferredPrefs.dailyTargetMinutes,
    dailyReminderTime: preferredPrefs.dailyReminderTime,
    darkMode: preferredPrefs.darkMode,
    speechRate: preferredPrefs.speechRate,
    updatedAt: new Date().toISOString()
  };
}

export function areStatesEqualIgnoringTimestamp(a: unknown, b: unknown): boolean {
  const cleanA = { ...sanitizeState(a), updatedAt: null };
  const cleanB = { ...sanitizeState(b), updatedAt: null };
  return JSON.stringify(cleanA) === JSON.stringify(cleanB);
}

export function hasMeaningfulProgress(state: AppState): boolean {
  if (Object.keys(state.statusMap).length > 0) return true;
  if (
    state.customVocab.length > 0 ||
    state.customGrammar.length > 0 ||
    state.customMistakes.length > 0 ||
    state.customSpeaking.length > 0
  ) {
    return true;
  }
  if (state.quizSessions > 0) return true;
  for (const rec of Object.values(state.dailyHistory)) {
    if (
      rec.completed ||
      rec.seconds > 0 ||
      rec.vocabDoneIds.length > 0 ||
      rec.note.trim().length > 0 ||
      rec.speakingSeconds > 0
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Merge the user's personal curriculum pack (132 vocab, 16 mistakes, 6 core grammar,
 * 10 speaking cards) into a specific account's AppState without duplicating existing IDs.
 */
export function mergePersonalCurriculumPack(state: AppState): AppState {
  const baseVocab: VocabItem[] = DEFAULT_VOCAB.map((v) => ({
    ...v,
    createdAt: v.createdAt ?? null
  }));
  const baseMistakes: MistakeItem[] = MISTAKES_DATA.map((m, idx) => ({
    ...m,
    id: m.id || `base_m_${idx + 1}`,
    createdAt: m.createdAt ?? null
  }));
  const baseGrammar: GrammarItem[] = CORE_GRAMMAR_DATA.map((g, idx) => ({
    ...g,
    id: g.id || `base_g_${idx + 1}`,
    createdAt: g.createdAt ?? null
  }));
  const baseSpeaking: SpeakingCardItem[] = SPEAKING_CARDS.map((s) => ({
    ...s,
    createdAt: null
  }));

  return {
    ...state,
    customVocab: mergeById(state.customVocab, baseVocab),
    customMistakes: mergeById(state.customMistakes, baseMistakes),
    customGrammar: mergeById(state.customGrammar, baseGrammar),
    customSpeaking: mergeById(state.customSpeaking, baseSpeaking),
    personalPackImported: true,
    updatedAt: new Date().toISOString()
  };
}

export function getDailyWordQuota(targetMinutes: number): number {
  const m = Number(targetMinutes) || 12;
  if (m <= 10) return 6;
  if (m >= 15) return 10;
  return 8;
}

export function getAllVocab(state: AppState): VocabItem[] {
  return [...state.customVocab];
}

export function getAllCategories(state: AppState): string[] {
  const set = new Set<string>();
  state.customVocab.forEach((v) => {
    if (v.category && v.category.trim()) set.add(v.category.trim());
  });
  return Array.from(set);
}

export function getAllMistakes(state: AppState): MistakeItem[] {
  return [...state.customMistakes];
}

export function getAllGrammar(state: AppState): GrammarItem[] {
  return [...state.customGrammar];
}

export function getAllSpeaking(state: AppState): SpeakingCardItem[] {
  return [...state.customSpeaking];
}

export function getAllSpotFixQuestions(state: AppState): SpotFixQuestion[] {
  const hasBaseMistakes = state.customMistakes.some((m) => m.id?.startsWith('base_m_'));
  const extraMistakes = state.customMistakes.filter(
    (m) => !m.id?.startsWith('base_m_') && m.wrong && m.right && m.wrong.trim() !== m.right.trim()
  );
  const customQs: SpotFixQuestion[] = extraMistakes.map((m) => {
    const right = m.right.trim();
    const wrong = m.wrong.trim();
    const words = right.split(/\s+/);
    let altDistractor =
      words.length > 2 ? `${words.slice(0, -1).join(' ')} (sai cấu trúc)` : `${wrong} (không cần sửa)`;
    if (altDistractor === right || altDistractor === wrong) {
      altDistractor = `${wrong} — giữ nguyên`;
    }
    const uniqueOpts = Array.from(new Set([right, `${wrong.replace(/\.$/, '')} (giữ nguyên)`, altDistractor])).sort(
      (a, b) => a.localeCompare(b)
    );
    return {
      wrong,
      options: uniqueOpts,
      answer: uniqueOpts.indexOf(right),
      explain: m.tip || m.reason || 'Lỗi giao tiếp mới nhập từ Gemini.'
    };
  });
  return hasBaseMistakes ? [...customQs, ...SPOT_FIX_QUESTIONS] : customQs;
}

export function createTodayRecord(state: AppState, dateKey: string = getTodayKey()): DailyRecord {
  const quota = getDailyWordQuota(state.dailyTargetMinutes);
  const all = getAllVocab(state);
  const seed = hashString(dateKey);
  const reviewWords = all.filter((v) => state.statusMap[v.id] === 'review');
  const newWords = all.filter((v) => !state.statusMap[v.id]);
  const masteredWords = all.filter((v) => state.statusMap[v.id] === 'mastered');
  const rotate = <T,>(arr: T[]): T[] =>
    arr.length ? arr.slice(seed % arr.length).concat(arr.slice(0, seed % arr.length)) : [];
  const picked = [...rotate(reviewWords), ...rotate(newWords), ...rotate(masteredWords)].slice(0, quota);

  return {
    steps: { vocab: false, quiz: false, grammar: false, speaking: false },
    seconds: 0,
    completed: false,
    note: '',
    vocabIds: picked.map((v) => v.id),
    vocabDoneIds: [],
    quizScore: 0,
    quizTotal: 5,
    speakingSeconds: 0,
    speakingChecked: {}
  };
}

export function getDailyDoneCount(rec: DailyRecord | null | undefined): number {
  if (!rec || !rec.steps) return 0;
  return (['vocab', 'quiz', 'grammar', 'speaking'] as const).filter((k) => Boolean(rec.steps[k])).length;
}

export function computeDisciplineStreak(
  dailyHistory: Record<string, DailyRecord> = {},
  todayDate: Date = new Date()
): number {
  let streak = 0;
  const d = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
  const todayKey = formatLocalDateKey(d);
  if (dailyHistory[todayKey]?.completed) {
    streak++;
  }
  d.setDate(d.getDate() - 1);
  for (let i = 0; i < 365; i++) {
    const k = formatLocalDateKey(d);
    if (dailyHistory[k]?.completed) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export interface BulkParsedVocab extends VocabItem {
  isDup: boolean;
}

export function parseBulkLines(raw: string, existingTermsSet: Set<string> = new Set()): BulkParsedVocab[] {
  const now = Date.now();
  const seen = new Set(existingTermsSet);
  const results: BulkParsedVocab[] = [];
  const lines = String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  lines.forEach((line, i) => {
    const parts = line.includes('\t') ? line.split('\t') : line.split('|');
    const term = (parts[0] || '').trim();
    const meaning = (parts[1] || '').trim();
    if (!term || !meaning) return;
    const norm = term.toLowerCase();
    const isDup = seen.has(norm);
    seen.add(norm);
    const example = (parts[2] || '').trim();
    const catRaw = (parts[3] || '').trim();
    const category = CATEGORIES.includes(catRaw) ? catRaw : 'Giao tiếp Hằng ngày & Small Talk';
    results.push({
      id: `bulk_${now}_${i}`,
      term,
      ipa: '',
      type: 'phr',
      category,
      meaning,
      example,
      note: 'Từ nhập hàng loạt',
      createdAt: new Date(now + i).toISOString(),
      isDup
    });
  });

  return results;
}

export interface GeminiVocabPreview {
  term: string;
  ipa: string;
  type: string;
  meaning: string;
  example: string;
  category: string;
  note: string;
  isDup: boolean;
  selected: boolean;
}

export interface GeminiGrammarPreview {
  title: string;
  tag: string;
  desc: string;
  rules: GrammarItem['rules'];
  example: string;
  tip: string;
  isDup: boolean;
  selected: boolean;
}

export interface GeminiMistakePreview {
  wrong: string;
  right: string;
  tip: string;
  category: string;
  isDup: boolean;
  selected: boolean;
}

export interface GeminiImportPreview {
  vocab: GeminiVocabPreview[];
  grammar: GeminiGrammarPreview[];
  mistakes: GeminiMistakePreview[];
}

export function parseGeminiImportText(rawText: string, state: AppState): GeminiImportPreview {
  const parsed = extractJsonFromText(rawText);
  if (!parsed) return { vocab: [], grammar: [], mistakes: [] };

  const existingTerms = new Set(getAllVocab(state).map((v) => v.term.trim().toLowerCase()));
  const existingGrammar = new Set(getAllGrammar(state).map((g) => g.title.trim().toLowerCase()));
  const existingMistakes = new Set(getAllMistakes(state).map((m) => m.wrong.trim().toLowerCase()));

  const rawVocab = Array.isArray(parsed.vocab) ? parsed.vocab : [];
  const rawGrammar = Array.isArray(parsed.grammar) ? parsed.grammar : [];
  const rawMistakes = Array.isArray(parsed.mistakes) ? parsed.mistakes : [];

  const vocab: GeminiVocabPreview[] = [];
  for (const item of rawVocab) {
    if (!item || typeof item !== 'object') continue;
    const v = item as Record<string, unknown>;
    const term = String(v.word ?? v.term ?? '').trim();
    const meaning = String(v.meaning ?? '').trim();
    if (!term || !meaning) continue;
    const key = term.toLowerCase();
    const isDup = existingTerms.has(key);
    existingTerms.add(key);
    vocab.push({
      term,
      ipa: String(v.phonetic ?? v.ipa ?? '').trim(),
      type: String(v.pos ?? v.type ?? 'phr').trim(),
      meaning,
      example: String(v.example ?? '').trim(),
      category: String(v.topic ?? v.category ?? 'Giao tiếp Hằng ngày & Small Talk').trim(),
      note: String(v.note ?? 'Nhập từ Gemini').trim(),
      isDup,
      selected: !isDup
    });
  }

  const grammar: GeminiGrammarPreview[] = [];
  for (const item of rawGrammar) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    const title = String(g.title ?? '').trim();
    if (!title) continue;
    const key = title.toLowerCase();
    const isDup = existingGrammar.has(key);
    existingGrammar.add(key);
    const rulesRaw = Array.isArray(g.rules) ? g.rules : [];
    const rules: GrammarItem['rules'] = [];
    for (const r of rulesRaw) {
      if (typeof r === 'string') {
        rules.push(r.trim());
      } else if (r && typeof r === 'object') {
        const ro = r as Record<string, unknown>;
        rules.push({
          pattern: String(ro.pattern ?? '').trim(),
          explanation: String(ro.explanation ?? '').trim(),
          example: String(ro.example ?? '').trim()
        });
      }
    }
    grammar.push({
      title,
      tag: String(g.tag ?? 'Mới nhập').trim(),
      desc: String(g.summary ?? g.desc ?? '').trim(),
      rules,
      example: String(g.example ?? '').trim(),
      tip: String(g.tip ?? '').trim(),
      isDup,
      selected: !isDup
    });
  }

  const mistakes: GeminiMistakePreview[] = [];
  for (const item of rawMistakes) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const wrong = String(m.wrong ?? '').trim();
    const right = String(m.right ?? '').trim();
    if (!wrong || !right) continue;
    const key = wrong.toLowerCase();
    const isDup = existingMistakes.has(key);
    existingMistakes.add(key);
    mistakes.push({
      wrong,
      right,
      tip: String(m.reason ?? m.tip ?? '').trim(),
      category: String(m.category ?? 'Giao tiếp').trim(),
      isDup,
      selected: !isDup
    });
  }

  return { vocab, grammar, mistakes };
}

export function buildIcsReminderContent(
  reminderTime = '21:00',
  targetMinutes = 12,
  now: Date = new Date()
): string {
  const [hhRaw, mmRaw] = String(reminderTime || '21:00').split(':');
  const hh = Math.min(23, Math.max(0, parseInt(hhRaw, 10) || 21));
  const mm = Math.min(59, Math.max(0, parseInt(mmRaw, 10) || 0));
  const dur = ALLOWED_TARGETS.includes(Number(targetMinutes) as 10 | 12 | 15) ? Number(targetMinutes) : 12;

  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
  const end = new Date(start.getTime() + dur * 60000);
  const fmt = (dt: Date): string =>
    `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}T${String(dt.getHours()).padStart(2, '0')}${String(dt.getMinutes()).padStart(2, '0')}00`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EngBoost//Daily Discipline//VI',
    'BEGIN:VEVENT',
    `UID:engboost-daily-${now.getTime()}@engboost.local`,
    `DTSTAMP:${fmt(now)}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:🔥 EngBoost — ${dur} phút kỷ luật tiếng Anh`,
    'DESCRIPTION:Mở EngBoost và hoàn thành đủ 4 nhiệm vụ hôm nay (Từ vựng + Phản xạ + Ngữ pháp + Nói 60s) để giữ chuỗi kỷ luật!',
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Sắp đến giờ học tiếng Anh ${dur} phút trên EngBoost!`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

export function buildVocabCsvContent(allVocab: readonly VocabItem[]): string {
  const header = 'Term,Type,IPA,Category,Meaning,Example,Note\n';
  const rows = (allVocab || [])
    .map((v) =>
      [v.term, v.type, v.ipa, v.category, v.meaning, v.example, v.note]
        .map((field) => `"${String(field ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n');
  return '\uFEFF' + header + rows;
}
