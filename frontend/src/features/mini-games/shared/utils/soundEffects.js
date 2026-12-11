import confetti from 'canvas-confetti';

let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playTone(freq, startOffset, duration, type = 'triangle', volume = 0.08) {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(volume, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + duration);
  } catch {
    // Ignore audio errors when autoplay is restricted
  }
}

export function playCorrectSound() {
  playTone(523.25, 0, 0.12, 'triangle', 0.08);
  playTone(659.25, 0.08, 0.18, 'triangle', 0.09);
}

export function playTickSound(urgent = false) {
  playTone(urgent ? 880 : 660, 0, 0.045, 'sine', urgent ? 0.08 : 0.04);
}

export function playWrongSound() {
  playTone(240, 0, 0.16, 'sawtooth', 0.12);
  playTone(130.81, 0.12, 0.28, 'sawtooth', 0.14);
}

export function triggerWinConfetti() {
  try {
    if (typeof confetti === 'function') {
      confetti({ particleCount: 45, spread: 60, origin: { y: 0.7 } });
    }
  } catch {
    // Ignore confetti errors
  }
}

