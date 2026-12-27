// @ts-check
/**
 * State schema, strict validation/sanitization, smart merge, selectors,
 * bulk/Gemini parsers, streak computation, and export builders.
 * Pure functions — zero direct DOM dependencies; testable directly in Node.js.
 */
(function initEngBoostState(root) {
  'use strict';

  /** @type {typeof import('./utils')} */
  const utils = typeof module !== 'undefined' && module.exports
    ? require('./utils.js')
    : root.EngBoostUtils;

  /** @type {typeof import('./data')} */
  const data = typeof module !== 'undefined' && module.exports
    ? require('./data.js')
    : root.EngBoostData;

  const STORAGE_KEY = 'engboost_v2_state';
  const ALLOWED_TARGETS = [10, 12, 15];
  const ALLOWED_SPEECH_RATES = [0.8, 1.0];

  function createDefaultState() {
    return {
      statusMap: {},
      customVocab: [],
      customGrammar: [],
      customMistakes: [],
      importLogs: [],
      bestScores: { spotFix: null, gapFill: null, reflex: null },
      quizSessions: 0,
      quizTotalRight: 0,
      quizTotalQ: 0,
      streak: 1,
      lastStudyDate: null,
      dailyHistory: {},
      dailyTargetMinutes: 12,
      dailyReminderTime: '21:00',
      darkMode: false,
      speechRate: 1.0,
      updatedAt: null
    };
  }

  function sanitizeVocabItem(item, fallbackIdx = 0) {
    if (!item || typeof item !== 'object') return null;
    const term = String(item.term || item.word || '').trim();
    const meaning = String(item.meaning || '').trim();
    if (!term || !meaning) return null;
    const id = String(item.id || `custom_${Date.now()}_${fallbackIdx}`).trim();
    return {
      id,
      term,
      ipa: String(item.ipa || item.phonetic || '').trim(),
      type: String(item.type || item.pos || 'phr').trim(),
      category: String(item.category || item.topic || 'Giao tiếp Hằng ngày & Small Talk').trim(),
      meaning,
      example: String(item.example || '').trim(),
      note: String(item.note || '').trim(),
      createdAt: typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
        ? item.createdAt
        : null
    };
  }

  function sanitizeGrammarItem(item, fallbackIdx = 0) {
    if (!item || typeof item !== 'object') return null;
    const title = String(item.title || '').trim();
    if (!title) return null;
    const id = String(item.id || `gem_g_${Date.now()}_${fallbackIdx}`).trim();
    const rules = Array.isArray(item.rules)
      ? item.rules.filter(r => typeof r === 'string' || (r && typeof r === 'object')).map(r => {
          if (typeof r === 'string') return r.trim();
          return {
            pattern: String(r.pattern || '').trim(),
            explanation: String(r.explanation || '').trim(),
            example: String(r.example || '').trim()
          };
        })
      : [];
    return {
      id,
      title,
      tag: String(item.tag || 'Mới nhập').trim(),
      desc: String(item.desc || item.summary || '').trim(),
      rules,
      example: String(item.example || '').trim(),
      tip: String(item.tip || '').trim(),
      createdAt: typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
        ? item.createdAt
        : null
    };
  }

  function sanitizeMistakeItem(item, fallbackIdx = 0) {
    if (!item || typeof item !== 'object') return null;
    const wrong = String(item.wrong || '').trim();
    const right = String(item.right || '').trim();
    if (!wrong || !right) return null;
    const id = String(item.id || `gem_m_${Date.now()}_${fallbackIdx}`).trim();
    return {
      id,
      wrong,
      right,
      tip: String(item.tip || item.reason || '').trim(),
      category: String(item.category || 'Giao tiếp').trim(),
      createdAt: typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
        ? item.createdAt
        : null
    };
  }

  function sanitizeSpeakingChecked(raw) {
    if (Array.isArray(raw)) {
      const obj = {};
      raw.forEach(k => {
        if (k !== null && k !== undefined) obj[String(k)] = true;
      });
      return obj;
    }
    if (raw && typeof raw === 'object') {
      const obj = {};
      Object.entries(raw).forEach(([k, v]) => {
        if (v) obj[k] = true;
      });
      return obj;
    }
    return {};
  }

  function sanitizeDailyRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rawSteps = raw.steps && typeof raw.steps === 'object' ? raw.steps : {};
    const seconds = Number(raw.seconds);
    const quizScore = Number(raw.quizScore);
    const quizTotal = Number(raw.quizTotal);
    const speakingSeconds = Number(raw.speakingSeconds);
    return {
      steps: {
        vocab: Boolean(rawSteps.vocab),
        quiz: Boolean(rawSteps.quiz),
        grammar: Boolean(rawSteps.grammar),
        speaking: Boolean(rawSteps.speaking)
      },
      seconds: Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0,
      completed: Boolean(raw.completed),
      note: typeof raw.note === 'string' ? raw.note : '',
      vocabIds: Array.isArray(raw.vocabIds) ? Array.from(new Set(raw.vocabIds.map(String))) : [],
      vocabDoneIds: Array.isArray(raw.vocabDoneIds) ? Array.from(new Set(raw.vocabDoneIds.map(String))) : [],
      quizScore: Number.isFinite(quizScore) && quizScore >= 0 ? Math.floor(quizScore) : 0,
      quizTotal: Number.isFinite(quizTotal) && quizTotal > 0 ? Math.floor(quizTotal) : 5,
      speakingSeconds: Number.isFinite(speakingSeconds) && speakingSeconds >= 0 ? Math.floor(speakingSeconds) : 0,
      speakingChecked: sanitizeSpeakingChecked(raw.speakingChecked)
    };
  }

  /**
   * Validate and sanitize untrusted state from localStorage, backup JSON, or Cloud Gist.
   * Strips any unknown credential fields (like token/gistId) and repairs NaN/corrupt shapes.
   * @param {unknown} raw
   */
  function sanitizeState(raw) {
    const base = createDefaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    const src = /** @type {Record<string, any>} */ (raw);

    const statusMap = {};
    if (src.statusMap && typeof src.statusMap === 'object' && !Array.isArray(src.statusMap)) {
      Object.entries(src.statusMap).forEach(([k, v]) => {
        if (v === 'mastered' || v === 'review') statusMap[String(k)] = v;
      });
    }

    const customVocab = Array.isArray(src.customVocab)
      ? src.customVocab.map((it, i) => sanitizeVocabItem(it, i)).filter(Boolean)
      : [];

    const customGrammar = Array.isArray(src.customGrammar)
      ? src.customGrammar.map((it, i) => sanitizeGrammarItem(it, i)).filter(Boolean)
      : [];

    const customMistakes = Array.isArray(src.customMistakes)
      ? src.customMistakes.map((it, i) => sanitizeMistakeItem(it, i)).filter(Boolean)
      : [];

    const importLogs = Array.isArray(src.importLogs)
      ? src.importLogs
          .filter(x => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 20)
      : [];

    const rawBest = src.bestScores && typeof src.bestScores === 'object' ? src.bestScores : {};
    const bestScores = {
      spotFix: utils.parseScoreLabel(rawBest.spotFix) ? String(rawBest.spotFix) : null,
      gapFill: utils.parseScoreLabel(rawBest.gapFill) ? String(rawBest.gapFill) : null,
      reflex: utils.parseScoreLabel(rawBest.reflex) ? String(rawBest.reflex) : null
    };

    const dailyHistory = {};
    if (src.dailyHistory && typeof src.dailyHistory === 'object' && !Array.isArray(src.dailyHistory)) {
      Object.entries(src.dailyHistory).forEach(([dateKey, rec]) => {
        if (!utils.isValidDateKey(dateKey)) return;
        const clean = sanitizeDailyRecord(rec);
        if (clean) dailyHistory[dateKey] = clean;
      });
    }

    const numOrZero = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    };

    const targetMin = ALLOWED_TARGETS.includes(Number(src.dailyTargetMinutes))
      ? Number(src.dailyTargetMinutes)
      : 12;

    const speechRate = ALLOWED_SPEECH_RATES.includes(Number(src.speechRate))
      ? Number(src.speechRate)
      : 1.0;

    const reminderRaw = typeof src.dailyReminderTime === 'string' ? src.dailyReminderTime.trim() : '';
    const dailyReminderTime = /^\d{2}:\d{2}$/.test(reminderRaw) ? reminderRaw : '21:00';

    const streakNum = Number(src.streak);

    return {
      statusMap,
      customVocab,
      customGrammar,
      customMistakes,
      importLogs,
      bestScores,
      quizSessions: numOrZero(src.quizSessions),
      quizTotalRight: numOrZero(src.quizTotalRight),
      quizTotalQ: numOrZero(src.quizTotalQ),
      streak: Number.isFinite(streakNum) && streakNum >= 1 ? Math.floor(streakNum) : 1,
      lastStudyDate: utils.isValidDateKey(src.lastStudyDate) ? src.lastStudyDate : null,
      dailyHistory,
      dailyTargetMinutes: targetMin,
      dailyReminderTime,
      darkMode: Boolean(src.darkMode),
      speechRate,
      updatedAt: typeof src.updatedAt === 'string' && !Number.isNaN(Date.parse(src.updatedAt))
        ? src.updatedAt
        : null
    };
  }

  function mergeById(localArr = [], remoteArr = []) {
    const map = new Map();
    const order = new Map();
    let seq = 0;

    // Insert local first so local preserves recency tie-breaks, then remote if newer or missing
    for (const item of localArr) {
      if (item && item.id) {
        map.set(item.id, item);
        order.set(item.id, seq++);
      }
    }
    for (const item of remoteArr) {
      if (item && item.id) {
        const existing = map.get(item.id);
        if (!existing || utils.getItemTimestamp(item) > utils.getItemTimestamp(existing)) {
          map.set(item.id, item);
        }
        if (!order.has(item.id)) {
          order.set(item.id, seq++);
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const ta = utils.getItemTimestamp(a);
      const tb = utils.getItemTimestamp(b);
      if (tb !== ta) return tb - ta;
      return (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
    });
  }

  function mergeDailyHistory(localHist = {}, remoteHist = {}, localNewer = true) {
    const merged = {};
    const allDates = new Set([...Object.keys(localHist || {}), ...Object.keys(remoteHist || {})]);

    allDates.forEach(date => {
      if (!utils.isValidDateKey(date)) return;
      const l = sanitizeDailyRecord(localHist[date]);
      const r = sanitizeDailyRecord(remoteHist[date]);
      if (!l && !r) return;
      if (!l) { merged[date] = r; return; }
      if (!r) { merged[date] = l; return; }

      const steps = {
        vocab: Boolean(l.steps.vocab || r.steps.vocab),
        quiz: Boolean(l.steps.quiz || r.steps.quiz),
        grammar: Boolean(l.steps.grammar || r.steps.grammar),
        speaking: Boolean(l.steps.speaking || r.steps.speaking)
      };

      const vocabDoneIds = Array.from(new Set([...l.vocabDoneIds, ...r.vocabDoneIds]));
      // Keep the primary deck from whichever record has more vocab progress (or newer),
      // ensuring every completed word ID is represented without doubling the quota.
      const baseVocabIds = r.vocabDoneIds.length > l.vocabDoneIds.length
        ? r.vocabIds
        : (l.vocabDoneIds.length > r.vocabDoneIds.length ? l.vocabIds : (localNewer ? l.vocabIds : r.vocabIds));
      const vocabIds = Array.from(new Set([...baseVocabIds, ...vocabDoneIds]));

      const speakingChecked = { ...r.speakingChecked, ...l.speakingChecked };

      const lNote = l.note.trim();
      const rNote = r.note.trim();
      const note = (lNote && rNote) ? (localNewer ? lNote : rNote) : (lNote || rNote);

      const completed = Boolean(
        l.completed || r.completed ||
        (steps.vocab && steps.quiz && steps.grammar && steps.speaking)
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
    });

    return merged;
  }

  /**
   * Smart-merge two states (local and remote) without losing progress from either device.
   */
  function mergeAppStates(localRaw, remoteRaw) {
    const local = sanitizeState(localRaw);
    const remote = sanitizeState(remoteRaw);

    const lTime = local.updatedAt ? Date.parse(local.updatedAt) : 0;
    const rTime = remote.updatedAt ? Date.parse(remote.updatedAt) : 0;
    const localNewer = lTime >= rTime;

    const statusMap = localNewer
      ? { ...remote.statusMap, ...local.statusMap }
      : { ...local.statusMap, ...remote.statusMap };

    const mergedImportLogs = Array.from(
      new Set([...(localNewer ? local.importLogs : remote.importLogs), ...(localNewer ? remote.importLogs : local.importLogs)])
    ).slice(0, 20);

    const lastStudyDate = [local.lastStudyDate, remote.lastStudyDate]
      .filter(Boolean)
      .sort()
      .pop() || null;

    const preferredPrefs = localNewer ? local : remote;

    return {
      statusMap,
      customVocab: mergeById(local.customVocab, remote.customVocab),
      customGrammar: mergeById(local.customGrammar, remote.customGrammar),
      customMistakes: mergeById(local.customMistakes, remote.customMistakes),
      importLogs: mergedImportLogs,
      dailyHistory: mergeDailyHistory(local.dailyHistory, remote.dailyHistory, localNewer),
      bestScores: {
        spotFix: utils.pickBetterScoreLabel(local.bestScores.spotFix, remote.bestScores.spotFix),
        gapFill: utils.pickBetterScoreLabel(local.bestScores.gapFill, remote.bestScores.gapFill),
        reflex: utils.pickBetterScoreLabel(local.bestScores.reflex, remote.bestScores.reflex)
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

  /**
   * Compare two states ignoring updatedAt timestamp to detect whether a sync push is needed.
   */
  function areStatesEqualIgnoringTimestamp(a, b) {
    const cleanA = { ...sanitizeState(a), updatedAt: null };
    const cleanB = { ...sanitizeState(b), updatedAt: null };
    return JSON.stringify(cleanA) === JSON.stringify(cleanB);
  }

  function getDailyWordQuota(targetMinutes) {
    const m = Number(targetMinutes) || 12;
    if (m <= 10) return 6;
    if (m >= 15) return 10;
    return 8;
  }

  function getAllVocab(state) {
    return [...(state.customVocab || []), ...data.DEFAULT_VOCAB];
  }

  function getAllCategories(state) {
    const set = new Set(data.CATEGORIES);
    (state.customVocab || []).forEach(v => {
      if (v && v.category && v.category.trim()) set.add(v.category.trim());
    });
    return Array.from(set);
  }

  function getAllMistakes(state) {
    return [...(state.customMistakes || []), ...data.MISTAKES_DATA];
  }

  function getAllGrammar(state) {
    return [...(state.customGrammar || []), ...data.CORE_GRAMMAR_DATA];
  }

  function getAllSpotFixQuestions(state) {
    const customQs = (state.customMistakes || [])
      .filter(m => m && m.wrong && m.right && m.wrong.trim() !== m.right.trim())
      .map(m => {
        const right = m.right.trim();
        const wrong = m.wrong.trim();
        const words = right.split(/\s+/);
        let altDistractor = words.length > 2
          ? `${words.slice(0, -1).join(' ')} (sai cấu trúc)`
          : `${wrong} (không cần sửa)`;
        if (altDistractor === right || altDistractor === wrong) {
          altDistractor = `${wrong} — giữ nguyên`;
        }
        const uniqueOpts = Array.from(new Set([right, `${wrong.replace(/\.$/, '')} (giữ nguyên)`, altDistractor]))
          .sort((a, b) => a.localeCompare(b));
        return {
          wrong,
          options: uniqueOpts,
          answer: uniqueOpts.indexOf(right),
          explain: m.tip || m.reason || 'Lỗi giao tiếp mới nhập từ Gemini.'
        };
      });
    return [...customQs, ...data.SPOT_FIX_QUESTIONS];
  }

  function createTodayRecord(state, dateKey = utils.getTodayKey()) {
    const quota = getDailyWordQuota(state.dailyTargetMinutes);
    const all = getAllVocab(state);
    const seed = utils.hashString(dateKey);
    const reviewWords = all.filter(v => state.statusMap[v.id] === 'review');
    const newWords = all.filter(v => !state.statusMap[v.id]);
    const masteredWords = all.filter(v => state.statusMap[v.id] === 'mastered');
    const rotate = (arr) => (arr.length ? arr.slice(seed % arr.length).concat(arr.slice(0, seed % arr.length)) : []);
    const picked = [...rotate(reviewWords), ...rotate(newWords), ...rotate(masteredWords)].slice(0, quota);

    return {
      steps: { vocab: false, quiz: false, grammar: false, speaking: false },
      seconds: 0,
      completed: false,
      note: '',
      vocabIds: picked.map(v => v.id),
      vocabDoneIds: [],
      quizScore: 0,
      quizTotal: 5,
      speakingSeconds: 0,
      speakingChecked: {}
    };
  }

  function getDailyDoneCount(rec) {
    if (!rec || !rec.steps) return 0;
    return ['vocab', 'quiz', 'grammar', 'speaking'].filter(k => Boolean(rec.steps[k])).length;
  }

  function computeDisciplineStreak(dailyHistory = {}, todayDate = new Date()) {
    let streak = 0;
    const d = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
    const todayKey = utils.formatLocalDateKey(d);
    if (dailyHistory[todayKey]?.completed) {
      streak++;
    }
    d.setDate(d.getDate() - 1);
    for (let i = 0; i < 365; i++) {
      const k = utils.formatLocalDateKey(d);
      if (dailyHistory[k]?.completed) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  /**
   * Parse Tab- or Pipe-separated bulk vocab lines with duplicate detection against existing terms.
   */
  function parseBulkLines(raw, existingTermsSet = new Set()) {
    const now = Date.now();
    const seen = new Set(existingTermsSet);
    return String(raw || '')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map((line, i) => {
        const parts = line.includes('\t') ? line.split('\t') : line.split('|');
        const term = (parts[0] || '').trim();
        const meaning = (parts[1] || '').trim();
        if (!term || !meaning) return null;
        const norm = term.toLowerCase();
        const isDup = seen.has(norm);
        seen.add(norm);
        const example = (parts[2] || '').trim();
        const catRaw = (parts[3] || '').trim();
        const category = data.CATEGORIES.includes(catRaw) ? catRaw : 'Giao tiếp Hằng ngày & Small Talk';
        return {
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
        };
      })
      .filter(Boolean);
  }

  /**
   * Parse Gemini JSON response into preview items with intra-batch + existing deduplication.
   */
  function parseGeminiImportText(rawText, state) {
    const parsed = utils.extractJsonFromText(rawText);
    if (!parsed) return { vocab: [], grammar: [], mistakes: [] };

    const existingTerms = new Set(getAllVocab(state).map(v => v.term.trim().toLowerCase()));
    const existingGrammar = new Set(getAllGrammar(state).map(g => g.title.trim().toLowerCase()));
    const existingMistakes = new Set(getAllMistakes(state).map(m => m.wrong.trim().toLowerCase()));

    const rawVocab = Array.isArray(parsed.vocab) ? parsed.vocab : [];
    const rawGrammar = Array.isArray(parsed.grammar) ? parsed.grammar : [];
    const rawMistakes = Array.isArray(parsed.mistakes) ? parsed.mistakes : [];

    const vocab = rawVocab
      .map(v => {
        if (!v || typeof v !== 'object') return null;
        const term = String(v.word || v.term || '').trim();
        const meaning = String(v.meaning || '').trim();
        if (!term || !meaning) return null;
        const key = term.toLowerCase();
        const isDup = existingTerms.has(key);
        existingTerms.add(key);
        return {
          term,
          ipa: String(v.phonetic || v.ipa || '').trim(),
          type: String(v.pos || v.type || 'phr').trim(),
          meaning,
          example: String(v.example || '').trim(),
          category: String(v.topic || v.category || 'Giao tiếp Hằng ngày & Small Talk').trim(),
          note: String(v.note || 'Nhập từ Gemini').trim(),
          isDup,
          selected: !isDup
        };
      })
      .filter(Boolean);

    const grammar = rawGrammar
      .map(g => {
        if (!g || typeof g !== 'object') return null;
        const title = String(g.title || '').trim();
        if (!title) return null;
        const key = title.toLowerCase();
        const isDup = existingGrammar.has(key);
        existingGrammar.add(key);
        return {
          title,
          tag: String(g.tag || 'Mới nhập').trim(),
          desc: String(g.summary || g.desc || '').trim(),
          rules: Array.isArray(g.rules) ? g.rules : [],
          example: String(g.example || '').trim(),
          tip: String(g.tip || '').trim(),
          isDup,
          selected: !isDup
        };
      })
      .filter(Boolean);

    const mistakes = rawMistakes
      .map(m => {
        if (!m || typeof m !== 'object') return null;
        const wrong = String(m.wrong || '').trim();
        const right = String(m.right || '').trim();
        if (!wrong || !right) return null;
        const key = wrong.toLowerCase();
        const isDup = existingMistakes.has(key);
        existingMistakes.add(key);
        return {
          wrong,
          right,
          tip: String(m.reason || m.tip || '').trim(),
          category: String(m.category || 'Giao tiếp').trim(),
          isDup,
          selected: !isDup
        };
      })
      .filter(Boolean);

    return { vocab, grammar, mistakes };
  }

  function buildIcsReminderContent(reminderTime = '21:00', targetMinutes = 12, now = new Date()) {
    const [hhRaw, mmRaw] = String(reminderTime || '21:00').split(':');
    const hh = Math.min(23, Math.max(0, parseInt(hhRaw, 10) || 21));
    const mm = Math.min(59, Math.max(0, parseInt(mmRaw, 10) || 0));
    const dur = ALLOWED_TARGETS.includes(Number(targetMinutes)) ? Number(targetMinutes) : 12;

    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
    const end = new Date(start.getTime() + dur * 60000);
    const fmt = (dt) =>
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

  function buildVocabCsvContent(allVocab) {
    const header = 'Term,Type,IPA,Category,Meaning,Example,Note\n';
    const rows = (allVocab || []).map(v =>
      [v.term, v.type, v.ipa, v.category, v.meaning, v.example, v.note]
        .map(field => `"${String(field ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ).join('\n');
    return '\uFEFF' + header + rows;
  }

  const api = {
    STORAGE_KEY,
    createDefaultState,
    sanitizeState,
    sanitizeDailyRecord,
    mergeById,
    mergeDailyHistory,
    mergeAppStates,
    areStatesEqualIgnoringTimestamp,
    getDailyWordQuota,
    getAllVocab,
    getAllCategories,
    getAllMistakes,
    getAllGrammar,
    getAllSpotFixQuestions,
    createTodayRecord,
    getDailyDoneCount,
    computeDisciplineStreak,
    parseBulkLines,
    parseGeminiImportText,
    buildIcsReminderContent,
    buildVocabCsvContent
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.EngBoostState = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
