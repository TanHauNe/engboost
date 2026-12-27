import { z } from 'zod';
import { parseScoreLabel, isValidDateKey } from '../utils/helpers';

export const ALLOWED_TARGETS = [10, 12, 15] as const;
export const ALLOWED_SPEECH_RATES = [0.8, 1.0] as const;

export const WordStatusSchema = z.enum(['mastered', 'review']);
export type WordStatus = z.infer<typeof WordStatusSchema>;

export const VocabItemSchema = z.object({
  id: z.string().trim().min(1),
  term: z.string().trim().min(1),
  ipa: z.string().trim().default(''),
  type: z.string().trim().default('phr'),
  category: z.string().trim().min(1).default('Giao tiếp Hằng ngày & Small Talk'),
  meaning: z.string().trim().min(1),
  example: z.string().trim().default(''),
  note: z.string().trim().default(''),
  createdAt: z.string().nullable().optional()
});
export type VocabItem = z.infer<typeof VocabItemSchema>;

export const GrammarRuleObjectSchema = z.object({
  pattern: z.string().trim().default(''),
  explanation: z.string().trim().default(''),
  example: z.string().trim().default('')
});
export type GrammarRule = string | z.infer<typeof GrammarRuleObjectSchema>;

export const GrammarItemSchema = z.object({
  id: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1),
  tag: z.string().trim().optional(),
  desc: z.string().trim().optional().default(''),
  summary: z.string().trim().optional(),
  rules: z.array(z.union([z.string().trim(), GrammarRuleObjectSchema])).default([]),
  example: z.string().trim().optional().default(''),
  tip: z.string().trim().optional(),
  createdAt: z.string().nullable().optional()
});
export type GrammarItem = z.infer<typeof GrammarItemSchema>;

export const MistakeItemSchema = z.object({
  id: z.string().trim().min(1).optional(),
  wrong: z.string().trim().min(1),
  right: z.string().trim().min(1),
  tip: z.string().trim().optional().default(''),
  reason: z.string().trim().optional(),
  category: z.string().trim().optional(),
  createdAt: z.string().nullable().optional()
});
export type MistakeItem = z.infer<typeof MistakeItemSchema>;

export const SpeakingCardSchema = z.object({
  id: z.string().trim().min(1),
  tag: z.string().trim().default('Giao tiếp'),
  en: z.string().trim().min(1),
  vi: z.string().trim().default(''),
  bullets: z.array(z.string().trim()).default([]),
  keywords: z.array(z.string().trim()).default([]),
  sample: z.string().trim().default(''),
  createdAt: z.string().nullable().optional()
});
export type SpeakingCardItem = z.infer<typeof SpeakingCardSchema>;

export const DailyStepsSchema = z.object({
  vocab: z.boolean().default(false),
  quiz: z.boolean().default(false),
  grammar: z.boolean().default(false),
  speaking: z.boolean().default(false)
});

const SpeakingCheckedPreprocess = z.preprocess((raw) => {
  if (Array.isArray(raw)) {
    const out: Record<string, boolean> = {};
    for (const k of raw) {
      if (k !== null && k !== undefined) out[String(k)] = true;
    }
    return out;
  }
  if (raw && typeof raw === 'object') {
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v) out[k] = true;
    }
    return out;
  }
  return {};
}, z.record(z.string(), z.boolean()));

const SafeNonNegInt = z.preprocess((v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}, z.number().int().min(0));

export const DailyRecordSchema = z.object({
  steps: z.preprocess(
    (v) => (v && typeof v === 'object' ? v : {}),
    DailyStepsSchema
  ),
  seconds: SafeNonNegInt.default(0),
  completed: z.preprocess((v) => Boolean(v), z.boolean()).default(false),
  note: z.preprocess((v) => (typeof v === 'string' ? v : ''), z.string()).default(''),
  vocabIds: z.preprocess(
    (v) => (Array.isArray(v) ? Array.from(new Set(v.map(String))) : []),
    z.array(z.string())
  ).default([]),
  vocabDoneIds: z.preprocess(
    (v) => (Array.isArray(v) ? Array.from(new Set(v.map(String))) : []),
    z.array(z.string())
  ).default([]),
  quizScore: SafeNonNegInt.default(0),
  quizTotal: z.preprocess((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 5;
  }, z.number().int().positive()).default(5),
  speakingSeconds: SafeNonNegInt.default(0),
  speakingChecked: SpeakingCheckedPreprocess.default({})
});
export type DailyRecord = z.infer<typeof DailyRecordSchema>;

const SafeScoreLabel = z.preprocess((v) => {
  if (v === null || v === undefined) return null;
  return parseScoreLabel(v as string | number) ? String(v) : null;
}, z.string().nullable());

