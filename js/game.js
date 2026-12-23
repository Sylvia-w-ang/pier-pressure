import { makeWorld, KINDS, LANE } from './world.js';
import { Tracker } from './tracker.js';
import { sfx, wake, setMuted, music, sound } from './audio.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('pier-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pier-' + k, JSON.stringify(v)); } catch { /* storage off */ } },
};
// speed in metres a second; gap is the seconds between rows, from the start to full difficulty.
const PACE = {
  stroll: { speed: [10, 17], gap: [2.5, 1.7] },
  jog: { speed: [13, 24], gap: [2.0, 1.25] },
  sprint: { speed: [17, 31], gap: [1.6, 0.95] },
};
const FAR = -125, LIVES = 3;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const world = makeWorld($('view'));
const tracker = new Tracker($('video'), $('overlay'));
let state = 'menu', useCam = false, run, x = 0, lane = 0, bodyLane = 0, stride = 0, shake = 0, items = [];

function setState(s) {
  state = s;
  document.body.dataset.state = s;
  music(s === 'play');
}
const big = t => { $('big').textContent = t; };
const hint = t => { if ($('hint').textContent !== t) $('hint').textContent = t; };
const pace = () => document.querySelector('[name=pace]:checked').value;

/* ---------- course ---------- */
function newRun() {
  items.forEach(o => world.give(o));
  items = [];
  run = { time: 0, dist: 0, pearls: 0, lives: LIVES, safe: 0, next: 45, rows: 0, hurt: 0, magnet: 0, pace: PACE[pace()] };
  lane = bodyLane = 0;
  tracker.lane = 0;
  showHud();
}
const mix = ([a, b]) => a + (b - a) * Math.min(1, run.time / 90);

function put(kind, x, z, extra = {}) {
  const o = world.take(kind);
  o.position.set(x, 0, z);
  Object.assign(o, { x, z, hit: false, seed: Math.random() * 9 }, extra);
  items.push(o);
}

// Rows always leave a free lane that is at most one step from the last free lane.
function addRow() {
  const z = -(run.next - run.dist), gap = mix(run.pace.speed) * mix(run.pace.gap);
  const from = run.safe, options = [-1, 0, 1].filter(l => Math.abs(l - from) <= 1 && (l !== from || Math.random() < 0.35));
  const to = options[Math.floor(Math.random() * options.length)];
  const others = [-1, 0, 1].filter(l => l !== to);
  const both = Math.random() < Math.min(0.75, 0.15 + run.time / 80);
  // A single obstacle goes in the lane the player is likely standing in.
  const blocked = both ? others : [others.includes(from) ? from : others[Math.floor(Math.random() * 2)]];
  for (const l of blocked) put(KINDS[Math.floor(Math.random() * KINDS.length)], l * LANE, z, { solid: true });
  if (run.rows) for (let i = 1; i < 6; i++) {
    const t = i / 6, e = t * t * (3 - 2 * t);
    put('pearl', (from + (to - from) * e) * LANE, z + gap * (1 - t));
  }
  run.rows++;
  if (run.rows % 11 === 0) put(run.lives < LIVES ? 'float' : 'magnet', to * LANE, z);
  run.safe = to;
  run.next += gap;
}

function moveItems(d, dt, t) {
  for (const o of items) {
    o.z += d;
    if (o.solid) {
      // Barrels roll in from further back but reach the player with their row.
      o.position.z = o.kind === 'barrel' && o.z < 0 ? o.z * 1.13 : o.z;
      if (o.spin) o.spin.rotation.x += dt * 9;
      if (o.kind === 'crab') { o.position.x = o.x + Math.sin(t * 5 + o.seed) * 0.16; o.rotation.z = Math.sin(t * 16 + o.seed) * 0.05; }
      if (o.hit) { o.position.y += dt * 9; o.rotation.x -= dt * 6; o.position.z -= d * 0.7; }
    } else {
      if (run.magnet > 0 && o.kind === 'pearl' && o.z > -13) o.x += (x - o.x) * Math.min(1, dt * 9);
      o.position.set(o.x, 1.15 + Math.sin(t * 4 + o.z * 0.4) * 0.1, o.z);
      o.rotation.y = t * 3;
    }
  }
  items = items.filter(o => {
    if (o.z < 9 && !o.taken) return true;
    o.rotation.set(0, 0, 0);
    o.taken = false;
    world.give(o);
    return false;
  });
}

