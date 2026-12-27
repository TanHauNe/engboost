/**
 * Cross-platform Speech Synthesis & Web Audio chime service.
 * Hardened for iOS Safari & iPhone Standalone PWA:
 * - Never calls speechSynthesis.cancel() blindly when idle (avoids iOS silent-drop bug)
 * - Keeps strong reference to active SpeechSynthesisUtterance (prevents WebKit GC)
 * - Normalizes iOS underscore locales (en_US -> en-US) and prefers localService voices
 * - Automatically retries / falls back to HTML5 Audio pronunciation if iOS speechSynthesis stalls
 * - Reuses a single AudioContext singleton to prevent browser AudioContext leaks
 */

let sharedAudioCtx: AudioContext | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let activeUtterance: SpeechSynthesisUtterance | null = null;
let fallbackAudio: HTMLAudioElement | null = null;
let watchdogTimer: number | null = null;
let speechSeq = 0;

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

function getAudioContext(): AudioContext | null {
  if (sharedAudioCtx) {
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch((err) => console.warn('AudioContext resume failed:', err));
    }
    return sharedAudioCtx;
  }
  const Ctx = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
  if (!Ctx) return null;
  sharedAudioCtx = new Ctx();
  return sharedAudioCtx;
}

function normalizeLang(lang: string): string {
  return String(lang || '').replace('_', '-').toLowerCase();
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list && list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

export function initSpeechVoices(): void {
  if (!('speechSynthesis' in window)) return;
  refreshVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    refreshVoices();
  };
}

function pickBestEnglishVoice(): SpeechSynthesisVoice | null {
  const voices = refreshVoices();
  if (!voices.length) return null;

  const isEnUs = (v: SpeechSynthesisVoice) => normalizeLang(v.lang) === 'en-us';
  const isEn = (v: SpeechSynthesisVoice) => normalizeLang(v.lang).startsWith('en');

  // Prefer reliable local voices on iOS/mobile so offline & Safari never stall on remote voices
  return (
    voices.find((v) => isEnUs(v) && v.localService && /samantha|alex|allison|ava|google|natural/i.test(v.name)) ||
    voices.find((v) => isEnUs(v) && v.localService) ||
    voices.find((v) => isEnUs(v) && /google|samantha|natural/i.test(v.name)) ||
    voices.find((v) => isEnUs(v)) ||
    voices.find((v) => isEn(v) && v.localService) ||
    voices.find((v) => isEn(v)) ||
    null
  );
}

function stopFallbackAudio(): void {
  if (fallbackAudio) {
    fallbackAudio.pause();
    fallbackAudio.currentTime = 0;
  }
}

function playFallbackAudio(text: string, rate: number, onFail?: () => void): void {
  try {
    stopFallbackAudio();
    // US English MP3 pronunciation fallback (works on iOS PWA & even when Web Speech daemon stalls)
    const encoded = encodeURIComponent(text.slice(0, 220));
    const url = `https://dict.youdao.com/dictvoice?audio=${encoded}&type=2`;
    const audio = new Audio(url);
    audio.playbackRate = Number.isFinite(rate) ? Math.min(1.5, Math.max(0.5, rate)) : 1.0;
    audio.setAttribute('playsinline', 'true');
    fallbackAudio = audio;
    audio.play().catch((err) => {
      console.warn('Fallback audio playback failed:', err);
      onFail?.();
    });
  } catch (err) {
    console.warn('Fallback audio setup failed:', err);
    onFail?.();
  }
}

function clearWatchdog(): void {
  if (watchdogTimer !== null) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

function clearActiveUtterance(): void {
  if (activeUtterance) {
    activeUtterance.onstart = null;
    activeUtterance.onend = null;
    activeUtterance.onerror = null;
    activeUtterance = null;
  }
}

export function speakText(text: string, rate = 1.0, onError?: (reason: string) => void): void {
  const cleanText = String(text ?? '').trim();
  if (!cleanText) return;

  const safeRate = Number.isFinite(rate) ? Math.min(1.5, Math.max(0.5, rate)) : 1.0;
  const currentSeq = ++speechSeq;
  clearWatchdog();
  clearActiveUtterance();
  stopFallbackAudio();

  const notifyMobileAudioHint = () => {
    onError?.('Không phát được âm thanh. Trên iPhone, hãy tắt Chế độ im lặng (nút gạt/Action) và tăng âm lượng nhé!');
  };

  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    playFallbackAudio(cleanText, safeRate, notifyMobileAudioHint);
    return;
  }

  try {
    const synth = window.speechSynthesis;

    // On iOS Safari, calling cancel() when idle silently drops the next utterance.
    // Only cancel when actually speaking or queued.
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }

    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.lang = 'en-US';
    utter.rate = safeRate;
    utter.pitch = 1.0;
    utter.volume = 1.0;

    const preferred = pickBestEnglishVoice();
    if (preferred) {
      utter.voice = preferred;
      utter.lang = preferred.lang || 'en-US';
    }

    let started = false;

    utter.onstart = () => {
      if (currentSeq !== speechSeq) return;
      started = true;
      clearWatchdog();
    };

    utter.onend = () => {
      if (currentSeq !== speechSeq) return;
      clearWatchdog();
      activeUtterance = null;
    };

    utter.onerror = (ev) => {
      if (currentSeq !== speechSeq) return;
      clearWatchdog();
      activeUtterance = null;
      const errCode = ev.error || '';
      if (errCode === 'interrupted' || errCode === 'canceled') return;
      console.warn('Web Speech error, switching to audio fallback:', errCode);
      playFallbackAudio(cleanText, safeRate, notifyMobileAudioHint);
    };

    // Keep strong reference so WebKit does not GC the utterance before playback finishes
    activeUtterance = utter;
    synth.speak(utter);

    // iOS PWA watchdog: if WebKit speech daemon silently hangs and never starts, fall back to HTML5 audio
    watchdogTimer = window.setTimeout(() => {
      if (currentSeq !== speechSeq || started) return;
      if (!synth.speaking) {
        console.warn('Web Speech did not start on device; using HTML5 audio fallback.');
        playFallbackAudio(cleanText, safeRate, notifyMobileAudioHint);
      }
    }, 650);
  } catch (err) {
    console.warn('Speech synthesis exception:', err);
    playFallbackAudio(cleanText, safeRate, notifyMobileAudioHint);
  }
}

export function playChime(type: 'step' | 'complete' = 'step'): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const notes = type === 'complete' ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const startAt = ctx.currentTime + idx * 0.11;
      gain.gain.setValueAtTime(0.08, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.26);
    });
  } catch (err) {
    console.warn('Audio chime skipped:', err);
  }
}
