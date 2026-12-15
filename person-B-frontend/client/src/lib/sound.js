/**
 * Tiny synth sound effects with the Web Audio API (Day 4). No audio files to ship.
 * Muted state persists in localStorage. Browsers only allow audio after a user gesture,
 * which is fine because every sound here follows a click (ready, submit…).
 */
const KEY = 'cb_muted';
let ctx = null;

export const sound = {
  get muted() {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  },
  set muted(v) {
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* ignore */ }
  },
};

function tone(freq, start, dur, type = 'sine', gain = 0.08) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur);
}

const PATTERNS = {
  tick: [[660, 0, 0.12]],
  start: [[880, 0, 0.1], [1320, 0.1, 0.25]],
  pass: [[784, 0, 0.1], [1047, 0.1, 0.18]],
  fail: [[220, 0, 0.18, 'square', 0.04]],
  win: [[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.4]],
  lose: [[392, 0, 0.25, 'triangle'], [330, 0.25, 0.25, 'triangle'], [262, 0.5, 0.45, 'triangle']],
};

export function play(name) {
  if (sound.muted || typeof window === 'undefined') return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    for (const [f, s, d, t, g] of PATTERNS[name] ?? []) tone(f, s, d, t, g);
  } catch {
    /* audio not available: stay silent */
  }
}
