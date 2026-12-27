import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const utils = require('../js/utils.js');
const data = require('../js/data.js');
const stateMod = require('../js/state.js');

test('utils: escapeHtml & escapeAttr protect against XSS payloads', () => {
  const payload = `<img src=x onerror="alert('xss')"> & "test"`;
  const escaped = utils.escapeHtml(payload);
  assert.ok(!escaped.includes('<img'));
  assert.ok(escaped.includes('&lt;img'));
  assert.ok(escaped.includes('&amp;'));
  assert.ok(escaped.includes('&quot;'));
  assert.ok(escaped.includes('&#39;'));

  const attr = utils.escapeAttr("Let's \"go\"\n<script>");
  assert.ok(attr.includes("\\'"));
  assert.ok(attr.includes('&quot;'));
  assert.ok(!attr.includes('\n'));
  assert.ok(!attr.includes('<script>'));
});

test('utils: parseScoreLabel & pickBetterScoreLabel never return NaN', () => {
  assert.deepEqual(utils.parseScoreLabel('14/16'), { score: 14, total: 16, ratio: 14 / 16 });
  assert.deepEqual(utils.parseScoreLabel('8/8 (A)'), { score: 8, total: 8, ratio: 1 });
  assert.equal(utils.parseScoreLabel('NaN'), null);
  assert.equal(utils.parseScoreLabel(null), null);
  assert.equal(utils.parseScoreLabel('bad'), null);

  assert.equal(utils.pickBetterScoreLabel('14/16', '10/16'), '14/16');
  assert.equal(utils.pickBetterScoreLabel('10/16', '15/16'), '15/16');
  assert.equal(utils.pickBetterScoreLabel(null, '8/8 (A)'), '8/8 (A)');
  assert.equal(utils.pickBetterScoreLabel('NaN', '9/10'), '9/10');
  assert.equal(utils.pickBetterScoreLabel(undefined, null), null);
});

test('utils: formatMMSS & cleanCredential handle edge cases safely', () => {
  assert.equal(utils.formatMMSS(0), '00:00');
  assert.equal(utils.formatMMSS(-15), '00:00');
  assert.equal(utils.formatMMSS(NaN), '00:00');
  assert.equal(utils.formatMMSS(75), '01:15');
  assert.equal(utils.formatMMSS(720), '12:00');
  assert.equal(utils.cleanCredential('  ghp_abc 123\r\n  '), 'ghp_abc123');
});

test('utils: extractJsonFromText handles fenced, plain, surrounded, and invalid inputs', () => {
  const fromFence = utils.extractJsonFromText('Here you go:\n```json\n{"vocab":[]}\n```');
  assert.deepEqual(fromFence, { vocab: [] });

  const fromSurrounded = utils.extractJsonFromText('Intro text {"mistakes":[{"wrong":"a","right":"b"}]} trailing');
  assert.deepEqual(fromSurrounded, { mistakes: [{ wrong: 'a', right: 'b' }] });

  assert.equal(utils.extractJsonFromText('   '), null);
  assert.throws(() => utils.extractJsonFromText('not json at all'));
  assert.throws(() => utils.extractJsonFromText('[1, 2, 3]'));
});

test('state: sanitizeState strips invalid fields, NaN scores, and accidental credentials', () => {
  const dirty = {
    token: 'ghp_SECRET_SHOULD_NOT_SURVIVE',
    gistId: 'abc123',
    statusMap: { c1: 'mastered', c2: 'invalid_status', c3: 'review' },
    customVocab: 'not-an-array',
    bestScores: { spotFix: 'NaN', gapFill: '8/8 (A)', reflex: 12345 },
    quizSessions: -5,
    quizTotalRight: 'NaN',
    dailyTargetMinutes: 999,
    speechRate: 4.5,
    dailyReminderTime: 'invalid',
    dailyHistory: {
      '2026-12-22': {
        steps: { vocab: true, quiz: 1, grammar: false, speaking: 0 },
        seconds: 424,
        completed: false,
        speakingChecked: ['0', '2']
      },
      'bad-date': { seconds: 100 }
    }
  };

  const clean = stateMod.sanitizeState(dirty);
  assert.equal('token' in clean, false);
  assert.equal('gistId' in clean, false);
  assert.deepEqual(clean.statusMap, { c1: 'mastered', c3: 'review' });
  assert.deepEqual(clean.customVocab, []);
  assert.equal(clean.bestScores.spotFix, null);
  assert.equal(clean.bestScores.gapFill, '8/8 (A)');
  assert.equal(clean.quizSessions, 0);
  assert.equal(clean.quizTotalRight, 0);
  assert.equal(clean.dailyTargetMinutes, 12);
  assert.equal(clean.speechRate, 1.0);
  assert.equal(clean.dailyReminderTime, '21:00');
  assert.equal('bad-date' in clean.dailyHistory, false);
  assert.deepEqual(clean.dailyHistory['2026-12-22'].speakingChecked, { '0': true, '2': true });
});

