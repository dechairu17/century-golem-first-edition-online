let audioCtx: AudioContext | null = null;
let muted = false;

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem('cgfe_muted', value ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function loadMutedPref(): boolean {
  try {
    muted = localStorage.getItem('cgfe_muted') === '1';
  } catch {
    muted = false;
  }
  return muted;
}

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
  endFreq?: number,
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  crystal() {
    tone(1046.5, 0.14, 'triangle', 0.06, 0, 1318.5);
    tone(1568, 0.18, 'sine', 0.04, 0.04, 1760);
  },
  card() {
    tone(220, 0.08, 'triangle', 0.045, 0, 150);
  },
  acquire() {
    tone(523.25, 0.12, 'triangle', 0.06, 0);
    tone(659.25, 0.16, 'triangle', 0.06, 0.05);
    tone(783.99, 0.2, 'sine', 0.05, 0.1);
  },
  rest() {
    tone(392, 0.14, 'sine', 0.05, 0);
    tone(329.63, 0.18, 'sine', 0.045, 0.08);
    tone(493.88, 0.24, 'sine', 0.05, 0.15);
  },
  claim() {
    tone(523.25, 0.22, 'triangle', 0.08, 0);
    tone(659.25, 0.24, 'triangle', 0.075, 0.08);
    tone(783.99, 0.28, 'triangle', 0.075, 0.16);
    tone(1046.5, 0.45, 'sine', 0.09, 0.24);
  },
  coin() {
    tone(1396.9, 0.14, 'sine', 0.06, 0);
    tone(1760, 0.25, 'sine', 0.06, 0.07);
  },
  yourTurn() {
    tone(587.33, 0.16, 'sine', 0.05, 0);
    tone(880, 0.24, 'sine', 0.05, 0.09);
  },
  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => tone(n, 0.36 + i * 0.08, 'triangle', 0.08, i * 0.09));
  },
  error() {
    tone(180, 0.12, 'sawtooth', 0.04, 0, 130);
  },
};
