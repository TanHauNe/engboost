/**
 * Pure utility functions for EngBoost (HTML escaping, local date keys,
 * score parsing/comparison, JSON extraction, shuffle, clipboard, downloads).
 */

export function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttr(str: unknown): string {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
}

export function formatLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayKey(): string {
  return formatLocalDateKey(new Date());
}

export function isValidDateKey(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function diffDateKeys(dateA: string | null | undefined, dateB: string | null | undefined): number | null {
  if (!isValidDateKey(dateA) || !isValidDateKey(dateB)) return null;
  const [ya, ma, da] = dateA.split('-').map(Number);
  const [yb, mb, db] = dateB.split('-').map(Number);
  const utcA = Date.UTC(ya, ma - 1, da);
  const utcB = Date.UTC(yb, mb - 1, db);
  return Math.round((utcB - utcA) / 86400000);
}

export function hashString(str: string): number {
  const input = String(str || '');
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) % 100000;
  }
  return Math.abs(h);
}

export function formatMMSS(sec: number | null | undefined): string {
  const num = Number(sec);
  const s = Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function cleanCredential(str: unknown): string {
  return String(str ?? '').replace(/\s+/g, '');
}

export interface ParsedScore {
  score: number;
  total: number;
  ratio: number;
}

export function parseScoreLabel(label: string | number | null | undefined): ParsedScore | null {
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

export function pickBetterScoreLabel(
  a: string | number | null | undefined,
  b: string | number | null | undefined
): string | null {
  const pa = parseScoreLabel(a);
  const pb = parseScoreLabel(b);
  if (!pa && !pb) return null;
  if (pa && !pb) return String(a);
  if (!pa && pb) return String(b);
  if (!pa || !pb) return null;
  if (pb.ratio > pa.ratio) return String(b);
  if (pa.ratio > pb.ratio) return String(a);
  return pb.score >= pa.score ? String(b) : String(a);
}

export function extractJsonFromText(raw: string): Record<string, unknown> | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;

  const candidates: string[] = [];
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

  let lastError: unknown = null;
  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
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

export function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = Array.from(arr || []);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function getItemTimestamp(item: { createdAt?: string | null; id?: string }): number {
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

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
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

export async function copyToClipboard(text: string): Promise<boolean> {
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
