// Small synthesised sound set: no audio files.
let ctx, out, timer, next = 0;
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
  horn: () => { for (const f of [147, 185, 220]) { note(f, now(), 0.5, 'sawtooth', 0.1); note(f, now() + 0.6, 1.3, 'sawtooth', 0.1); } },
  over: () => [7, 4, 2, -5].forEach((n, i) => note(hz(n), now() + i * 0.17, 0.3, 'triangle', 0.28)),
};

// The tune is made up bar by bar as you run. Every bar is remembered, and one that has
// already been played in this run is never played again.
const SCALE = [0, 2, 4, 7, 9], CHORDS = [0, 5, 7, 9, 2, 4];
const pick = a => a[Math.floor(Math.random() * a.length)];
let heard = new Set(), bars = 0, spot = 5;
export const played = [];
export function newTune() { heard = new Set(); bars = 0; played.length = 0; }

function writeBar() {
  for (;;) {
    const root = pick(CHORDS), bass = [], tune = [];
    let at = spot;
    for (let i = 0; i < 8; i++) {
      bass.push(i === 0 ? root : Math.random() < 0.5 ? root + pick([0, 7, 12]) : null);
      if (Math.random() < 0.55) { at = Math.max(0, Math.min(12, at + pick([-2, -1, -1, 1, 1, 2, 3]))); tune.push(at); } else tune.push(null);
    }
    const id = tune.join();
    if (heard.has(id) || heard.has(bass.join() + '/')) continue;
    heard.add(id).add(bass.join() + '/');
    played.push(id);
    spot = at;
    return { bass, tune };
  }
}
export function music(on) {
  clearInterval(timer);
  if (!on || !ctx) return;
  next = now() + 0.05;
  timer = setInterval(() => {
    while (next < now() + 0.15) {
      const { bass, tune } = writeBar(), key = [-2, 0, 3, -4, 1, 5][Math.floor(bars / 9) % 6], beat = 0.165 - Math.min(0.025, bars * 0.0004);
      const voice = ['triangle', 'square', 'sine'][Math.floor(bars / 6) % 3];
      for (let i = 0; i < 8; i++) {
        const t = next + i * beat;
        if (bass[i] !== null) note(hz(bass[i] + key - 12), t, 0.2, 'triangle', 0.16);
        if (tune[i] !== null) note(hz(SCALE[tune[i] % 5] + 12 * Math.floor(tune[i] / 5) + key), t, 0.17, voice, voice === 'square' ? 0.03 : 0.08);
        if (i % 4 === 2) note(5200, t, 0.03, 'square', 0.015);
      }
      next += beat * 8;
      bars++;
    }
  }, 40);
}