test('state: mergeAppStates merges bestScores, speakingChecked objects, notes, custom items without data loss', () => {
  const local = {
    ...stateMod.createDefaultState(),
    updatedAt: '2026-12-27T10:00:00.000Z',
    darkMode: true,
    statusMap: { c1: 'mastered', c2: 'review' },
    bestScores: { spotFix: '12/16', gapFill: null, reflex: '9/10' },
    customVocab: [
      { id: 'custom_1700000000001', term: 'local phrase', meaning: 'cụm local', createdAt: '2026-12-27T09:00:00.000Z' }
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
        speakingSeconds: 10,
        speakingChecked: { '0': true }
      }
    }
  };

  const remote = {
    ...stateMod.createDefaultState(),
    updatedAt: '2026-12-27T08:00:00.000Z',
    darkMode: false,
    statusMap: { c1: 'review', c3: 'mastered' },
    bestScores: { spotFix: '15/16', gapFill: '8/8 (A)', reflex: '7/10' },
    customVocab: [
      { id: 'gem_v_1700000000002', term: 'remote phrase', meaning: 'cụm remote', createdAt: '2026-12-27T09:30:00.000Z' }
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
        speakingSeconds: 45,
        speakingChecked: { '1': true }
      }
    }
  };

  const merged = stateMod.mergeAppStates(local, remote);
  // Local is newer, so c1 stays mastered, c3 from remote is preserved
  assert.equal(merged.statusMap.c1, 'mastered');
  assert.equal(merged.statusMap.c3, 'mastered');
  assert.equal(merged.darkMode, true);
  // Best scores keep the higher score for each mode (never NaN)
  assert.equal(merged.bestScores.spotFix, '15/16');
  assert.equal(merged.bestScores.gapFill, '8/8 (A)');
  assert.equal(merged.bestScores.reflex, '9/10');
  // Custom vocab merged & sorted newest first
  assert.equal(merged.customVocab.length, 2);
  assert.equal(merged.customVocab[0].id, 'gem_v_1700000000002');
  // Daily history ORs all 4 steps -> completed becomes true!
  const day = merged.dailyHistory['2026-12-27'];
  assert.equal(day.completed, true);
  assert.equal(day.seconds, 424);
  assert.equal(day.quizScore, 5);
  assert.equal(day.speakingSeconds, 45);
  assert.equal(day.note, 'I wrote a great English sentence today.');
  assert.deepEqual(day.speakingChecked, { '0': true, '1': true });
});

test('state: computeDisciplineStreak counts consecutive completed days accurately', () => {
  const hist = {
    '2026-12-27': { completed: true },
    '2026-12-26': { completed: true },
    '2026-12-25': { completed: true },
    '2026-12-23': { completed: true }
  };
  const today = new Date(2026, 11, 27);
  assert.equal(stateMod.computeDisciplineStreak(hist, today), 3);

  // If today not finished yet, yesterday's streak remains visible
  const histMidDay = {
    '2026-12-27': { completed: false },
    '2026-12-26': { completed: true },
    '2026-12-25': { completed: true }
  };
  assert.equal(stateMod.computeDisciplineStreak(histMidDay, today), 2);
});

test('state: parseGeminiImportText deduplicates against existing bank & within batch', () => {
  const st = stateMod.createDefaultState();
  const raw = JSON.stringify({
    vocab: [
      { word: 'commute', meaning: 'already exists in default bank' },
      { word: 'circle back', meaning: 'quay lại sau' },
      { word: 'Circle Back', meaning: 'duplicate inside same batch' }
    ],
    grammar: [{ title: 'Test rule', summary: 'desc', rules: [] }],
    mistakes: [{ wrong: 'I very like it.', right: 'I really like it.' }]
  });
  const parsed = stateMod.parseGeminiImportText(raw, st);
  assert.equal(parsed.vocab.length, 3);
  assert.equal(parsed.vocab[0].isDup, true);
  assert.equal(parsed.vocab[0].selected, false);
  assert.equal(parsed.vocab[1].isDup, false);
  assert.equal(parsed.vocab[1].selected, true);
  assert.equal(parsed.vocab[2].isDup, true);
  assert.equal(parsed.vocab[2].selected, false);
  assert.equal(parsed.grammar.length, 1);
  assert.equal(parsed.mistakes.length, 1);
});

test('state: buildIcsReminderContent & data integrity check', () => {
  const ics = stateMod.buildIcsReminderContent('21:30', 15, new Date(2026, 11, 27, 10, 0, 0));
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART:20261227T213000'));
  assert.ok(ics.includes('DTEND:20261227T214500'));
  assert.ok(ics.includes('RRULE:FREQ=DAILY'));
  assert.equal(data.DEFAULT_VOCAB.length, 132);
  assert.equal(data.SPEAKING_CARDS.length, 10);
});
