// Small synthesised sound set: no audio files.
let ctx, out, timer, step = 0, next = 0;
export const sound = { muted: false };

export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = sound.muted ? 0 : 0.5;
      out.connect(ctx.destination);
    }
    ctx.resume();
  } catch { /* the game plays fine silently */ }
}
export function setMuted(m) { sound.muted = m; if (out) out.gain.value = m ? 0 : 0.5; }

function note(freq, at, len, type = 'triangle', vol = 0.2, to = freq) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + len);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + len);
}
const now = () => ctx?.currentTime ?? 0;
const hz = n => 220 * 2 ** (n / 12);

export const sfx = {
  pearl: n => note(hz(24 + [0, 2, 4, 7, 9, 12][n % 6]), now(), 0.14, 'sine', 0.22),
  step: () => note(420, now(), 0.12, 'sine', 0.12, 640),
  hit: () => { note(170, now(), 0.35, 'sawtooth', 0.28, 45); note(90, now(), 0.25, 'square', 0.15, 40); },
  bonus: () => [0, 4, 7, 12].forEach((n, i) => note(hz(12 + n), now() + i * 0.07, 0.2, 'triangle', 0.25)),
  count: go => note(hz(go ? 24 : 12), now(), go ? 0.5 : 0.16, 'triangle', 0.3),
  over: () => [7, 4, 2, -5].forEach((n, i) => note(hz(n), now() + i * 0.17, 0.3, 'triangle', 0.28)),
};

// A bouncy two-bar loop in G, written for this game.
const BASS = [-2, null, 5, null, -2, 5, null, 5, 3, null, 10, null, 5, null, 7, 9];
const TUNE = [14, null, null, 17, null, 19, null, 14, 15, null, 12, null, null, 9, 12, null];
export function music(on) {
  clearInterval(timer);
  if (!on || !ctx) return;
  next = now() + 0.05;
  timer = setInterval(() => {
    while (next < now() + 0.15) {
      const i = step++ % 16;
      if (BASS[i] !== null) note(hz(BASS[i] - 12), next, 0.2, 'triangle', 0.17);
      if (TUNE[i] !== null && step % 64 > 16) note(hz(TUNE[i]), next, 0.16, 'square', 0.03);
      if (i % 4 === 2) note(5200, next, 0.03, 'square', 0.015);
      next += 0.155;
    }
  }, 40);
}