function collide() {
  for (const o of items) {
    if (o.hit || Math.abs(o.z) > 0.9 || Math.abs(o.x - x) > (o.solid ? 1.15 : 1.0)) continue;
    if (!o.solid) {
      o.taken = true;
      if (o.kind === 'pearl') sfx.pearl(run.pearls++);
      else { sfx.bonus(); if (o.kind === 'float') run.lives = Math.min(LIVES, run.lives + 1); else run.magnet = 10; }
      showHud();
    } else if (run.hurt <= 0) {
      o.hit = true;
      run.lives--;
      run.hurt = 1.6;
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
  $('pearls').textContent = run.pearls + (run.pearls === 1 ? ' pearl' : ' pearls');
  $('lives').innerHTML = [0, 1, 2].map(i => HEART.replace('X', i < run.lives ? '' : 'off')).join('');
  $('lives').setAttribute('aria-label', `${run.lives} lives left`);
}
function finish() {
  const s = score(), best = store.get('best', 0);
  setState('over');
  sfx.over();
  hint('');
  $('over-title').textContent = s > best ? 'New best run' : 'Missed the ferry';
  $('final').textContent = s.toLocaleString();
  $('final-detail').textContent = `${Math.floor(run.dist)} metres, ${run.pearls} pearls. Best: ${Math.max(s, best).toLocaleString()}`;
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
    run.time += dt;
    run.hurt -= dt;
    run.magnet -= dt;
    speed = mix(run.pace.speed) * (run.hurt > 1 ? 0.55 : 1);
    hint(run.magnet > 0 ? `Pearl magnet ${Math.ceil(run.magnet)}` : '');
    if (useCam && tracker.missingFor > 1000) { setState('lost'); hint('Step back into view'); }
  } else if (state === 'lost' && tracker.body) countdown();
  if (state === 'over' && useCam && tracker.handsHeld(700)) begin();

  // Move
  const d = speed * dt, target = lane * LANE;
  x += (target - x) * Math.min(1, dt * 13);
  if (speed) stride += dt * (7 + speed * 0.42);
  world.move(d);
  if (state === 'play' || state === 'menu') {
    run.dist += d;
    while (run.next - run.dist < -FAR) addRow();
    moveItems(d, dt, t);
    if (state === 'menu') { // the runner plays itself behind the menu
      const ahead = items.filter(o => o.solid && o.z > -11 && o.z < 1.5).map(o => Math.round(o.x / LANE));
      if (ahead.includes(lane)) lane = [0, lane - 1, lane + 1, -lane].find(l => Math.abs(l) < 2 && !ahead.includes(l)) ?? lane;
      for (const o of items) if (!o.solid && Math.abs(o.z) < 0.8 && Math.abs(o.x - x) < 1) o.taken = true;
    } else {
      collide();
      $('score').textContent = score().toLocaleString();
    }
  }
  shake *= 0.9;
  const b = useCam ? tracker.body : null;
  world.runner.position.x = x;
  world.runner.visible = !(state === 'play' && run.hurt > 0 && !calm && Math.floor(t * 12) % 2);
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
document.querySelectorAll('[name=pace]').forEach(r => { r.onchange = () => store.set('pace', r.value); });
$('reach').onchange = () => store.set('reach', +$('reach').value);
if (Date.now() - store.get('asked', 0) < 60000) $('note').textContent = 'If you just allowed the camera, press Play with camera once more.';
store.set('asked', 0);

// Read-only view of the game for tests.
Object.defineProperty(window, 'pier', { get: () => ({ state, lane, x, run, items, tracker, step }) });

newRun();
requestAnimationFrame(frame);
