// @ts-check
/**
 * Pure utility functions for EngBoost (HTML escaping, dates, score comparison,
 * JSON extraction, clipboard, downloads).
 * Compatible with both browser global (window.EngBoostUtils) and Node.js tests.
 */
(function initEngBoostUtils(root) {
  'use strict';

  /**
   * Escape untrusted text before inserting into HTML markup.
   * @param {unknown} str
   * @returns {string}
   */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Escape text for safe inclusion inside single-quoted JS string literals
   * inside double-quoted HTML attributes (prefer data-* attributes where possible).
   * @param {unknown} str
   * @returns {string}
   */
  function escapeAttr(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n');
  }

  /**
   * Format a local Date object as YYYY-MM-DD (never UTC-shifted).
   * @param {Date} [date]
   * @returns {string}
   */
  function formatLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /**
   * Return today's local date key (YYYY-MM-DD).
   * @returns {string}
   */
  function getTodayKey() {
    return formatLocalDateKey(new Date());
  }

  /**
   * Compute integer day difference between two YYYY-MM-DD date keys (b - a).
   * Returns null if either key is invalid.
   * @param {string | null | undefined} dateA
   * @param {string | null | undefined} dateB
   * @returns {number | null}
   */
  function diffDateKeys(dateA, dateB) {
    if (!isValidDateKey(dateA) || !isValidDateKey(dateB)) return null;
    const [ya, ma, da] = String(dateA).split('-').map(Number);
    const [yb, mb, db] = String(dateB).split('-').map(Number);
    const utcA = Date.UTC(ya, ma - 1, da);
    const utcB = Date.UTC(yb, mb - 1, db);
    return Math.round((utcB - utcA) / 86400000);
  }

  /**
   * Validate YYYY-MM-DD date string.
   * @param {unknown} val
   * @returns {boolean}
   */
  function isValidDateKey(val) {
    return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
  }

  /**
   * Deterministic non-negative hash from a string (e.g. date key).
   * @param {string} str
   * @returns {number}
   */
  function hashString(str) {
    const input = String(str || '');
    let h = 0;
    for (let i = 0; i < input.length; i++) {
      h = (h * 31 + input.charCodeAt(i)) % 100000;
    }
    return Math.abs(h);
  }

  /**
   * Format seconds as MM:SS safely (handles negative, NaN, null).
   * @param {number | null | undefined} sec
   * @returns {string}
   */
  function formatMMSS(sec) {
    const num = Number(sec);
    const s = Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  /**
   * Remove all whitespace and newline characters from credentials (Token, Gist ID).
   * @param {unknown} str
   * @returns {string}
   */
  function cleanCredential(str) {
    return String(str ?? '').replace(/\s+/g, '');
  }

  /**
   * Parse a score label like "14/16", "8/8 (A)", or numeric value into a comparable ratio.
   * Returns null if unparseable or NaN.
   * @param {string | number | null | undefined} label
   * @returns {{ score: number, total: number, ratio: number } | null}
   */
  function parseScoreLabel(label) {
    if (label === null || label === undefined) return null;
    if (typeof label === 'number') {
      return Number.isFinite(label) ? { score: label, total: 100, ratio: label / 100 } : null;
    }
    const text = String(label).trim();
    if (!text || text === 'NaN') return null;
    const match = text.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (!match) return null;
    const score = Number(match[1]);
    const total = Number(match[2]);
    if (!Number.isFinite(score) || !Number.isFinite(total) || total <= 0) return null;
    return { score, total, ratio: score / total };
  }

  /**
   * Return the better of two best-score labels (e.g. "14/16" vs "10/16").
   * Never returns NaN.
   * @param {string | number | null | undefined} a
   * @param {string | number | null | undefined} b
   * @returns {string | null}
   */
  function pickBetterScoreLabel(a, b) {
    const pa = parseScoreLabel(a);
    const pb = parseScoreLabel(b);
    if (!pa && !pb) return null;
    if (pa && !pb) return String(a);
    if (!pa && pb) return String(b);
    if (pb.ratio > pa.ratio) return String(b);
    if (pa.ratio > pb.ratio) return String(a);
    return pb.score >= pa.score ? String(b) : String(a);
  }

  /**
   * Extract a JSON object from raw LLM response text (supports fenced ```json blocks,
   * plain JSON, or text surrounding an outermost { ... } object).
   * @param {string} raw
   * @returns {Record<string, unknown> | null}
   */
  function extractJsonFromText(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return null;

    const candidates = [];
    const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      candidates.push(fenceMatch[1].trim());
    }
    candidates.push(text);

    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidates.push(text.slice(firstBrace, lastBrace + 1));
    }

    let lastError = null;
    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
        lastError = new Error('JSON phải là một object chứa vocab, grammar hoặc mistakes.');
      } catch (err) {
        lastError = err;
      }
    }

    throw new Error(
      lastError instanceof Error && lastError.message
        ? `Không tìm thấy khối JSON hợp lệ (${lastError.message}).`
        : 'Không tìm thấy khối JSON hợp lệ.'
    );
  }

  /**
   * Fisher-Yates unbiased shuffle returning a new array (never mutates input).
   * @template T
   * @param {readonly T[]} arr
   * @returns {T[]}
   */
  function shuffleArray(arr) {
    const copy = Array.from(arr || []);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /**
   * Extract numeric timestamp from createdAt ISO string or ID suffix (e.g. custom_1735000000000).
   * @param {{ createdAt?: string, id?: string }} item
   * @returns {number}
   */
  function getItemTimestamp(item) {
    if (!item || typeof item !== 'object') return 0;
    if (item.createdAt) {
      const parsed = Date.parse(item.createdAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (typeof item.id === 'string') {
      const m = item.id.match(/(\d{13})/);
      if (m) {
        const num = Number(m[1]);
        if (Number.isFinite(num)) return num;
      }
    }
    return 0;
  }

  /**
   * Trigger a file download in the browser and cleanly revoke its object URL.
   * @param {string} content
   * @param {string} filename
   * @param {string} mimeType
   */
  function downloadTextFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Copy text to clipboard using Clipboard API with safe fallback.
   * @param {string} text
   * @returns {Promise<boolean>}
   */
  async function copyToClipboard(text) {
    const value = String(text ?? '');
    if (!value) return false;
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch (clipErr) {
        console.warn('Clipboard API fallback triggered:', clipErr);
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (fallbackErr) {
      console.warn('Fallback clipboard copy failed:', fallbackErr);
      return false;
    }
  }

  const api = {
    escapeHtml,
    escapeAttr,
    formatLocalDateKey,
    getTodayKey,
    diffDateKeys,
    isValidDateKey,
    hashString,
    formatMMSS,
    cleanCredential,
    parseScoreLabel,
    pickBetterScoreLabel,
    extractJsonFromText,
    shuffleArray,
    getItemTimestamp,
    downloadTextFile,
    copyToClipboard
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.EngBoostUtils = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
