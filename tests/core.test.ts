import { describe, expect, it } from 'vitest';
import { FirebaseError } from 'firebase/app';
import {
  AddWordFormSchema,
  LoginFormSchema,
  RegisterFormSchema,
  createDefaultState,
  sanitizeState
} from '../src/schemas/app.schema';
import {
  buildIcsReminderContent,
  computeDisciplineStreak,
  getAccountStorageKey,
  getMigrationFlagKey,
  hasMeaningfulProgress,
  mergeAppStates,
  mergePersonalCurriculumPack,
  parseGeminiImportText
} from '../src/core/state-ops';
import { DEFAULT_VOCAB, SPEAKING_CARDS } from '../src/data/curriculum';
import { mapFirebaseAuthError } from '../src/services/auth.service';
import {
  cleanCredential,
  escapeAttr,
  escapeHtml,
  extractJsonFromText,
  formatMMSS,
  parseScoreLabel,
  pickBetterScoreLabel
} from '../src/utils/helpers';

describe('Helpers & Security Escaping', () => {
  it('escapes HTML & attributes safely against XSS payloads', () => {
    const payload = `<img src=x onerror="alert('xss')"> & "test"`;
    const escaped = escapeHtml(payload);
    expect(escaped).not.toContain('<img');
    expect(escaped).toContain('&lt;img');
    expect(escaped).toContain('&amp;');
    expect(escaped).toContain('&quot;');
    expect(escaped).toContain('&#39;');

    const attr = escapeAttr("Let's \"go\"\n<script>");
    expect(attr).toContain("\\'");
    expect(attr).not.toContain('\n');
    expect(attr).not.toContain('<script>');
  });

  it('parses and compares score labels without ever returning NaN', () => {
    expect(parseScoreLabel('14/16')).toEqual({ score: 14, total: 16, ratio: 14 / 16 });
    expect(parseScoreLabel('8/8 (A)')).toEqual({ score: 8, total: 8, ratio: 1 });
    expect(parseScoreLabel('NaN')).toBeNull();
    expect(parseScoreLabel(null)).toBeNull();

    expect(pickBetterScoreLabel('14/16', '10/16')).toBe('14/16');
    expect(pickBetterScoreLabel('10/16', '15/16')).toBe('15/16');
    expect(pickBetterScoreLabel(null, '8/8 (A)')).toBe('8/8 (A)');
    expect(pickBetterScoreLabel('NaN', '9/10')).toBe('9/10');
    expect(pickBetterScoreLabel(undefined, null)).toBeNull();
  });

  it('handles MM:SS formatting, credential cleanup, and JSON extraction', () => {
    expect(formatMMSS(0)).toBe('00:00');
    expect(formatMMSS(-15)).toBe('00:00');
    expect(formatMMSS(Number.NaN)).toBe('00:00');
    expect(formatMMSS(720)).toBe('12:00');
    expect(cleanCredential('  ghp_abc 123\r\n  ')).toBe('ghp_abc123');

    expect(extractJsonFromText('Intro\n```json\n{"vocab":[]}\n```')).toEqual({ vocab: [] });
    expect(extractJsonFromText('   ')).toBeNull();
    expect(() => extractJsonFromText('invalid text')).toThrow();
  });
});

