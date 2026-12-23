import { makeWorld, obstacleMaker, shuffle, LANE, STRETCHES } from './world.js';
import { Tracker } from './tracker.js';
import { sfx, wake, setMuted, music, newTune, sound } from './audio.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('pier-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pier-' + k, JSON.stringify(v)); } catch { /* storage off */ } },
};
// speed in metres a second and gap in seconds between rows, each from the start to the finish.
const PACE = {
  stroll: { metres: 5000, speed: [11, 28], gap: [2.1, 1.2] },
  jog: { metres: 7000, speed: [14, 40], gap: [1.7, 0.9] },
  sprint: { metres: 9000, speed: [18, 50], gap: [1.4, 0.75] },
};
// Speed climbs quickest early on and never stops climbing.
const climb = f => Math.min(1, Math.max(0, f)) ** 0.7;
const between = ([a, b], f) => a + (b - a) * climb(f);
const AHEAD = 125, LIVES = 3;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const world = makeWorld($('view'));
const tracker = new Tracker($('video'), $('overlay'));
let state = 'menu', useCam = false, run, x = 0, lane = 0, bodyLane = 0, stride = 0, shake = 0, items = [];

function setState(s) {
  state = s;
  document.body.dataset.state = s;
  music(s === 'play' || s === 'won');
}
const big = t => { $('big').textContent = t; };
const hint = t => { if ($('hint').textContent !== t) $('hint').textContent = t; };
const pace = () => document.querySelector('[name=pace]:checked').value;

/* ---------- course ---------- */
const LANES = [-1, 0, 1];

// The whole course is laid out before the run. Every row leaves a free lane at most one step from
// the last free lane, and no run of four rows ever comes up twice.
function layCourse(pace) {
  for (;;) {
    const rows = [], seen = new Set();
    let at = 45, from = 0, stuck = false;
    while (at < pace.metres - 25 && !stuck) {
      const f = at / pace.metres, choices = [];
      for (const to of LANES.filter(l => Math.abs(l - from) <= 1)) {
        const others = LANES.filter(l => l !== to);
        choices.push({ at, from, to, blocked: others });
        for (const l of to === from ? others : [from]) choices.push({ at, from, to, blocked: [l] });
      }
      // Prefer rows that make the player move, and two blocked lanes more often further on.
      const two = Math.random() < 0.35 + climb(f) * 0.45 ? 2 : 1, still = Math.random() < 0.25;
      const cost = c => (c.blocked.length === two ? 0 : 1) + (c.to === from && !still ? 2 : 0);
      const past = rows.slice(-3).map(r => r.key).join('|');
      for (const c of choices) c.key = c.blocked.join();
      const row = shuffle(choices).sort((a, b) => cost(a) - cost(b)).find(c => !seen.has(past + '|' + c.key));
      if (!row) { stuck = true; break; }
      if (rows.length > 2) seen.add(past + '|' + row.key);
      rows.push(row);
      from = row.to;
      at += between(pace.gap, f) * between(pace.speed, f) * (0.95 + Math.random() * 0.2);
    }
    if (!stuck) {
      // Three rounds of the five bonuses, each round in its own order.
      const bonuses = [1, 2, 3].flatMap(() => shuffle(['float', 'magnet', 'kite', 'bubble', 'star']));
      bonuses.forEach((b, i) => { rows[Math.floor((i + 0.8) * rows.length / 15.4)].bonus = b; });
      return rows;
    }
  }
}

function newRun() {
  items.forEach(o => world.give(o));
  items = [];
  const p = PACE[pace()];
  run = { dist: 0, length: p.metres, pearls: 0, lives: LIVES, hurt: 0, magnet: 0, double: 0, shield: false, coast: 0, flow: 1, speed: p.speed[0], stretch: 0, named: 0, row: 0, rows: layCourse(p), make: obstacleMaker(), pace: p };
  lane = bodyLane = 0;
  tracker.lane = 0;
  world.reset(p.metres);
  newTune();
  showHud();
  showWay();
}

function put(o, x, at, extra = {}) {
  Object.assign(o, { x, z: run.dist - at, hit: false, taken: false, seed: Math.random() * 9 }, extra);
  o.position.set(x, 0, o.z);
  items.push(o);
}
function addRow() {
  const { at, from, to, blocked, bonus } = run.rows[run.row];
  for (const l of blocked) { const o = run.make(); world.add(o); put(o, l * LANE, at, { solid: true }); }
  const prev = run.rows[run.row - 1];
  if (prev) {
    // Pearls trace the way to the next free lane, in changing numbers and curves.
    const n = 3 + Math.floor(Math.random() * 5), bow = Math.random() * 0.5 + 0.25, kind = 'pearl' + world.stretchAt(at);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), u = Math.min(1, Math.max(0, (t - bow / 2) / (1 - bow))), e = u * u * (3 - 2 * u);
      put(world.take(kind), (from + (to - from) * e) * LANE, prev.at + (at - prev.at) * t, { pearl: true });
    }
  }
  if (bonus) put(world.take(bonus), to * LANE, at);
  run.row++;
}

