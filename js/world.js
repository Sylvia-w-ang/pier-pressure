// Scene, props and the runner. Each prop is baked into one vertex-coloured mesh.
import * as THREE from 'three';
export { THREE };
export const LANE = 2.3;

const C = { honey: '#e9ad63', honey2: '#dd9a4e', honey3: '#f2bd78', post: '#8a5636', white: '#fff6e6', red: '#e8412f', sea: '#0d7377',
  teal: '#19a0a0', sun: '#ffc94d', ink: '#12343b', skin: '#b9724a', pink: '#ff9d8a', blue: '#2f6fb0' };

// Shared material that curves the world down towards the horizon.
const bent = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
bent.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n mvPosition.y -= 0.0011 * mvPosition.z * mvPosition.z; gl_Position = projectionMatrix * mvPosition;');
};
const far = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, n = 10) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
const ring = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 20, arc);

// parts: [geometry, colour, [x,y,z], [rx,ry,rz]?, [sx,sy,sz]?]
function bake(parts, material = bent, shadow = true) {
  const pos = [], nor = [], col = [], c = new THREE.Color(), m = new THREE.Matrix4();
  for (const [geo, colour, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    c.set(colour);
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  mesh.frustumCulled = false; // the bend moves vertices away from their bounds
  return mesh;
}

/* ---------- obstacles, origin on the deck, about 1.9 wide ---------- */
const slatted = (x, y, z, s, a, b) => {
  const out = [[box(s, s, s), a, [x, y + s / 2, z]]];
  for (const k of [0.08, 0.5, 0.92]) out.push([box(s * 1.05, s * 0.13, s * 1.05), b, [x, y + s * k, z]]);
  out.push([box(s * 0.12, s, 0.05), b, [x, y + s / 2, z + s / 2 + 0.02], [0, 0, 0.75]]);
  return out;
};
const MAKE = {
  crates: () => bake([...slatted(-0.42, 0, 0, 0.98, C.honey2, C.post), ...slatted(0.55, 0, 0.1, 0.84, C.teal, C.sea), ...slatted(0, 0.98, 0, 0.86, C.red, '#a92717'),
    [ball(0.2, 7), C.sun, [-0.15, 1.95, 0.1]], [ball(0.2, 7), '#ff9b3d', [0.18, 1.94, -0.1]]]),
  barrel: () => {
    const parts = [[cyl(0.7, 0.7, 1.7, 14), C.blue, [0, 0, 0], [0, 0, Math.PI / 2]]];
    for (const x of [-0.75, -0.25, 0.25, 0.75]) parts.push([cyl(0.76, 0.76, 0.14, 14), C.white, [x, 0, 0], [0, 0, Math.PI / 2]]);
    for (const x of [-0.87, 0.87]) parts.push([box(0.06, 1.1, 0.24), C.sun, [x, 0, 0]]);
    const g = new THREE.Group(), b = bake(parts);
    b.position.y = 0.76; g.add(b); g.spin = b;
    return g;
  },
  crab: () => {
    const parts = [[ball(0.72, 12), C.red, [0, 0.72, 0], [0, 0, 0], [1.15, 0.62, 0.85]], [ball(0.45, 10), '#ff6a4d', [0, 0.92, 0.05], [0, 0, 0], [1.3, 0.6, 0.9]]];
    for (const s of [-1, 1]) {
      parts.push([cyl(0.05, 0.05, 0.5, 6), C.red, [s * 0.24, 1.3, 0.3]], [ball(0.16, 8), '#fff', [s * 0.24, 1.6, 0.3]], [ball(0.08, 6), C.ink, [s * 0.24, 1.62, 0.43]]);
      parts.push([cyl(0.1, 0.12, 0.6, 6), C.red, [s * 0.82, 1.0, 0.3], [0, 0, -s * 0.8]], [ball(0.34, 8), '#ff6a4d', [s * 0.92, 1.42, 0.35], [0, 0, s * 0.3], [0.8, 1.15, 0.6]], [box(0.13, 0.42, 0.5), C.ink, [s * 0.9, 1.68, 0.35], [0, 0, s * 0.35]]);
      for (const z of [-0.4, 0, 0.4]) parts.push([cyl(0.07, 0.04, 0.8, 5), '#b92e20', [s * 0.85, 0.36, z], [0, 0, s * 0.75]]);
    }
    return bake(parts);
  },
  cart: () => {
    const parts = [[box(1.75, 0.85, 1.1), C.white, [0, 0.85, 0]], [box(1.8, 0.16, 1.15), C.pink, [0, 1.3, 0]], [cyl(0.04, 0.04, 1.5, 6), C.post, [0, 2, 0]]];
    for (let i = 0; i < 8; i++) parts.push([new THREE.ConeGeometry(1.15, 0.5, 3, 1, false, i * Math.PI / 4, Math.PI / 4), i % 2 ? C.red : C.white, [0, 2.8, 0]]);
    for (const s of [-1, 1]) parts.push([cyl(0.36, 0.36, 0.12, 14), C.ink, [s * 0.92, 0.36, 0.1], [0, 0, Math.PI / 2]], [cyl(0.12, 0.12, 0.16, 8), C.sun, [s * 0.94, 0.36, 0.1], [0, 0, Math.PI / 2]]);
    parts.push([new THREE.ConeGeometry(0.2, 0.55, 8), C.honey2, [0, 0.78, 0.58], [Math.PI, 0, 0]], [ball(0.23, 8), C.pink, [0, 1.1, 0.58]]);
    return bake(parts);
  },
  sign: () => bake([[box(1.9, 0.5, 0.12), C.sun, [0, 1.35, 0]], [box(1.9, 0.34, 0.12), C.white, [0, 0.7, 0]],
    ...[-0.7, -0.23, 0.24, 0.7].map(x => [box(0.2, 0.62, 0.14), C.ink, [x, 1.35, 0], [0, 0, -0.6], [1, 0.75, 1]]),
    ...[-0.8, 0.8].flatMap(x => [[box(0.12, 1.75, 0.12), C.post, [x, 0.87, 0.16], [0.18, 0, 0]], [box(0.12, 1.75, 0.12), C.post, [x, 0.87, -0.16], [-0.18, 0, 0]], [ball(0.13, 8), C.red, [x, 1.82, 0]]])]),
};
export const KINDS = Object.keys(MAKE);

const PICKUP = {
  pearl: () => bake([[ball(0.25, 10), '#fffdf4'], [ring(0.33, 0.055), C.sun]]),
  float: () => bake([...Array(8).keys()].map(i => [ring(0.5, 0.2, Math.PI / 4), i % 2 ? C.white : C.red, [0, 0, 0], [0, 0, i * Math.PI / 4]])),
  magnet: () => bake([[ring(0.42, 0.16, Math.PI), C.red, [0, 0, 0], [0, 0, Math.PI]], ...[-0.42, 0.42].flatMap(x => [[cyl(0.16, 0.16, 0.35), C.red, [x, 0.17, 0]], [cyl(0.16, 0.16, 0.22), C.white, [x, 0.45, 0]]])]),
};

/* ---------- runner: a swimmer in a rubber ring and a towel cape ---------- */
function makeRunner() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const torso = [[ball(0.17, 8), C.skin, [0, 1.98, 0]]];
  for (let i = 0; i < 5; i++) torso.push([cyl(0.33 - i * 0.004, 0.32, 0.17, 12), i % 2 ? C.white : C.sea, [0, 1.12 + i * 0.17, 0], [0, 0, 0], [1, 1, 0.72]]);
  torso.push([ball(0.33, 14), C.skin, [0, 2.3, 0]], [new THREE.SphereGeometry(0.36, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), C.red, [0, 2.34, 0]], [box(0.09, 0.09, 0.62), C.white, [0, 2.69, 0]],
    [cyl(0.365, 0.365, 0.07, 16), C.ink, [0, 2.31, 0]], [ball(0.12, 8), C.teal, [-0.14, 2.31, -0.31]], [ball(0.12, 8), C.teal, [0.14, 2.31, -0.31]]);
  torso.push([ring(0.5, 0.17), C.sun, [0, 1.2, 0], [Math.PI / 2, 0, 0]]);
  for (let i = 0; i < 6; i++) torso.push([ball(0.1, 6), C.white, [Math.cos(i * 1.047) * 0.6, 1.29, Math.sin(i * 1.047) * 0.6], [0, 0, 0], [1, 0.4, 1]]);
  body.add(bake(torso));

  const limb = (x, y, parts) => { const p = new THREE.Group(); p.position.set(x, y, 0); p.add(bake(parts)); body.add(p); return p; };
  const arm = [[cyl(0.1, 0.09, 0.72, 8), C.skin, [0, -0.36, 0]], [ball(0.13, 8), C.skin, [0, -0.76, 0]]];
  const leg = [[cyl(0.15, 0.13, 0.4, 8), C.sea, [0, -0.15, 0]], [cyl(0.12, 0.1, 0.75, 8), C.skin, [0, -0.62, 0]], [box(0.24, 0.12, 0.42), C.red, [0, -1.02, -0.08]]];
  const armL = limb(-0.38, 1.84, arm), armR = limb(0.38, 1.84, arm), legL = limb(-0.17, 1.08, leg), legR = limb(0.17, 1.08, leg);
  const cape = new THREE.Group();
  cape.position.set(0, 1.92, 0.24);
  cape.add(bake([0, 1, 2, 3, 4].map(i => [box(0.66 + i * 0.05, 0.26, 0.05), i % 2 ? C.white : C.pink, [0, -0.13 - i * 0.25, 0]])));
  body.add(cape);

  g.pose = (t, lean, arms) => {
    const s = Math.sin(t);
    body.position.y = Math.abs(Math.cos(t)) * 0.16;
    body.rotation.z = -lean * 0.32;
    body.rotation.x = -0.1;
    legL.rotation.x = s * 0.95; legR.rotation.x = -s * 0.95;
    // Arms swing while running, and copy the player's when they lift them.
    const lift = (a, limbObj, side, swing) => {
      const up = a > 0.7 ? a : 0.22;
      limbObj.rotation.z += (side * up - limbObj.rotation.z) * 0.3;
      limbObj.rotation.x = a > 0.7 ? 0 : swing;
    };
    lift(arms[0], armL, -1, -s * 1.1);
    lift(arms[1], armR, 1, s * 1.1);
    cape.rotation.x = -0.75 + Math.sin(t * 1.3) * 0.16;
    cape.rotation.z = lean * 0.3;
  };
  return g;
}

/* ---------- scenery ---------- */
const CHUNK = 18;
function makeDeck() {
  const parts = [], tones = [C.honey, C.honey2, C.honey3, C.honey];
  for (let i = 0; i < 18; i++) parts.push([box(8.2, 0.22, 0.94), tones[(i * 7) % 4], [0, -0.11, i - CHUNK / 2 + 0.5]]);
  for (const x of [-LANE / 2, LANE / 2]) for (let i = 0; i < 6; i++) parts.push([box(0.12, 0.02, 1.5), C.white, [x, 0.01, i * 3 - 7.5]]);
  for (const s of [-1, 1]) {
    parts.push([box(0.14, 0.12, CHUNK), C.white, [s * 4, 1.05, 0]], [box(0.1, 0.08, CHUNK), C.white, [s * 4, 0.6, 0]]);
    for (const z of [-6, 0, 6]) parts.push([box(0.2, 1.2, 0.2), C.white, [s * 4, 0.55, z]], [cyl(0.24, 0.24, 4, 8), C.post, [s * 3.8, -2.1, z]]);
  }
  return bake(parts);
}
const SIDE = [
  s => { // striped beach hut
    const a = [C.red, C.teal, C.sun, C.blue][Math.floor(Math.random() * 4)], p = [[box(4, 0.3, 4), C.post, [0, -0.2, 0]]];
    for (let i = 0; i < 6; i++) p.push([box(0.5, 2.4, 2.6), i % 2 ? C.white : a, [i * 0.5 - 1.25, 1.2, 0]]);
    p.push([cyl(0.01, 1.95, 1.1, 4), a, [0, 2.95, 0], [0, Math.PI / 4, 0], [1.15, 1, 1.05]], [box(0.08, 1.7, 0.9), C.ink, [-s * 1.53, 0.9, 0]], [ball(0.08, 6), C.sun, [-s * 1.6, 0.9, 0.3]]);
    for (const x of [-1.6, 1.6]) p.push([cyl(0.18, 0.18, 4, 6), C.post, [x, -2.2, 1.5]]);
    return bake(p);
  },
  s => { // parasol and deckchair
    const p = [[box(4, 0.3, 4), C.honey2, [0, -0.2, 0]], [cyl(0.06, 0.06, 3, 6), C.white, [0, 1.4, 0]]], a = Math.random() < 0.5 ? C.red : C.blue;
    for (let i = 0; i < 8; i++) p.push([new THREE.ConeGeometry(1.8, 0.9, 3, 1, false, i * Math.PI / 4, Math.PI / 4), i % 2 ? a : C.white, [0, 3, 0]]);
    p.push([box(0.9, 0.08, 1.2), C.sun, [-s * 0.9, 0.5, 0.2], [0.25, 0, 0]], [box(0.9, 0.08, 1), C.sun, [-s * 0.9, 0.95, -0.6], [1.1, 0, 0]], [cyl(0.18, 0.18, 4, 6), C.post, [1.6, -2.2, 1.5]], [cyl(0.18, 0.18, 4, 6), C.post, [-1.6, -2.2, 1.5]]);
    return bake(p);
  },
  s => { // lamp post
    const p = [[box(1.2, 0.3, 1.2), C.post, [-s * 1.6, -0.2, 0]], [cyl(0.09, 0.14, 4.6, 8), C.sea, [-s * 1.6, 2.2, 0]], [cyl(0.05, 0.05, 1.1, 6), C.sea, [-s * 2.1, 4.4, 0], [0, 0, Math.PI / 2]], [ball(0.32, 10), '#ffe9a8', [-s * 2.6, 4.2, 0]], [cyl(0.1, 0.4, 0.25, 10), C.sea, [-s * 2.6, 4.5, 0]]];
    return bake(p);
  },
  s => { // sailing boat
    const tri = new THREE.ConeGeometry(1.5, 4, 3);
    return bake([[box(1.7, 0.7, 4), C.red, [s * 3, -3.1, 0]], [box(1.8, 0.14, 4.1), C.white, [s * 3, -2.75, 0]], [cyl(0.07, 0.07, 5, 6), C.post, [s * 3, -0.6, 0]], [tri, C.white, [s * 3, -0.3, 0.6], [0, 0, 0], [0.08, 1, 1]]]);
  },
];

export function makeWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#c9e3cc', 60, 135);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
  scene.add(new THREE.HemisphereLight('#fff4dc', '#7fb7a8', 2.0));
  const sun = new THREE.DirectionalLight('#ffe0ac', 2.6);
  sun.position.set(-9, 15, 5);
  sun.target.position.set(0, 0, -12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 26, bottom: -16, near: 1, far: 60 });
  sun.shadow.bias = -0.002;
  scene.add(sun, sun.target);

  // Distant sky pieces, which stay still.
  const puff = (x, y, s) => [[0, 0, 5], [5, -1, 4], [-5, -1.3, 3.6], [9, -2, 2.4]].map(([a, b, r]) => [new THREE.CircleGeometry(r * s, 24), '#fffaf0', [x + a * s, y + b * s, -300]]);
  const wheel = [[ring(15, 0.6), C.red, [88, 8, -290]], [ring(3, 0.8), C.red, [88, 8, -290]], [box(1.2, 32, 1), C.sea, [81, -8, -291], [0, 0, -0.42]], [box(1.2, 32, 1), C.sea, [95, -8, -291], [0, 0, 0.42]]];
  for (let i = 0; i < 6; i++) wheel.push([box(0.4, 30, 0.4), C.white, [88, 8, -290], [0, 0, i * Math.PI / 6]]);
  for (let i = 0; i < 12; i++) wheel.push([new THREE.CircleGeometry(2, 16), i % 2 ? C.sun : C.teal, [88 + Math.cos(i * 0.5236) * 15, 8 + Math.sin(i * 0.5236) * 15, -289]]);
  scene.add(bake([[new THREE.CircleGeometry(17, 48), '#fff0bd', [-34, 26, -320]], ...puff(-95, 52, 1.6), ...puff(40, 58, 1.9), ...puff(125, 38, 1.3), ...wheel], far, false));

  const sea = new THREE.PlaneGeometry(500, 300, 20, 60).rotateX(-Math.PI / 2);
  const water = bake([[sea, '#22a6a4', [0, -3.6, -130]]]);
  water.castShadow = false;
  scene.add(water);
  const scroll = [];
  const track = (o, z, len) => { o.position.z = z; o.userData.loop = len; scroll.push(o); scene.add(o); };
  for (let i = 0; i < 8; i++) track(makeDeck(), 9 - i * CHUNK, 8 * CHUNK);
  for (let i = 0; i < 4; i++) {
    const foam = [];
    for (let k = 0; k < 34; k++) foam.push([box(1.5 + Math.random() * 3.5, 0.02, 0.22), k % 3 ? '#6fd0c6' : '#eafff6', [(Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() ** 1.6 * 65), -3.55, Math.random() * 36 - 18]]);
    const f = bake(foam); f.castShadow = false;
    track(f, 9 - i * 36, 144);
  }
  for (let i = 0; i < 22; i++) {
    const s = i % 2 ? 1 : -1, o = SIDE[(i * 3 + (i >> 1)) % 4](s);
    o.position.x = s * 6.6;
    track(o, 4 - i * 6.5, 143);
  }

  const runner = makeRunner();
  scene.add(runner);

  // Reuse finished props instead of rebuilding them.
  const pool = {}, make = { ...MAKE, ...PICKUP };
  const take = kind => {
    const o = pool[kind]?.pop() ?? make[kind]();
    o.kind = kind; o.visible = true; o.scale.setScalar(1);
    scene.add(o);
    return o;
  };
  const give = o => { scene.remove(o); (pool[o.kind] ??= []).push(o); };

  const size = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 68 : 52;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', size);
  size();

  return {
    runner, take, give,
    move(d) {
      for (const o of scroll) { o.position.z += d; if (o.position.z > 20) o.position.z -= o.userData.loop; }
    },
    render(x, menu, shake) {
      const wide = innerWidth > innerHeight;
      // On the menu, slide the view so the runner sits beside (or above) the panel.
      const off = menu ? (innerWidth > 640 ? [-innerWidth * 0.19, 0] : [0, innerHeight * 0.36]) : [0, 0];
      camera.setViewOffset(innerWidth, innerHeight, off[0], off[1], innerWidth, innerHeight);
      camera.position.set(x * 0.55 + shake * (Math.random() - 0.5), 4.7 + shake * (Math.random() - 0.5), wide ? 7.4 : 8.6);
      camera.lookAt(x * 0.45, 1.5, -7);
      renderer.render(scene, camera);
    },
  };
}