export const BestScoresSchema = z.object({
  spotFix: SafeScoreLabel.default(null),
  gapFill: SafeScoreLabel.default(null),
  reflex: SafeScoreLabel.default(null)
});
export type BestScores = z.infer<typeof BestScoresSchema>;

const SafeDateOrNull = z.preprocess(
  (v) => (isValidDateKey(v) ? String(v) : null),
  z.string().nullable()
);

const SafeIsoOrNull = z.preprocess(
  (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null),
  z.string().nullable()
);

const SafeStatusMap = z.preprocess((raw) => {
  const clean: Record<string, WordStatus> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v === 'mastered' || v === 'review') clean[String(k)] = v;
    }
  }
  return clean;
}, z.record(z.string(), WordStatusSchema));

const SafeDailyHistory = z.preprocess((raw) => {
  const clean: Record<string, DailyRecord> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [dateKey, rec] of Object.entries(raw as Record<string, unknown>)) {
      if (!isValidDateKey(dateKey)) continue;
      const parsed = DailyRecordSchema.safeParse(rec);
      if (parsed.success) clean[dateKey] = parsed.data;
    }
  }
  return clean;
}, z.record(z.string(), DailyRecordSchema));

function sanitizeArray<T>(raw: unknown, itemSchema: z.ZodType<T>): T[] {
  if (!Array.isArray(raw)) return [];
  const result: T[] = [];
  for (const entry of raw) {
    const parsed = itemSchema.safeParse(entry);
    if (parsed.success) result.push(parsed.data);
  }
  return result;
}

const RawVocabNormalizer = z.preprocess((item) => {
  if (!item || typeof item !== 'object') return item;
  const o = item as Record<string, unknown>;
  return {
    id: String(o.id || `custom_${Date.now()}`).trim(),
    term: String(o.term ?? o.word ?? '').trim(),
    ipa: String(o.ipa ?? o.phonetic ?? '').trim(),
    type: String(o.type ?? o.pos ?? 'phr').trim() || 'phr',
    category: String(o.category ?? o.topic ?? 'Giao tiếp Hằng ngày & Small Talk').trim() || 'Giao tiếp Hằng ngày & Small Talk',
    meaning: String(o.meaning ?? '').trim(),
    example: String(o.example ?? '').trim(),
    note: String(o.note ?? '').trim(),
    createdAt: typeof o.createdAt === 'string' && !Number.isNaN(Date.parse(o.createdAt)) ? o.createdAt : null
  };
}, VocabItemSchema);

const RawGrammarNormalizer = z.preprocess((item) => {
  if (!item || typeof item !== 'object') return item;
  const o = item as Record<string, unknown>;
  return {
    id: o.id ? String(o.id).trim() : `gem_g_${Date.now()}`,
    title: String(o.title ?? '').trim(),
    tag: String(o.tag ?? 'Mới nhập').trim() || 'Mới nhập',
    desc: String(o.desc ?? o.summary ?? '').trim(),
    rules: Array.isArray(o.rules) ? o.rules : [],
    example: String(o.example ?? '').trim(),
    tip: String(o.tip ?? '').trim(),
    createdAt: typeof o.createdAt === 'string' && !Number.isNaN(Date.parse(o.createdAt)) ? o.createdAt : null
  };
}, GrammarItemSchema);

const RawMistakeNormalizer = z.preprocess((item) => {
  if (!item || typeof item !== 'object') return item;
  const o = item as Record<string, unknown>;
  return {
    id: o.id ? String(o.id).trim() : `gem_m_${Date.now()}`,
    wrong: String(o.wrong ?? '').trim(),
    right: String(o.right ?? '').trim(),
    tip: String(o.tip ?? o.reason ?? '').trim(),
    category: String(o.category ?? 'Giao tiếp').trim() || 'Giao tiếp',
    createdAt: typeof o.createdAt === 'string' && !Number.isNaN(Date.parse(o.createdAt)) ? o.createdAt : null
  };
}, MistakeItemSchema);

const RawSpeakingNormalizer = z.preprocess((item) => {
  if (!item || typeof item !== 'object') return item;
  const o = item as Record<string, unknown>;
  return {
    id: String(o.id || `sp_${Date.now()}`).trim(),
    tag: String(o.tag ?? 'Giao tiếp').trim() || 'Giao tiếp',
    en: String(o.en ?? '').trim(),
    vi: String(o.vi ?? '').trim(),
    bullets: Array.isArray(o.bullets) ? o.bullets.map((b) => String(b).trim()).filter(Boolean) : [],
    keywords: Array.isArray(o.keywords) ? o.keywords.map((k) => String(k).trim()).filter(Boolean) : [],
    sample: String(o.sample ?? '').trim(),
    createdAt: typeof o.createdAt === 'string' && !Number.isNaN(Date.parse(o.createdAt)) ? o.createdAt : null
  };
}, SpeakingCardSchema);