function moveItems(d, dt, t) {
  for (const o of items) {
    o.z += d;
    if (o.solid) {
      // Barrels roll in from further back but reach the player with their row.
      o.position.z = o.spin && o.z < 0 ? o.z * 1.13 : o.z;
      if (o.spin) o.spin.rotation.x += dt * 9;
      if (o.kind === 'crab') { o.position.x = o.x + Math.sin(t * 5 + o.seed) * 0.16; o.rotation.z = Math.sin(t * 16 + o.seed) * 0.05; }
      if (o.hit) { o.position.y += dt * 9; o.rotation.x -= dt * 6; o.position.z -= d * 0.7; }
    } else {
      if (run.magnet > 0 && o.pearl && o.z > -Math.max(13, run.speed * 0.6)) o.x += (x - o.x) * Math.min(1, dt * 12);
      o.position.set(o.x, 1.15 + Math.sin(t * 4 + o.z * 0.4) * 0.1, o.z);
      o.rotation.y = t * 3;
    }
  }
  items = items.filter(o => {
    if (o.z < 9 && !o.taken) return true;
    o.rotation.set(0, 0, 0);
    world.give(o);
    return false;
  });
}

// d is how far everything moved this frame, so fast obstacles can't skip past the runner.
function collide(d) {
  for (const o of items) {
    if (o.hit || o.z < -0.9 || o.z - d > 0.9 || Math.abs(o.x - x) > (o.solid ? 1.15 : 1.0)) continue;
    if (!o.solid) {
      o.taken = true;
      if (o.pearl) { sfx.pearl(run.pearls); run.pearls += run.double > 0 ? 2 : 1; }
      else {
        sfx.bonus();
        if (o.kind === 'float' && run.lives < LIVES) run.lives++;
        else if (o.kind === 'float' || o.kind === 'star') run.pearls += 15;
        else if (o.kind === 'magnet') run.magnet = 10;
        else if (o.kind === 'kite') run.double = 10;
        else run.shield = true;
      }
      showHud();
    } else if (run.hurt <= 0) {
      o.hit = true;
      if (run.shield) { run.shield = false; run.hurt = 0.6; sfx.step(); continue; }
      run.lives--;
      run.hurt = 1.6;
      run.flow = 0.75; // a knock costs some speed, which builds up again
      shake = calm ? 0 : 0.5;
      sfx.hit();
      showHud();
      if (!run.lives) return finish();
    }
  }
}

/* ---------- screens ---------- */
const HEART = '<svg viewBox="0 0 24 24" class="X"><circle cx="12" cy="12" r="8" fill="none" stroke="#fff6e6" stroke-width="6"/><circle cx="12" cy="12" r="8" fill="none" stroke="#e8412f" stroke-width="6" stroke-dasharray="6.28 6.28"/></svg>';
const score = () => Math.floor(run.dist) + run.pearls * 10;
function showHud() {
  $('pearls').textContent = run.pearls.toLocaleString() + (run.pearls === 1 ? ' pearl' : ' pearls');
  $('lives').innerHTML = [0, 1, 2].map(i => HEART.replace('X', i < run.lives ? '' : 'off')).join('');
  $('lives').setAttribute('aria-label', `${run.lives} lives left`);
}
// How far along the pier the runner is.
const left = () => Math.max(0, Math.ceil(run.length - run.dist));
function showWay() {
  const pct = Math.min(100, Math.max(0, run.dist / run.length * 100));
  $('way').style.setProperty('--at', pct.toFixed(2) + '%');
  const fast = `Speed ${(run.speed / run.pace.speed[0]).toFixed(1)}×`;
  if ($('speed').textContent !== fast) $('speed').textContent = fast;
  const text = left() ? `${left().toLocaleString()} m to the ferry` : 'You made it';
  if ($('way-text').textContent !== text) $('way-text').textContent = text;
  if ($('way').getAttribute('aria-valuenow') !== String(Math.floor(pct))) $('way').setAttribute('aria-valuenow', Math.floor(pct));
}
function finish(won = false) {
  const bonus = won ? 250 + run.lives * 100 : 0, s = score() + bonus, best = store.get('best', 0);
  setState('over');
  if (!won) sfx.over();
  hint('');
  $('over-title').textContent = won ? 'You caught the ferry' : 'Missed the ferry';
  $('final').textContent = s.toLocaleString();
  const metres = Math.min(run.length, Math.floor(run.dist));
  $('final-detail').textContent = (won ? `All ${metres.toLocaleString()} metres, ${run.pearls} pearls and a ${bonus} finish bonus.` : `You were ${left().toLocaleString()} metres away, with ${run.pearls} pearls.`)
    + (s > best ? ' New best!' : ` Best: ${best.toLocaleString()}`);
  $('hands').hidden = !useCam;
  if (s > best) store.set('best', s);
}
function toMenu(msg = '') {
  tracker.close();
  $('cam').hidden = true;
  useCam = false;
  big(''); hint('');
  $('note').textContent = msg;
  newRun();
  setState('menu');
}

