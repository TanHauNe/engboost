// @ts-check
/**
 * Speech Synthesis & Web Audio chime module.
 * Reuses a single AudioContext singleton to prevent browser AudioContext leaks.
 */
(function initEngBoostSpeech(root) {
  'use strict';

  /** @type {AudioContext | null} */
  let sharedAudioCtx = null;

  function getAudioContext() {
    if (sharedAudioCtx) {
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(err => console.warn('AudioContext resume failed:', err));
      }
      return sharedAudioCtx;
    }
    const Ctx = root.AudioContext || root.webkitAudioContext;
    if (!Ctx) return null;
    sharedAudioCtx = new Ctx();
    return sharedAudioCtx;
  }

  /**
   * Speak English text using Web Speech API at the user's configured rate.
   * @param {string} text
   * @param {number} [rate]
   */
  function speakText(text, rate = 1.0) {
    const cleanText = String(text ?? '').trim();
    if (!cleanText) return;
    if (!('speechSynthesis' in root)) {
      root.EngBoostUI?.showToast('Trình duyệt không hỗ trợ phát âm tự động', '⚠️');
      return;
    }
    try {
      root.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = 'en-US';
      utter.rate = Number.isFinite(Number(rate)) ? Number(rate) : 1.0;
      const voices = root.speechSynthesis.getVoices();
      const preferred = voices.find(v => v.lang === 'en-US' && (v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Natural')))
        || voices.find(v => v.lang.startsWith('en-US'))
        || voices.find(v => v.lang.startsWith('en'));
      if (preferred) utter.voice = preferred;
      root.speechSynthesis.speak(utter);
    } catch (err) {
      console.warn('Speech synthesis error:', err);
      root.EngBoostUI?.showToast('Không thể phát âm trên thiết bị này', '⚠️');
    }
  }

  function stopSpeech() {
    if ('speechSynthesis' in root) {
      try {
        root.speechSynthesis.cancel();
      } catch (err) {
        console.warn('Speech cancel error:', err);
      }
    }
  }

  /**
   * Play a gentle feedback chime on step or daily completion.
   * @param {'step' | 'complete'} [type]
   */
  function playChime(type = 'step') {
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

  root.EngBoostSpeech = {
    speakText,
    stopSpeech,
    playChime
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