describe('Zod Schema Validation & State Sanitization', () => {
  it('validates login, register, and add-word forms accurately', () => {
    expect(LoginFormSchema.safeParse({ email: 'bad-email', password: '123' }).success).toBe(false);
    expect(LoginFormSchema.safeParse({ email: 'user@example.com', password: 'secret123' }).success).toBe(true);

    const mismatch = RegisterFormSchema.safeParse({
      displayName: 'Tấn Hậu',
      email: 'hau@example.com',
      password: 'password1',
      confirmPassword: 'password2'
    });
    expect(mismatch.success).toBe(false);

    const validReg = RegisterFormSchema.safeParse({
      displayName: 'Tấn Hậu',
      email: 'hau@example.com',
      password: 'password1',
      confirmPassword: 'password1'
    });
    expect(validReg.success).toBe(true);

    expect(AddWordFormSchema.safeParse({ term: '', meaning: 'abc' }).success).toBe(false);
    expect(AddWordFormSchema.safeParse({ term: 'touch base', meaning: 'liên lạc nhanh' }).success).toBe(true);
  });

  it('strips invalid fields, NaN scores, and accidental credentials via Zod', () => {
    const dirty = {
      token: 'ghp_SECRET_SHOULD_NOT_SURVIVE',
      gistId: 'abc123',
      statusMap: { c1: 'mastered', c2: 'invalid_status', c3: 'review' },
      customVocab: 'not-an-array',
      bestScores: { spotFix: 'NaN', gapFill: '8/8 (A)', reflex: 'invalid' },
      quizSessions: -5,
      quizTotalRight: 'NaN',
      dailyTargetMinutes: 999,
      speechRate: 4.5,
      dailyReminderTime: 'invalid',
      dailyHistory: {
        '2026-12-27': {
          steps: { vocab: true, quiz: false, grammar: false, speaking: false },
          seconds: 424,
          completed: false,
          speakingChecked: ['0', '2']
        },
        'bad-date': { seconds: 100 }
      }
    };

    const clean = sanitizeState(dirty);
    expect('token' in clean).toBe(false);
    expect('gistId' in clean).toBe(false);
    expect(clean.statusMap).toEqual({ c1: 'mastered', c3: 'review' });
    expect(clean.customVocab).toEqual([]);
    expect(clean.bestScores.spotFix).toBeNull();
    expect(clean.bestScores.gapFill).toBe('8/8 (A)');
    expect(clean.dailyTargetMinutes).toBe(12);
    expect(clean.speechRate).toBe(1.0);
    expect(clean.dailyReminderTime).toBe('21:00');
    expect('bad-date' in clean.dailyHistory).toBe(false);
    expect(clean.dailyHistory['2026-12-27'].speakingChecked).toEqual({ '0': true, '2': true });
  });
});

