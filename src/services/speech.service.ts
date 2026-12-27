/**
 * Speech Synthesis & Web Audio chime service.
 * Reuses a single AudioContext singleton to prevent browser AudioContext leaks.
 */

let sharedAudioCtx: AudioContext | null = null;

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

export function speakText(text: string, rate = 1.0, onUnsupported?: () => void): void {
  const cleanText = String(text ?? '').trim();
  if (!cleanText) return;
  if (!('speechSynthesis' in window)) {
    onUnsupported?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.lang = 'en-US';
    utter.rate = Number.isFinite(rate) ? rate : 1.0;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find(
        (v) => v.lang === 'en-US' && (v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Natural'))
      ) ||
      voices.find((v) => v.lang.startsWith('en-US')) ||
      voices.find((v) => v.lang.startsWith('en'));
    if (preferred) utter.voice = preferred;
    window.speechSynthesis.speak(utter);
  } catch (err) {
    console.warn('Speech synthesis error:', err);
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