let countLeft = 0, shown = 0, holdStart = 0;
function countdown() { countLeft = 3; shown = 0; hint(''); setState('count'); }
function calibrate(isNew) { tracker.home = null; holdStart = 0; if (isNew) newRun(); setState('calib'); }
function begin() { wake(); if (useCam) calibrate(true); else { newRun(); countdown(); } }
function pauseGame() { if (state === 'play' || state === 'count' || state === 'lost') { big(''); hint(''); $('recentre').hidden = !useCam; setState('paused'); } }

async function startCamera() {
  wake();
  const btn = $('play-cam');
  btn.disabled = $('play-keys').disabled = true;
  btn.textContent = 'Waiting for camera';
  $('note').textContent = '';
  store.set('asked', Date.now()); // allowing the camera can reload the page
  try {
    await tracker.openCamera();
    const v = $('video');
    $('cam').style.aspectRatio = `${v.videoWidth} / ${v.videoHeight}`;
    btn.textContent = 'Loading body tracking';
    await tracker.loadModel(mb => { btn.textContent = `Loading body tracking, ${mb.toFixed(1)} MB`; });
    if (!tracker.live) throw new DOMException('Camera stopped', 'NotReadableError');
    useCam = true;
    $('cam').hidden = false;
    begin();
  } catch (e) {
    console.warn(e);
    toMenu({
      NotAllowedError: 'The camera is blocked here. Allow it for this site in your browser and try again, or play with keys or swipes.',
      NotFoundError: 'No camera was found. Connect one and try again, or play with keys or swipes.',
      NotReadableError: 'Another app may be using the camera. Close it and try again.',
    }[e.name] ?? 'Body tracking could not load. Check your connection and try again, or play with keys or swipes.');
  } finally {
    store.set('asked', 0);
    btn.disabled = $('play-keys').disabled = false;
    btn.textContent = 'Play with camera';
  }
}