describe('Account Isolation, Smart Merge & Curriculum Integrity', () => {
  it('isolates storage keys per account uid and detects meaningful local progress', () => {
    expect(getAccountStorageKey('uid_user_a')).not.toBe(getAccountStorageKey('uid_user_b'));
    expect(getAccountStorageKey(null)).toBe('engboost_v2_state_guest');
    expect(getMigrationFlagKey('uid_user_a')).toBe('engboost_migrated_legacy_to_uid_user_a');

    const empty = createDefaultState();
    expect(hasMeaningfulProgress(empty)).toBe(false);
    expect(hasMeaningfulProgress({ ...empty, statusMap: { c1: 'mastered' } })).toBe(true);
  });

  it('merges local and remote account states without losing progress', () => {
    const local = {
      ...createDefaultState(),
      updatedAt: '2026-12-27T10:00:00.000Z',
      darkMode: true,
      statusMap: { c1: 'mastered' as const, c2: 'review' as const },
      bestScores: { spotFix: '12/16', gapFill: null, reflex: '9/10' },
      customVocab: [
        {
          id: 'custom_1700000000001',
          term: 'local phrase',
          ipa: '',
          type: 'phr',
          category: 'Công việc & IT hằng ngày',
          meaning: 'cụm local',
          example: '',
          note: '',
          createdAt: '2026-12-27T09:00:00.000Z'
        }
      ],
      dailyHistory: {
        '2026-12-27': {
          steps: { vocab: true, quiz: false, grammar: false, speaking: false },
          seconds: 424,
          completed: false,
          note: '',
          vocabIds: ['c1', 'c2', 'c3'],
          vocabDoneIds: ['c1', 'c2'],
          quizScore: 3,
          quizTotal: 5,
          speakingSeconds: 10,
          speakingChecked: { '0': true }
        }
      }
    };

    const remote = {
      ...createDefaultState(),
      updatedAt: '2026-12-27T08:00:00.000Z',
      darkMode: false,
      statusMap: { c1: 'review' as const, c3: 'mastered' as const },
      bestScores: { spotFix: '15/16', gapFill: '8/8 (A)', reflex: '7/10' },
      customVocab: [
        {
          id: 'gem_v_1700000000002',
          term: 'remote phrase',
          ipa: '',
          type: 'phr',
          category: 'Công việc & IT hằng ngày',
          meaning: 'cụm remote',
          example: '',
          note: '',
          createdAt: '2026-12-27T09:30:00.000Z'
        }
      ],
      dailyHistory: {
        '2026-12-27': {
          steps: { vocab: false, quiz: true, grammar: true, speaking: true },
          seconds: 300,
          completed: false,
          note: 'I wrote a great English sentence today.',
          vocabIds: ['c1', 'c4', 'c5'],
          vocabDoneIds: ['c1'],
          quizScore: 5,
          quizTotal: 5,
          speakingSeconds: 45,
          speakingChecked: { '1': true }
        }
      }
    };

    const merged = mergeAppStates(local, remote);
    expect(merged.statusMap.c1).toBe('mastered');
    expect(merged.statusMap.c3).toBe('mastered');
    expect(merged.bestScores).toEqual({ spotFix: '15/16', gapFill: '8/8 (A)', reflex: '9/10' });
    expect(merged.customVocab).toHaveLength(2);
    expect(merged.customVocab[0].id).toBe('gem_v_1700000000002');
    expect(merged.dailyHistory['2026-12-27'].completed).toBe(true);
    expect(merged.dailyHistory['2026-12-27'].speakingChecked).toEqual({ '0': true, '1': true });
  });

  it('maps Firebase Auth error codes to clear Vietnamese messages', () => {
    expect(mapFirebaseAuthError(new FirebaseError('auth/invalid-credential', 'bad'))).toContain('Email hoặc mật khẩu');
    expect(mapFirebaseAuthError(new FirebaseError('auth/email-already-in-use', 'dup'))).toContain('đã được đăng ký');
    expect(mapFirebaseAuthError(new FirebaseError('auth/network-request-failed', 'net'))).toContain('Mất kết nối mạng');
  });

  it('computes streak, deduplicates Gemini import, builds ICS & verifies curriculum counts', () => {
    const today = new Date(2026, 11, 27);
    const hist = {
      '2026-12-27': { ...sanitizeState({}).dailyHistory['2026-12-27'], completed: true, steps: { vocab: true, quiz: true, grammar: true, speaking: true }, seconds: 720, note: '', vocabIds: [], vocabDoneIds: [], quizScore: 5, quizTotal: 5, speakingSeconds: 60, speakingChecked: {} },
      '2026-12-26': { completed: true, steps: { vocab: true, quiz: true, grammar: true, speaking: true }, seconds: 720, note: '', vocabIds: [], vocabDoneIds: [], quizScore: 5, quizTotal: 5, speakingSeconds: 60, speakingChecked: {} }
    };
    expect(computeDisciplineStreak(hist, today)).toBe(2);

    const seededState = mergePersonalCurriculumPack(createDefaultState());
    expect(seededState.personalPackImported).toBe(true);
    expect(seededState.customVocab).toHaveLength(132);
    expect(seededState.customMistakes).toHaveLength(16);
    expect(seededState.customGrammar).toHaveLength(6);
    expect(seededState.customSpeaking).toHaveLength(10);
    // Calling mergePersonalCurriculumPack again is idempotent (zero duplicates)
    const seededAgain = mergePersonalCurriculumPack(seededState);
    expect(seededAgain.customVocab).toHaveLength(132);

    const parsed = parseGeminiImportText(
      JSON.stringify({
        vocab: [
          { word: 'commute', meaning: 'exists' },
          { word: 'circle back', meaning: 'quay lại sau' },
          { word: 'Circle Back', meaning: 'dup' }
        ]
      }),
      seededState
    );
    expect(parsed.vocab.map((v) => v.isDup)).toEqual([true, false, true]);

    const ics = buildIcsReminderContent('21:30', 15, new Date(2026, 11, 27, 10, 0, 0));
    expect(ics).toContain('DTSTART:20261227T213000');
    expect(DEFAULT_VOCAB).toHaveLength(132);
    expect(SPEAKING_CARDS).toHaveLength(10);
  });
});
