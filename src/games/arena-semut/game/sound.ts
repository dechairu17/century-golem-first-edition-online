let ctx: AudioContext | null = null;
let muted = false;

export function setArenaMuted(val: boolean) {
  muted = val;
}

export function isArenaMuted(): boolean {
  return muted;
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export const arenaSfx = {
  fire() {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.18);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  },
  boom(big = false) {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const dur = big ? 0.42 : 0.28;
    const bufSize = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 1.8);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 620 : 880, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(big ? 0.22 : 0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(now);
  },
  powerup() {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    [523, 659, 784].forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + i * 0.05);
      g.gain.setValueAtTime(0.07, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.14);
      o.connect(g);
      g.connect(c.destination);
      o.start(now + i * 0.05);
      o.stop(now + i * 0.05 + 0.15);
    });
  },
  heal() {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    [440, 554, 659, 880].forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now + i * 0.06);
      g.gain.setValueAtTime(0.06, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.22);
      o.connect(g);
      g.connect(c.destination);
      o.start(now + i * 0.06);
      o.stop(now + i * 0.06 + 0.24);
    });
  },
  ko() {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    [392, 523, 659, 784, 1046].forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + i * 0.09);
      g.gain.setValueAtTime(0.09, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.3);
      o.connect(g);
      g.connect(c.destination);
      o.start(now + i * 0.09);
      o.stop(now + i * 0.09 + 0.32);
    });
  },
};