/**
 * Strict AppState schema with safe coercion & automatic stripping of any
 * sensitive or unrecognized keys (e.g. token, gistId).
 */
export const AppStateSchema = z.object({
  statusMap: SafeStatusMap.default({}),
  customVocab: z.preprocess((v) => sanitizeArray(v, RawVocabNormalizer), z.array(VocabItemSchema)).default([]),
  customGrammar: z.preprocess((v) => sanitizeArray(v, RawGrammarNormalizer), z.array(GrammarItemSchema)).default([]),
  customMistakes: z.preprocess((v) => sanitizeArray(v, RawMistakeNormalizer), z.array(MistakeItemSchema)).default([]),
  customSpeaking: z.preprocess((v) => sanitizeArray(v, RawSpeakingNormalizer), z.array(SpeakingCardSchema)).default([]),
  personalPackImported: z.preprocess((v) => Boolean(v), z.boolean()).default(false),
  importLogs: z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 20) : []),
    z.array(z.string())
  ).default([]),
  bestScores: z.preprocess(
    (v) => (v && typeof v === 'object' ? v : {}),
    BestScoresSchema
  ).default({ spotFix: null, gapFill: null, reflex: null }),
  quizSessions: SafeNonNegInt.default(0),
  quizTotalRight: SafeNonNegInt.default(0),
  quizTotalQ: SafeNonNegInt.default(0),
  streak: z.preprocess((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  }, z.number().int().min(1)).default(1),
  lastStudyDate: SafeDateOrNull.default(null),
  dailyHistory: SafeDailyHistory.default({}),
  dailyTargetMinutes: z.preprocess(
    (v) => (ALLOWED_TARGETS.includes(Number(v) as 10 | 12 | 15) ? Number(v) : 12),
    z.union([z.literal(10), z.literal(12), z.literal(15)])
  ).default(12),
  dailyReminderTime: z.preprocess(
    (v) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v.trim()) ? v.trim() : '21:00'),
    z.string()
  ).default('21:00'),
  darkMode: z.preprocess((v) => Boolean(v), z.boolean()).default(false),
  speechRate: z.preprocess(
    (v) => (ALLOWED_SPEECH_RATES.includes(Number(v) as 0.8 | 1.0) ? Number(v) : 1.0),
    z.union([z.literal(0.8), z.literal(1.0)])
  ).default(1.0),
  updatedAt: SafeIsoOrNull.default(null)
});

export type AppState = z.infer<typeof AppStateSchema>;

export function createDefaultState(): AppState {
  return AppStateSchema.parse({});
}

export function sanitizeState(raw: unknown): AppState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultState();
  }
  const parsed = AppStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : createDefaultState();
}

// =========================================================================
// Form Validation Schemas (Auth & Add Word)
// =========================================================================
export const LoginFormSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ. Vui lòng kiểm tra lại.'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.')
});

export const RegisterFormSchema = z.object({
  displayName: z.string().trim().min(2, 'Tên hiển thị tối thiểu 2 ký tự.').max(50, 'Tên hiển thị tối đa 50 ký tự.'),
  email: z.string().trim().email('Email không hợp lệ. Vui lòng kiểm tra lại.'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.'),
  confirmPassword: z.string().min(6, 'Vui lòng xác nhận mật khẩu.')
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Mật khẩu xác nhận không khớp.',
  path: ['confirmPassword']
});

export const ResetPasswordSchema = z.object({
  email: z.string().trim().email('Vui lòng nhập địa chỉ email hợp lệ để đặt lại mật khẩu.')
});

export const AddWordFormSchema = z.object({
  term: z.string().trim().min(1, 'Vui lòng nhập từ hoặc cụm từ tiếng Anh.').max(120, 'Từ quá dài (tối đa 120 ký tự).'),
  meaning: z.string().trim().min(1, 'Vui lòng nhập nghĩa tiếng Việt.').max(250, 'Nghĩa quá dài (tối đa 250 ký tự).'),
  type: z.string().trim().max(30).default('phr'),
  ipa: z.string().trim().max(80).default(''),
  category: z.string().trim().min(1).default('Giao tiếp Hằng ngày & Small Talk'),
  example: z.string().trim().max(400).default(''),
  note: z.string().trim().max(250).default('')
});

export const BackupFileSchema = z.object({
  version: z.number().optional(),
  exportedAt: z.string().optional(),
  state: z.record(z.string(), z.unknown())
});