/* ---------- main loop ---------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000;
  last = now;

  if (useCam) {
    tracker.reach = +$('reach').value;
    try { tracker.update(); } catch (e) { console.warn(e); toMenu('Body tracking stopped. Try the camera again, or play with keys or swipes.'); }
    if (useCam && !tracker.live) toMenu('The camera was disconnected.');
    if (tracker.home && tracker.lane !== bodyLane) {
      bodyLane = tracker.lane;
      if (state === 'play' || state === 'count') { lane = bodyLane; sfx.step(); }
    }
  }

  let speed = 0;
  if (state === 'menu') speed = calm ? 0 : 7;
  if (state === 'calib') {
    const advice = tracker.advice();
    if (advice) { holdStart = 0; hint(advice); }
    else {
      holdStart ||= now;
      hint('Good. Hold still in the middle');
      if (now - holdStart > 1300) { tracker.calibrate(); lane = bodyLane = 0; countdown(); }
    }
  }
  if (state === 'count') {
    countLeft -= dt * 1.15;
    const n = Math.ceil(countLeft);
    if (n !== shown) { shown = n; big(n > 0 ? n : ''); sfx.count(n <= 0); }
    hint(useCam ? 'Step left or right to change lane' : 'Arrow keys or swipe to change lane');
    if (countLeft <= 0) { hint(''); setState('play'); }
  }
  if (state === 'play') {
    for (const k of ['hurt', 'magnet', 'double']) run[k] -= dt;
    run.flow = Math.min(1, run.flow + dt * 0.02);
    run.speed = between(run.pace.speed, run.dist / run.length) * run.flow;
    speed = run.speed * (run.hurt > 1 ? 0.55 : 1);
    const at = world.stretchAt(run.dist);
    if (at !== run.stretch) { run.stretch = at; run.named = 2.5; }
    run.named -= dt;
    hint(run.named > 0 ? STRETCHES[at].name : run.magnet > 0 ? `Pearl magnet ${Math.ceil(run.magnet)}` : run.double > 0 ? `Double pearls ${Math.ceil(run.double)}` : '');
    if (run.dist >= run.length) { run.coast = 0; hint(''); big(''); sfx.horn(); setState('won'); }
    else
    if (useCam && tracker.missingFor > 1000) { setState('lost'); hint('Step back into view'); }
  } else if (state === 'lost' && tracker.body) countdown();
  if (state === 'won') { // run up the ramp, then show the result
    run.coast += dt;
    lane = 0;
    speed = Math.max(0, run.length + 11.5 - run.dist) * 1.6;
    if (run.coast > 2.6) finish(true);
  }
  if (state === 'over' && useCam && tracker.handsHeld(700)) begin();

  // Move
  const d = speed * dt, target = lane * LANE;
  x += (target - x) * Math.min(1, dt * 13);
  if (speed > 0.8) stride += dt * (8 + Math.min(speed, 45) * 0.32);
  if (state === 'play' || state === 'menu' || state === 'won') {
    run.dist += d;
    if (state === 'menu' && run.dist > run.length - 30) newRun();
    world.move(run.dist);
    while (run.row < run.rows.length && run.rows[run.row].at < run.dist + AHEAD) addRow();
    moveItems(d, dt, t);
    if (state === 'menu') { // the runner plays itself behind the menu
      const ahead = items.filter(o => o.solid && o.z > -11 && o.z < 1.5).map(o => Math.round(o.x / LANE));
      if (ahead.includes(lane)) lane = [0, lane - 1, lane + 1, -lane].find(l => Math.abs(l) < 2 && !ahead.includes(l)) ?? lane;
      for (const o of items) if (!o.solid && Math.abs(o.z) < 0.8 && Math.abs(o.x - x) < 1) o.taken = true;
    } else {
      showWay();
      if (state === 'play') collide(d);
      $('score').textContent = score().toLocaleString();
    }
  }
  shake *= 0.9;
  const b = useCam ? tracker.body : null;
  world.runner.position.x = x;
  world.runner.visible = !(state === 'play' && run.hurt > 0 && !calm && Math.floor(t * 12) % 2);
  world.runner.bubble.visible = run.shield;
  world.runner.pose(stride, Math.max(-1, Math.min(1, (target - x) / LANE)), [b?.leftArm ?? 0, b?.rightArm ?? 0]);
  world.render(x, state === 'menu', shake);
}

/* ---------- controls ---------- */
const step = by => {
  if (state !== 'play' && state !== 'count') return;
  const to = Math.max(-1, Math.min(1, lane + by));
  if (to !== lane) { lane = to; sfx.step(); }
};
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (e.target.matches?.('input')) return;
  if (k === 'arrowleft' || k === 'a') step(-1);
  else if (k === 'arrowright' || k === 'd') step(1);
  else if (k === 'escape' || k === 'p') state === 'paused' ? resume() : pauseGame();
});
let swipe = null;
$('view').addEventListener('pointerdown', e => { swipe = e.clientX; });
addEventListener('pointermove', e => {
  if (swipe !== null && Math.abs(e.clientX - swipe) > 36) { step(Math.sign(e.clientX - swipe)); swipe = null; }
});
addEventListener('pointerup', () => { swipe = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

function resume() { wake(); countdown(); }
$('play-cam').onclick = startCamera;
$('play-keys').onclick = () => { useCam = false; begin(); $('play-keys').blur(); };
$('pause').onclick = pauseGame;
$('resume').onclick = resume;
$('recentre').onclick = () => calibrate(false);
$('again').onclick = begin;
$('quit').onclick = $('home').onclick = () => toMenu();
$('mute').onclick = () => {
  setMuted(!sound.muted);
  $('mute').textContent = sound.muted ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', sound.muted);
  store.set('muted', sound.muted);
};
if (store.get('muted', false)) $('mute').click();
$('pace-' + store.get('pace', 'jog')).checked = true;
$('reach').value = store.get('reach', 0.55);
document.querySelectorAll('[name=pace]').forEach(r => { r.onchange = () => { store.set('pace', r.value); newRun(); }; });
$('reach').onchange = () => store.set('reach', +$('reach').value);
if (Date.now() - store.get('asked', 0) < 60000) $('note').textContent = 'If you just allowed the camera, press Play with camera once more.';
store.set('asked', 0);

// Read-only view of the game for tests.
Object.defineProperty(window, 'pier', { get: () => ({ state, lane, x, run, items, tracker, step, world }) });

newRun();
requestAnimationFrame(frame);
