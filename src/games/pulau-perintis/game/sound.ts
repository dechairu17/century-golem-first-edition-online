let muted = false;
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.08, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur);
}

export function isCatanMuted(): boolean { return muted; }
export function setCatanMuted(v: boolean): void { muted = v; }

export const catanSfx = {
  dice: () => { tone(320, 0.06, 'square', 0.05, 0); tone(410, 0.06, 'square', 0.05, 0.07); tone(510, 0.09, 'triangle', 0.07, 0.14); },
  build: () => { tone(220, 0.09, 'triangle', 0.09, 0); tone(330, 0.12, 'triangle', 0.08, 0.05); },
  trade: () => { tone(523, 0.08, 'sine', 0.07, 0); tone(659, 0.12, 'sine', 0.07, 0.07); },
  robber: () => { tone(190, 0.16, 'sawtooth', 0.06, 0); tone(145, 0.22, 'sawtooth', 0.06, 0.12); },
  win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.11)); },
};
