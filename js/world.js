// Scene, props and the runner. Each prop is baked into one vertex-coloured mesh.
import * as THREE from 'three';
export { THREE };
export const LANE = 2.3;

const C = { honey: '#e9ad63', honey2: '#dd9a4e', honey3: '#f2bd78', post: '#8a5636', white: '#fff6e6', red: '#e8412f', sea: '#0d7377',
  teal: '#19a0a0', sun: '#ffc94d', ink: '#12343b', skin: '#b9724a', pink: '#ff9d8a', blue: '#2f6fb0' };

// Shared material that curves the world down towards the horizon.
const makeBent = () => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = bend;
  return m;
};
const bend = s => {
  s.vertexShader = s.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n mvPosition.y -= 0.0011 * mvPosition.z * mvPosition.z; gl_Position = projectionMatrix * mvPosition;');
};
const bent = makeBent(), wet = makeBent();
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

/* ---------- never the same thing twice ---------- */
const PAINT = [C.red, C.teal, C.sun, C.blue, C.pink, '#7a4f9e', '#f08a3c', '#fff6e6'];
const rnd = (a, b) => a + Math.random() * (b - a);
const int = (a, b) => Math.floor(rnd(a, b + 1));
export const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) { const j = int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
// A bag hands out each of its items once, in random order, before refilling.
const bag = items => { let left = []; return () => (left.length ? left : (left = shuffle([...items]))).pop(); };
const PAIRS = PAINT.flatMap(a => PAINT.filter(b => b !== a).map(b => [a, b])); // 56 colour schemes
const TAU = Math.PI * 2, H = Math.PI / 2;
const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n);
const dome = r => new THREE.SphereGeometry(r, 12, 6, 0, TAU, 0, H);
const canopy = (r, h, y, a, b, x = 0) => [...Array(8).keys()].map(i => [new THREE.ConeGeometry(r, h, 3, 1, false, i * Math.PI / 4, Math.PI / 4), i % 2 ? a : b, [x, y, 0]]);
const wheels = (x, r, c) => [-1, 1].flatMap(s => [[cyl(r, r, 0.12, 14), C.ink, [s * x, r, 0], [0, 0, H]], [cyl(r / 3, r / 3, 0.16, 8), c, [s * x, r, 0], [0, 0, H]]]);

/* ---------- obstacles: [parts, height of the top] from a colour scheme; about 1.9 wide ---------- */
const slatted = (x, y, z, s, a, b) => {
  const out = [[box(s, s, s), a, [x, y + s / 2, z]]];
  for (const k of [0.08, 0.5, 0.92]) out.push([box(s * 1.05, s * 0.13, s * 1.05), b, [x, y + s * k, z]]);
  out.push([box(s * 0.12, s, 0.05), b, [x, y + s / 2, z + s / 2 + 0.02], [0, 0, 0.75]]);
  return out;
};
const SOLID = {
  crates: (a, b) => [[...slatted(-0.42, 0, 0, 0.98, a, C.post), ...slatted(0.55, 0, 0.1, 0.84, b, C.post), ...slatted(0, 0.98, 0, 0.86, C.honey2, C.post)], 1.86],
  crab: (a, b) => {
    const p = [[ball(0.72, 12), a, [0, 0.72, 0], [0, 0, 0], [1.15, 0.62, 0.85]], [ball(0.45, 10), b, [0, 0.92, 0.05], [0, 0, 0], [1.3, 0.6, 0.9]]];
    for (const s of [-1, 1]) {
      p.push([cyl(0.05, 0.05, 0.5, 6), a, [s * 0.34, 1.3, 0.3]], [ball(0.16, 8), '#fff', [s * 0.34, 1.6, 0.3]], [ball(0.08, 6), C.ink, [s * 0.34, 1.62, 0.43]],
        [cyl(0.1, 0.12, 0.6, 6), a, [s * 0.82, 1, 0.3], [0, 0, -s * 0.8]], [ball(0.34, 8), b, [s * 0.92, 1.42, 0.35], [0, 0, s * 0.3], [0.8, 1.15, 0.6]], [box(0.13, 0.42, 0.5), C.ink, [s * 0.9, 1.68, 0.35], [0, 0, s * 0.35]]);
      for (const z of [-0.4, 0, 0.4]) p.push([cyl(0.07, 0.04, 0.8, 5), a, [s * 0.85, 0.36, z], [0, 0, s * 0.75]]);
    }
    return [p, 1.12];
  },
  cart: (a, b) => [[[box(1.75, 0.85, 1.1), a, [0, 0.85, 0]], [box(1.8, 0.16, 1.15), b, [0, 1.3, 0]], [cyl(0.04, 0.04, 1.5, 6), C.post, [0, 2, 0]], ...canopy(1.15, 0.5, 2.8, a, b), ...wheels(0.92, 0.36, b), [cone(0.2, 0.55, 8), C.honey2, [0, 0.78, 0.58], [Math.PI, 0, 0]], [ball(0.23, 8), b, [0, 1.1, 0.58]]], 3.03],
  sign: (a, b) => [[[box(1.9, 0.5, 0.12), a, [0, 1.35, 0]], [box(1.9, 0.34, 0.12), b, [0, 0.7, 0]], ...[-0.7, -0.23, 0.24, 0.7].map(x => [box(0.2, 0.47, 0.14), C.ink, [x, 1.35, 0], [0, 0, -0.6]]),
    ...[-0.8, 0.8].flatMap(x => [[box(0.12, 1.75, 0.12), C.post, [x, 0.87, 0.16], [0.18, 0, 0]], [box(0.12, 1.75, 0.12), C.post, [x, 0.87, -0.16], [-0.18, 0, 0]]])], 1.6],
  castle: (a, b) => [[[box(1.7, 0.7, 1.1), C.honey3, [0, 0.35, 0]], [box(0.5, 0.45, 0.05), C.post, [0, 0.25, 0.56]], ...[[-0.65, 0.35], [0.65, 0.35], [-0.65, -0.35], [0.65, -0.35]].flatMap(([x, z]) => [[cyl(0.24, 0.32, 1.25, 10), C.honey, [x, 0.62, z]], [cone(0.3, 0.45), a, [x, 1.45, z]]]), [cyl(0.3, 0.38, 1.5, 10), C.honey, [0, 0.95, 0]], [cyl(0.36, 0.36, 0.14, 10), b, [0, 1.72, 0]]], 1.79],
  rowboat: (a, b) => [[[cyl(0.85, 0.5, 0.75, 8), a, [0, 0.45, 0], [0, 0, 0], [1.12, 1, 0.75]], [cyl(0.9, 0.86, 0.14, 8), b, [0, 0.86, 0], [0, 0, 0], [1.12, 1, 0.75]], [box(1.5, 0.08, 0.3), C.honey, [0, 0.95, 0]], ...[-1, 1].map(s => [box(0.09, 2, 0.09), C.post, [s * 0.55, 1.2, 0.35], [0, 0, s * 0.5]])], 0.99],
  boards: (a, b) => [[...[-0.62, 0, 0.62].flatMap((x, i) => [[ball(0.5, 12), [a, b, C.white][i], [x, 1.2, 0], [0, 0, 0], [0.56, 2.4, 0.18]], [box(0.05, 2.1, 0.03), [b, a, a][i], [x, 1.2, 0.09]]]), [box(1.9, 0.16, 0.5), C.post, [0, 0.5, 0]], [box(1.9, 0.14, 0.7), C.post, [0, 0.07, 0]]], 2.38],
  anchor: (a, b) => [[[ring(0.75, 0.13, Math.PI), a, [0, 0.95, 0], [0, 0, Math.PI]], [box(0.2, 1.7, 0.2), a, [0, 1, 0]], [box(1.1, 0.17, 0.2), b, [0, 1.6, 0]], [ring(0.2, 0.07), a, [0, 2, 0]], ...[-1, 1].map(s => [cone(0.24, 0.5, 4), a, [s * 0.76, 1.1, 0]]), [box(1.4, 0.2, 0.9), C.post, [0, 0.1, 0]]], 2.25],
  cases: (a, b) => [[...[[0, 0.35, 1.6, 0.65, a], [0.1, 0.92, 1.35, 0.45, b], [-0.1, 1.36, 1, 0.42, C.honey2]].flatMap(([x, y, w, h, c]) => [[box(w, h, 0.7), c, [x, y, 0]], [box(0.1, h * 1.03, 0.73), C.post, [x - w * 0.3, y, 0]], [box(0.1, h * 1.03, 0.73), C.post, [x + w * 0.3, y, 0]], [box(0.3, 0.08, 0.1), C.ink, [x, y, 0.39]]])], 1.57],
  octopus: (a, b) => [[[ball(0.62, 12), a, [0, 1.2, 0], [0, 0, 0], [1, 1.15, 0.95]], ...[-1, 1].flatMap(s => [[ball(0.17, 8), '#fff', [s * 0.24, 1.3, 0.54]], [ball(0.09, 6), C.ink, [s * 0.24, 1.3, 0.69]]]),
    ...[...Array(8).keys()].flatMap(i => { const t = i * TAU / 8 + 0.2, x = Math.cos(t), z = Math.sin(t) * 0.7; return [[cyl(0.13, 0.19, 0.8, 7), a, [x * 0.5, 0.45, z * 0.5], [z * 0.7, 0, -x * 0.7]], [ball(0.17, 7), b, [x * 0.82, 0.17, z * 0.82]]]; })], 1.9],
  drum: (a, b) => [[[cyl(0.85, 0.85, 1.15, 16), a, [0, 0.7, 0], [0, 0, 0], [1, 1, 0.8]], [cyl(0.9, 0.9, 0.14, 16), b, [0, 0.16, 0], [0, 0, 0], [1, 1, 0.8]], [cyl(0.9, 0.9, 0.14, 16), b, [0, 1.25, 0], [0, 0, 0], [1, 1, 0.8]], [cyl(0.8, 0.8, 0.05, 16), C.white, [0, 1.34, 0], [0, 0, 0], [1, 1, 0.8]], ...[...Array(8).keys()].map(i => [box(0.05, 1.05, 0.05), C.white, [Math.cos(i * 0.785) * 0.87, 0.7, Math.sin(i * 0.785) * 0.7], [0, 0, i % 2 ? 0.25 : -0.25]])], 1.37],
  bucket: (a, b) => [[[cyl(0.75, 0.55, 1.15, 14), a, [0, 0.6, 0]], [cyl(0.82, 0.82, 0.13, 14), b, [0, 1.15, 0]], [dome(0.7), C.honey3, [0, 1.15, 0], [0, 0, 0], [1, 0.55, 1]], [ring(0.75, 0.05, Math.PI), b, [0, 1.1, 0]], [cyl(0.06, 0.06, 1.5, 6), C.white, [0.72, 1.1, 0.3], [0, 0, -0.35]], [box(0.35, 0.5, 0.08), b, [0.93, 0.4, 0.3], [0, 0, -0.35]]], 1.85],
  fishbox: (a, b) => [[[box(1.8, 0.75, 1), a, [0, 0.38, 0]], [box(1.6, 0.1, 0.85), '#dff4f7', [0, 0.77, 0]], ...[-0.55, 0, 0.55].flatMap((x, i) => [[ball(0.3, 10), i % 2 ? b : '#8fb6c4', [x, 1, 0], [0.3, 0, 0], [0.6, 0.7, 1.7]], [cone(0.26, 0.35, 4), i % 2 ? b : '#8fb6c4', [x, 1.2, -0.58], [H, 0, 0], [1, 1, 0.4]], [ball(0.05, 5), C.ink, [x + 0.13, 1.02, 0.35]]])], 1.18],
  chair: (a, b) => [[...[0, 1, 2, 3, 4].map(i => [box(1.4, 0.08, 0.3), i % 2 ? a : b, [0, 0.6 + i * 0.29, 0.4 - i * 0.22], [0.9, 0, 0]]), ...[-1, 1].flatMap(s => [[box(0.1, 2.1, 0.1), C.post, [s * 0.78, 1, -0.1], [-0.65, 0, 0]], [box(0.1, 1.5, 0.1), C.post, [s * 0.78, 0.6, 0], [0.75, 0, 0]]])], 1.86],
  popcorn: (a, b) => [[[box(1.35, 0.8, 0.95), a, [0, 0.7, 0]], ...[-0.5, 0, 0.5].map(x => [box(0.18, 0.82, 0.97), b, [x, 0.7, 0]]), ...wheels(0.72, 0.3, b), [box(1.15, 0.8, 0.8), '#fdf0c0', [0, 1.5, 0]], ...[...Array(9).keys()].map(i => [ball(0.13, 5), C.sun, [(i % 3 - 1) * 0.32, 1.45 + Math.floor(i / 3) * 0.17, 0.42]]), [box(1.4, 0.15, 1), a, [0, 1.96, 0]]], 2.04],
  bell: (a, b) => [[[cyl(0.35, 0.8, 1.05, 14), a, [0, 1.1, 0]], [dome(0.36), a, [0, 1.6, 0]], [cyl(0.84, 0.84, 0.12, 14), b, [0, 0.58, 0]], [ball(0.17, 8), C.ink, [0, 0.45, 0]], ...[-1, 1].map(s => [box(0.15, 2.2, 0.2), C.post, [s * 0.92, 1.1, 0]]), [box(2, 0.17, 0.24), C.post, [0, 2.22, 0]]], 2.3],
  buoy: (a, b) => [[[cyl(0.75, 0.85, 0.5, 14), a, [0, 0.3, 0]], [cone(0.62, 1.5, 12), b, [0, 1.25, 0]], [cyl(0.42, 0.5, 0.25, 12), C.white, [0, 1.05, 0]], [cyl(0.17, 0.17, 0.3, 8), a, [0, 1.95, 0]]], 2.1],
  pots: (a, b) => [[...[[-0.48, 0.4], [0.48, 0.4], [0, 1.15]].flatMap(([x, y], i) => [[cyl(0.4, 0.4, 0.9, 10), i % 2 ? a : b, [x, y, 0], [H, 0, 0]], ...[-0.4, 0, 0.4].map(z => [ring(0.41, 0.05), C.post, [x, y, z]])])], 1.58],
  telescope: (a, b) => [[...[0, 1, 2].map(i => [cyl(0.05, 0.07, 1.5, 6), C.post, [Math.cos(i * 2.09) * 0.38, 0.7, Math.sin(i * 2.09) * 0.38], [Math.sin(i * 2.09) * -0.5, 0, Math.cos(i * 2.09) * 0.5]]), [cyl(0.25, 0.32, 1.7, 12), a, [0, 1.65, 0], [0, 0, 1.2]], [cyl(0.36, 0.36, 0.25, 12), b, [-0.75, 1.95, 0], [0, 0, 1.2]], [cyl(0.29, 0.29, 0.2, 12), b, [0.7, 1.4, 0], [0, 0, 1.2]]], 1.95],
  piano: (a, b) => [[[box(1.8, 1.3, 0.65), a, [0, 0.75, -0.1]], [box(1.8, 0.14, 0.5), b, [0, 0.8, 0.4]], [box(1.6, 0.06, 0.32), '#fff', [0, 0.9, 0.42]], ...[...Array(8).keys()].map(i => [box(0.07, 0.06, 0.2), C.ink, [i * 0.2 - 0.7, 0.95, 0.36]]), [box(1.9, 0.1, 0.8), b, [0, 1.44, -0.1]], ...[-0.8, 0.8].map(x => [box(0.12, 0.75, 0.12), b, [x, 0.38, 0.55]])], 1.49],
  // These two roll, so they carry nothing on top.
  barrel: (a, b) => [[[cyl(0.7, 0.7, 1.7, 14), a, [0, 0, 0], [0, 0, H]], ...[-0.75, -0.25, 0.25, 0.75].map(x => [cyl(0.76, 0.76, 0.14, 14), b, [x, 0, 0], [0, 0, H]]), ...[-0.87, 0.87].map(x => [box(0.06, 1.1, 0.24), b, [x, 0, 0]])], 0, 0.76],
  beachball: (a, b) => [[...[...Array(6).keys()].map(i => [new THREE.SphereGeometry(0.95, 4, 10, i * TAU / 6, TAU / 6), [a, C.white, b][i % 3], [0, 0, 0], [0, 0, H]])], 0, 0.95],
};
const TOPPER = [
  null,
  c => [[ball(0.22, 8), '#fff', [0, 0.24, 0], [0, 0, 0], [0.8, 0.8, 1.35]], [ball(0.14, 8), '#fff', [0, 0.48, 0.24]], [cone(0.05, 0.2, 6), '#f08a3c', [0, 0.46, 0.44], [H, 0, 0]], [box(0.5, 0.06, 0.34), '#9fb0b5', [0, 0.32, -0.05]]], // gull
  c => [[cyl(0.03, 0.03, 0.9, 5), C.post, [0, 0.45, 0]], [box(0.55, 0.32, 0.03), c, [0.29, 0.72, 0]]], // flag
  c => [[ball(0.24, 8), '#f2b134', [0, 0.26, 0], [0, 0, 0], [0.85, 1.15, 0.85]], [cone(0.17, 0.42, 6), '#3d8f4d', [0, 0.7, 0]]], // pineapple
  c => [[cyl(0.44, 0.44, 0.05, 14), C.honey3, [0, 0.03, 0]], [dome(0.26), C.honey3, [0, 0.05, 0]], [cyl(0.27, 0.27, 0.07, 14), c, [0, 0.1, 0]]], // sunhat
  c => [[cyl(0.17, 0.2, 0.09, 8), C.ink, [0, 0.05, 0]], [cyl(0.14, 0.14, 0.34, 8), '#ffe9a8', [0, 0.26, 0]], [cone(0.2, 0.17, 8), C.ink, [0, 0.52, 0]]], // lantern
  c => [[cone(0.24, 0.62, 10), '#f08a3c', [0, 0.35, 0]], [cyl(0.15, 0.18, 0.12, 10), '#fff', [0, 0.35, 0]], [box(0.5, 0.06, 0.5), '#f08a3c', [0, 0.03, 0]]], // cone
  c => [[ball(0.25, 9), c, [0, 0.22, 0], [0, 0, 0], [1, 0.8, 1]], [cyl(0.04, 0.05, 0.3, 6), c, [0.3, 0.28, 0], [0, 0, -0.8]], [ring(0.13, 0.03), c, [-0.27, 0.24, 0]], [ball(0.05, 5), C.ink, [0, 0.46, 0]]], // teapot
  c => [[ring(0.27, 0.11), c, [0, 0.12, 0], [H, 0, 0]], [ring(0.24, 0.1), C.white, [0, 0.28, 0], [H, 0, 0]]], // quoits
  c => [[cyl(0.17, 0.13, 0.26, 8), '#c96a3f', [0, 0.13, 0]], [ball(0.17, 8), '#3d8f4d', [0, 0.45, 0], [0, 0, 0], [0.8, 1.35, 0.8]], [ball(0.07, 6), c, [0, 0.7, 0]]], // cactus
  c => [[ball(0.3, 10), '#3d8f4d', [0, 0.24, 0], [0, 0, 0], [1.3, 0.85, 0.9]], [box(0.07, 0.45, 0.5), '#8fd06a', [0, 0.25, 0]]], // melon
  c => [[box(0.75, 0.38, 0.28), c, [0, 0.2, 0]], [cyl(0.13, 0.13, 0.04, 12), C.ink, [-0.2, 0.19, 0.15], [H, 0, 0]], [cyl(0.13, 0.13, 0.04, 12), C.ink, [0.2, 0.19, 0.15], [H, 0, 0]], [cyl(0.02, 0.02, 0.6, 4), C.white, [0.3, 0.6, 0], [0, 0, -0.4]]], // radio
];
export const KINDS = Object.keys(SOLID);

// Hands out obstacles so that no kind-and-topper pairing or kind-and-colour pairing comes back in a run.
export function obstacleMaker() {
  const kind = bag(KINDS), paint = {}, top = {};
  let recent = [];
  return () => {
    let k = kind();
    for (let i = 0; recent.includes(k) && i < 30; i++) k = kind();
    recent = [k, ...recent].slice(0, 5);
    const [a, b] = (paint[k] ??= bag(PAIRS))(), [parts, y, axle] = SOLID[k](a, b);
    const n = axle ? 0 : (top[k] ??= bag(TOPPER.keys()))();
    const all = TOPPER[n] ? [...parts, ...TOPPER[n](b).map(([g, c, p, ...r]) => [g, c, [p[0], p[1] + y, p[2]], ...r])] : parts;
    const mesh = bake(all);
    let o = mesh;
    if (axle) { o = new THREE.Group(); mesh.position.y = axle; o.add(mesh); o.spin = mesh; }
    o.kind = k; o.look = [k, a, b, n].join(' '); o.fresh = true;
    return o;
  };
}

const RIM = [C.sun, C.pink, C.red, '#7a4f9e', C.teal, C.blue];
const PICKUP = {
  float: () => bake([...Array(8).keys()].map(i => [ring(0.5, 0.2, Math.PI / 4), i % 2 ? C.white : C.red, [0, 0, 0], [0, 0, i * Math.PI / 4]])),
  magnet: () => bake([[ring(0.42, 0.16, Math.PI), C.red, [0, 0, 0], [0, 0, Math.PI]], ...[-0.42, 0.42].flatMap(x => [[cyl(0.16, 0.16, 0.35), C.red, [x, 0.17, 0]], [cyl(0.16, 0.16, 0.22), C.white, [x, 0.45, 0]]])]),
  kite: () => bake([[cone(0.55, 0.7, 4), C.teal, [0, 0.35, 0], [0, 0, 0], [1, 1, 0.15]], [cone(0.55, 1, 4), C.sun, [0, -0.5, 0], [Math.PI, 0, 0], [1, 1, 0.15]], ...[0, 1, 2].map(i => [box(0.26, 0.1, 0.05), C.red, [i % 2 ? 0.1 : -0.1, -1.1 - i * 0.18, 0]])]),
  bubble: () => bake([[ball(0.55, 14), '#bff3f7'], [ball(0.14, 8), '#ffffff', [-0.25, 0.28, 0.4]], [ring(0.62, 0.05), C.white]]),
  star: () => bake([...[0, 1, 2, 3, 4].map(i => [cone(0.22, 0.62, 6), '#f08a3c', [Math.sin(i * TAU / 5) * -0.35, Math.cos(i * TAU / 5) * 0.35, 0], [0, 0, i * TAU / 5], [1, 1, 0.6]]), [ball(0.27, 9), C.sun, [0, 0, 0], [0, 0, 0], [1, 1, 0.7]]]),
};
RIM.forEach((c, i) => { PICKUP['pearl' + i] = () => bake([[ball(0.25, 10), '#fffdf4'], i % 2 ? [ring(0.33, 0.055), c] : [cyl(0.36, 0.36, 0.07, 5 + i), c, [0, 0, -0.1], [H, 0, 0]]]); });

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

  g.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 14), new THREE.MeshBasicMaterial({ color: '#dffcff', transparent: true, opacity: 0.32, depthWrite: false }));
  g.bubble.position.y = 1.4;
  g.bubble.visible = false;
  g.add(g.bubble);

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

/* ---------- six stretches of pier, each with its own look and buildings ---------- */
const legs = (w, z = 1.4) => [-w, w].map(x => [cyl(0.18, 0.18, 4, 6), C.post, [x, -2.2, z]]);
const floor = (w = 4, d = 4, c = C.post) => [[box(w, 0.3, d), c, [0, -0.2, 0]], ...legs(w / 2 - 0.3)];
const rock = (r, y = -3.3, c = '#6d7f86') => [[new THREE.DodecahedronGeometry(r), c, [0, y, 0], [rnd(0, 3), rnd(0, 3), 0], [1.2, rnd(0.6, 0.9), 1]], [new THREE.DodecahedronGeometry(r * 0.6), '#83959b', [rnd(1, 2), y - 0.3, rnd(-1, 1)]]];
const stripes = (n, w, h, d, a, b) => [...Array(n).keys()].map(i => [box(w / n, h, d), i % 2 ? b : a, [(i + 0.5) * w / n - w / 2, h / 2, 0]]);

// Each builder gets the side of the pier (-1 or 1) and a colour scheme.
export const STRETCHES = [
  { name: 'Beach huts', sky: ['#3fb4c4', '#9fdcd3', '#ffe2b8'], sea: '#22a6a4', deck: ['#e9ad63', '#dd9a4e', '#f2bd78'], rail: '#fff6e6', line: '#fff6e6', build: {
    hut: (s, a, b) => { const h = rnd(2, 3), n = int(5, 9); return [...floor(), ...stripes(n, 3, h, 2.6, a, b), [cyl(0.01, 1.95, rnd(0.8, 1.5), 4), a, [0, h + 0.5, 0], [0, Math.PI / 4, 0], [1.15, 1, 1.05]], [box(0.08, 1.7, 0.9), C.ink, [-s * 1.53, 0.9, 0]]]; },
    parasol: (s, a, b) => [...floor(4, 4, C.honey2), [cyl(0.06, 0.06, 3, 6), C.white, [0, 1.4, 0]], ...canopy(rnd(1.4, 2.1), rnd(0.6, 1.1), 3, a, b), [box(0.9, 0.08, 1.2), b, [-s * 0.9, 0.5, 0.2], [0.25, 0, 0]], [box(0.9, 0.08, 1), b, [-s * 0.9, 0.95, -0.6], [1.1, 0, 0]]],
    yacht: (s, a, b) => { const h = rnd(3.5, 6); return [[box(1.7, 0.7, rnd(3.5, 5)), a, [s * 2.6, -3.1, 0]], [cyl(0.07, 0.07, h + 1, 6), C.post, [s * 2.6, -2.6 + h / 2, 0]], [cone(1.5, h, 3), b, [s * 2.6, -2 + h / 2, 0.6], [0, 0, 0], [0.08, 1, 1]]]; },
    lifeguard: (s, a, b) => [...floor(3, 3), ...[-0.8, 0.8].flatMap(x => [-0.7, 0.7].map(z => [box(0.14, 2.6, 0.14), C.white, [x, 1.3, z]])), [box(2.1, 0.15, 2), a, [0, 2.6, 0]], [box(1.5, 1.2, 1.3), b, [0, 3.2, 0]], [box(2.2, 0.16, 2.1), a, [0, 3.9, 0], [0, 0, rnd(-0.12, 0.12)]]],
  } },
  { name: 'Fishing harbour', sky: ['#4aa6cf', '#b4dfe0', '#fff0cf'], sea: '#1f8fa8', deck: ['#a98667', '#97745a', '#b8967a'], rail: '#8a5636', line: '#ffc94d', build: {
    shack: (s, a, b) => { const h = rnd(1.8, 2.6), w = rnd(2.6, 3.6); return [...floor(), [box(w, h, 2.6), a, [0, h / 2, 0]], [box(w * 0.62, 0.14, 3), b, [-w * 0.26, h + 0.42, 0], [0, 0, 0.6]], [box(w * 0.62, 0.14, 3), b, [w * 0.26, h + 0.42, 0], [0, 0, -0.6]], [cyl(0.13, 0.13, 1.1, 6), C.ink, [w * 0.25, h + 1, -0.6]], [box(0.08, 0.7, 0.7), '#dff4f7', [-s * w / 2, 1.1, 0]]]; },
    nets: (s, a, b) => { const n = int(4, 7); return [...floor(4, 3), ...[-1.6, 1.6].map(x => [box(0.14, 2.8, 0.14), C.post, [x, 1.4, 0]]), [box(3.6, 0.12, 0.12), C.post, [0, 2.7, 0]], ...[...Array(n).keys()].flatMap(i => [[box(0.05, 2.2, 0.05), a, [i * 3 / n - 1.3, 1.6, 0], [0, 0, 0.25]], [box(0.05, 2.2, 0.05), a, [i * 3 / n - 1.3, 1.6, 0], [0, 0, -0.25]], [ball(0.18, 7), b, [i * 3 / n - 1.3, 2.62, 0.1]]])]; },
    trawler: (s, a, b) => [[cyl(1.5, 1, 1.4, 8), a, [s * 2.4, -2.7, 0], [0, 0, 0], [0.8, 1, rnd(1.5, 2.1)]], [box(1.5, 1.4, 1.4), C.white, [s * 2.4, -1.4, -0.8]], [box(1.7, 0.15, 1.6), b, [s * 2.4, -0.65, -0.8]], [cyl(0.07, 0.07, rnd(3, 5), 6), C.post, [s * 2.4, -0.2, 0.9]], [box(0.09, 0.09, 2.4), C.post, [s * 2.4, 0.4, 1.4], [0.6, 0, 0]]],
    potstack: (s, a, b) => [...floor(3.4, 2.6), ...[...Array(int(5, 10)).keys()].flatMap(i => { const x = (i % 3 - 1) * 0.95, y = 0.4 + Math.floor(i / 3) * 0.78; return [[cyl(0.38, 0.38, 1.1, 9), i % 2 ? a : b, [x, y, 0], [H, 0, 0]], [ring(0.4, 0.05), C.post, [x, y, 0.5]]]; })],
  } },
  { name: 'Funfair', sky: ['#5a9fe0', '#c3d8f2', '#ffdcc2'], sea: '#2b9bc0', deck: ['#f0b7a0', '#e8a58c', '#f7cbb7'], rail: '#e8412f', line: '#ffffff', build: {
    carousel: (s, a, b) => { const n = int(4, 7); return [...floor(4.6, 4.6), [cyl(2, 2, 0.3, 18), a, [0, 0.15, 0]], [cyl(0.35, 0.35, 2.6, 10), b, [0, 1.5, 0]], ...canopy(2.3, rnd(0.9, 1.5), 3.2, a, b), ...[...Array(n).keys()].flatMap(i => { const x = Math.cos(i * TAU / n) * 1.5, z = Math.sin(i * TAU / n) * 1.5, y = rnd(0.8, 1.4); return [[cyl(0.04, 0.04, 2.5, 5), C.sun, [x, 1.5, z]], [ball(0.28, 8), PAINT[i], [x, y, z], [0, -i * TAU / n, 0], [0.7, 0.8, 1.5]]]; })]; },
    slide: (s, a, b) => { const h = rnd(4, 6); return [...floor(), ...[...Array(5).keys()].map(i => [cyl(1.3 - (i + 1) * 0.14, 1.3 - i * 0.14, h / 5, 12), i % 2 ? a : b, [0, (i + 0.5) * h / 5, 0]]), ...[...Array(12).keys()].map(i => [box(0.8, 0.1, 0.7), C.sun, [Math.cos(i * 0.75) * 1.45, 0.3 + i * h / 14, Math.sin(i * 0.75) * 1.45], [0, -i * 0.75, 0]]), [cone(0.85, 1, 12), a, [0, h + 0.5, 0]]]; },
    tent: (s, a, b) => { const r = rnd(1.5, 2), h = rnd(1.4, 2.2); return [...floor(4.4, 4.4), ...[...Array(10).keys()].map(i => [new THREE.CylinderGeometry(r, r, h, 2, 1, true, i * TAU / 10, TAU / 10), i % 2 ? a : b, [0, h / 2, 0]]), ...canopy(r * 1.15, rnd(1, 1.8), h + 0.6, a, b), [box(0.6, 0.35, 0.04), b, [0.3, h + 1.9, 0]], [cyl(0.03, 0.03, 1, 5), C.post, [0, h + 1.6, 0]]]; },
    balloons: (s, a, b) => [...floor(2.4, 2.4), [box(0.9, 0.9, 0.9), a, [0, 0.45, 0]], ...[...Array(int(5, 9)).keys()].flatMap(i => { const x = rnd(-1, 1), y = rnd(2.4, 4.2), z = rnd(-0.8, 0.8); return [[ball(0.42, 9), i % 3 ? (i % 2 ? a : b) : PAINT[i % 8], [x, y, z], [0, 0, 0], [1, 1.2, 1]], [box(0.02, y - 1, 0.02), C.white, [x * 0.55, (y + 0.7) / 2, z * 0.55], [0, 0, -x * 0.3]]]; })],
  } },
  { name: 'Pier gardens', sky: ['#6f9ed6', '#efc9c0', '#ffc78f'], sea: '#2f9c9a', deck: ['#d9c6a0', '#cbb58b', '#e6d6b5'], rail: '#3d8f4d', line: '#e8412f', build: {
    palm: (s, a, b) => { const h = rnd(3, 5), n = int(6, 9); return [...floor(2.6, 2.6), [cyl(0.85, 0.65, 0.8, 10), a, [0, 0.4, 0]], [cyl(0.14, 0.24, h, 7), C.post, [0, h / 2 + 0.5, 0]], ...[...Array(n).keys()].map(i => [cone(0.28, 2, 4), i % 2 ? '#3d8f4d' : '#5aab58', [Math.cos(i * TAU / n) * 0.85, h + 0.45, Math.sin(i * TAU / n) * 0.85], [Math.sin(i * TAU / n) * 1.8, 0, -Math.cos(i * TAU / n) * 1.8]]), [ball(0.2, 6), b, [0.2, h + 0.3, 0.2]]]; },
    glasshouse: (s, a, b) => { const w = rnd(2.6, 3.6), h = rnd(1.8, 2.4); return [...floor(), [box(w, h, 2.8), '#bfe9e4', [0, h / 2, 0]], [cyl(w * 0.5, w * 0.5, 2.8, 14, 1), '#d4f3ee', [0, h, 0], [H, 0, 0], [1, 1, 0.7]], ...[-0.5, -0.17, 0.17, 0.5].map(k => [box(0.09, h, 2.9), a, [k * w, h / 2, 0]]), [box(w + 0.1, 0.12, 2.9), b, [0, h, 0]]]; },
    topiary: (s, a, b) => [...floor(3.6, 2.4), ...[-1, 0, 1].flatMap(x => { const n = int(1, 3); return [[box(0.7, 0.6, 0.7), x ? a : b, [x * 1.15, 0.3, 0]], [cyl(0.07, 0.07, 0.6, 5), C.post, [x * 1.15, 0.8, 0]], ...[...Array(n).keys()].map(i => [ball(0.5 - i * 0.12, 9), i % 2 ? '#5aab58' : '#3d8f4d', [x * 1.15, 1.3 + i * 0.7, 0]])]; })],
    bandstand: (s, a, b) => { const n = int(5, 8), h = rnd(2.2, 3); return [...floor(4.4, 4.4), [cyl(1.9, 2, 0.4, n), a, [0, 0.2, 0]], ...[...Array(n).keys()].map(i => [cyl(0.08, 0.08, h, 6), C.white, [Math.cos(i * TAU / n) * 1.7, h / 2 + 0.3, Math.sin(i * TAU / n) * 1.7]]), [dome(2.1), b, [0, h + 0.3, 0], [0, 0, 0], [1, 0.6, 1]], [ball(0.2, 7), a, [0, h + 1.6, 0]]]; },
  } },
  { name: 'Lighthouse rocks', sky: ['#6b7fc0', '#eba9a4', '#ff9c70'], sea: '#2b7d92', deck: ['#8f9aa0', '#7f8b92', '#a1abb0'], rail: '#fff6e6', line: '#ff9d8a', build: {
    lighthouse: (s, a, b) => { const n = int(4, 6), h = rnd(0.9, 1.3); return [...rock(2.4), ...[...Array(n).keys()].map(i => [cyl(1.05 - (i + 1) * 0.09, 1.05 - i * 0.09, h, 12), i % 2 ? a : b, [0, -2.2 + (i + 0.5) * h, 0]]), [cyl(0.85, 0.85, 0.12, 12), C.ink, [0, -2.2 + n * h, 0]], [cyl(0.4, 0.4, 0.7, 10), '#ffe9a8', [0, -1.8 + n * h, 0]], [cone(0.6, 0.6, 12), a, [0, -1.15 + n * h, 0]]]; },
    stack: (s, a, b) => { const n = int(2, 4); return [...rock(rnd(1.8, 2.8)), ...[...Array(n).keys()].map(i => [new THREE.DodecahedronGeometry(1.5 - i * 0.28), ['#6d7f86', '#83959b', '#5f7078'][i % 3], [rnd(-0.4, 0.4), -1.8 + i * 1.5, 0], [rnd(0, 3), i, 0]]), [ball(0.24, 7), C.ink, [0, -1.8 + n * 1.5 - 0.1, 0], [0, 0, 0], [0.8, 1.5, 0.8]], [cone(0.07, 0.35, 5), b, [-s * 0.2, -1.4 + n * 1.5, 0], [0, 0, s * H]]]; },
    beacon: (s, a, b) => { const h = rnd(2.5, 4); return [[cyl(1.2, 1.3, 0.8, 12), a, [0, -3.2, 0]], ...[0, 1, 2, 3].map(i => [cyl(0.06, 0.06, h, 5), b, [Math.cos(i * H) * 0.5, -2.8 + h / 2, Math.sin(i * H) * 0.5], [Math.sin(i * H) * -0.13, 0, Math.cos(i * H) * 0.13]]), [ball(0.4, 9), '#ffe9a8', [0, -2.6 + h, 0]], [box(0.8, 0.8, 0.08), a, [0, -3 + h * 0.6, 0.4], [0, 0, Math.PI / 4]]]; },
    cottage: (s, a, b) => { const w = rnd(2.6, 3.4); return [...rock(2.5, -2.6), ...floor(4, 3.4, '#5f7078'), [box(w, 1.7, 2.3), C.white, [0, 0.85, 0]], [cyl(0.01, w * 0.72, rnd(1, 1.7), 4), a, [0, 2.3, 0], [0, Math.PI / 4, 0], [1, 1, 0.8]], [box(0.4, 1.1, 0.4), b, [w * 0.25, 2.6, 0]], [box(0.08, 1.2, 0.7), b, [-s * w / 2, 0.6, 0.4]], [box(0.08, 0.5, 0.5), '#ffe9a8', [-s * w / 2, 1, -0.5]]]; },
  } },
  { name: 'Ferry dock', sky: ['#4b4a8c', '#b56f98', '#ff9a76'], sea: '#2c5f86', deck: ['#7d6f8e', '#6e617f', '#8d7f9d'], rail: '#ffc94d', line: '#ffe9a8', build: {
    kiosk: (s, a, b) => { const h = rnd(2, 2.7); return [...floor(3.6, 3.6), [cyl(1.3, 1.3, h, 6), a, [0, h / 2, 0]], [cone(1.8, rnd(0.8, 1.4), 6), b, [0, h + 0.5, 0]], [box(0.2, 0.9, 1.1), '#ffe9a8', [-s * 1.15, 1.4, 0]], [box(0.6, 0.1, 1.4), C.white, [-s * 1.35, 0.9, 0]]]; },
    clock: (s, a, b) => { const h = rnd(4, 5.6); return [...floor(2.8, 2.8), [box(1.1, h, 1.1), a, [0, h / 2, 0]], [box(1.5, 1.4, 1.5), b, [0, h + 0.6, 0]], [cyl(0.55, 0.55, 0.1, 16), '#fff6e6', [0, h + 0.6, 0.78], [H, 0, 0]], [box(0.07, 0.4, 0.05), C.ink, [0, h + 0.75, 0.86], [0, 0, rnd(-0.5, 0.5)]], [box(0.35, 0.07, 0.05), C.ink, [0.12, h + 0.6, 0.86], [0, 0, rnd(-1, 1)]], [cone(1.1, 1.1, 4), a, [0, h + 1.8, 0], [0, Math.PI / 4, 0]]]; },
    cargo: (s, a, b) => [...floor(4.4, 3.4), ...[...Array(int(2, 4)).keys()].flatMap(i => { const x = (i % 2 - 0.5) * 0.4, c = i % 2 ? b : a, y = 0.7 + i * 1.32; return [[box(3.4, 1.25, 1.8), c, [x, y, 0]], ...[-1.2, -0.4, 0.4, 1.2].map(k => [box(0.1, 1.1, 1.9), C.ink, [x + k, y, 0]])]; })],
    crane: (s, a, b) => { const h = rnd(4.5, 6.5); return [...floor(3, 3), [box(0.5, h, 0.5), a, [0, h / 2, 0]], [box(rnd(4, 5.5), 0.35, 0.4), a, [s * 0.6, h, 0]], [box(0.9, 0.9, 0.9), b, [0, h - 0.8, 0.1]], [box(0.05, 2, 0.05), C.ink, [s * 2.3, h - 1, 0]], [box(0.8, 0.6, 0.8), C.honey2, [s * 2.3, h - 2.2, 0]]]; },
  } },
];

const CHUNK = 18, AHEAD = 140;
function makeDeck(st, from, to) {
  const parts = [], len = to - from, n = Math.round(len), tone = bag([...st.deck, ...st.deck]);
  for (let i = 0; i < n; i++) parts.push([box(8.2 + rnd(-0.12, 0.12), 0.22, 0.94), new THREE.Color(tone()).multiplyScalar(rnd(0.93, 1.04)), [rnd(-0.05, 0.05), -0.11, i - len / 2 + 0.5]]);
  for (const x of [-LANE / 2, LANE / 2]) for (let i = 0; i < n / 3; i++) parts.push([box(0.12, 0.02, 1.5), st.line, [x, 0.01, i * 3 - len / 2 + 1.5]]);
  for (const s of [-1, 1]) {
    parts.push([box(0.14, 0.12, len), st.rail, [s * 4, 1.05, 0]], [box(0.1, 0.08, len), st.rail, [s * 4, 0.6, 0]]);
    for (let z = 3 - len / 2; z < len / 2; z += 6) parts.push([box(0.2, 1.2, 0.2), st.rail, [s * 4, 0.55, z]], [cyl(0.24, 0.24, 4, 8), C.post, [s * 3.8, -2.1, z]]);
  }
  return bake(parts);
}
function makeFoam() {
  const p = [];
  for (let k = 0; k < 34; k++) p.push([box(rnd(1.5, 5), 0.02, 0.22), k % 3 ? '#7fd3cb' : '#eafff6', [(Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() ** 1.6 * 65), -3.55, rnd(-18, 18)]]);
  const f = bake(p); f.castShadow = false;
  return f;
}
// One gateway where each stretch begins, no two built alike.
function makeGate(i) {
  const st = STRETCHES[i], a = RIM[i], b = RIM[(i + 2) % 6], p = [-4.3, 4.3].map(x => [box(0.4, 5, 0.4), a, [x, 2.5, 0]]);
  if (i % 3 === 1) p.push([ring(4.3, 0.2, Math.PI), b, [0, 4.6, 0], [0, 0, 0], [1, 0.45, 1]]);
  else p.push([box(9.2, 0.7, 0.35), b, [0, 5.1, 0]]);
  for (let k = 0; k < 9; k++) p.push([[cone(0.28, 0.6, 3), ball(0.22, 7), cone(0.3, 0.55, 8), ball(0.3, 8), box(0.4, 0.4, 0.2), ball(0.26, 8)][i], k % 2 ? a : st.rail, [k - 4, i % 3 === 1 ? 4.4 + Math.sin((k + 0.5) / 9 * Math.PI) * 1.6 : 4.5, 0.1], [i === 0 || i === 2 ? Math.PI : 0, 0, i === 4 ? 0.78 : 0]]);
  return bake(p);
}
function makeFerry() {
  const p = [[cyl(8, 6.4, 3.6, 10), C.red, [0, -1.9, -8], [0, 0, 0], [1, 1, 1.5]], [cyl(8.2, 8.1, 0.4, 10), C.white, [0, 0, -8], [0, 0, 0], [1, 1, 1.5]], [box(10, 2.6, 11), C.white, [0, 1.5, -10]], [box(8.4, 2.2, 8), C.white, [0, 3.9, -10.5]], [box(10.4, 0.25, 11.4), C.teal, [0, 2.85, -10]], [box(8.8, 0.25, 8.4), C.teal, [0, 5.05, -10.5]], [box(3.4, 1.4, 2.4), C.sun, [0, 5.8, -8.2]],
    [cyl(0.9, 1.05, 3, 12), C.red, [-2, 6.6, -12]], [cyl(0.92, 0.92, 0.6, 12), C.ink, [-2, 8.1, -12]], [cyl(0.9, 1.05, 3, 12), C.red, [2, 6.6, -12]], [cyl(0.92, 0.92, 0.6, 12), C.ink, [2, 8.1, -12]], [box(2.4, 2, 0.1), C.ink, [0, 1.2, -4.45]], [box(4, 0.15, 5), C.sun, [0, 0.1, 1.2]]];
  for (let i = 0; i < 8; i++) if (Math.abs(i - 3.5) > 1.2) p.push([box(0.7, 0.8, 0.1), '#ffe9a8', [(i - 3.5) * 1.2, 1.7, -4.46]]);
  for (let i = 0; i < 6; i++) p.push([box(0.8, 0.8, 0.1), '#ffe9a8', [(i - 2.5) * 1.3, 4.1, -6.46]]);
  return bake(p);
}

export function makeWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#c9e3cc', 60, 135);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 700);
  const glow = new THREE.HemisphereLight('#fff4dc', '#7fb7a8', 2.0);
  const sun = new THREE.DirectionalLight('#ffe0ac', 2.6);
  sun.position.set(-9, 15, 5);
  sun.target.position.set(0, 0, -12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 26, bottom: -16, near: 1, far: 60 });
  sun.shadow.bias = -0.002;
  scene.add(glow, sun, sun.target);

  // The horizon slides past as the run goes on, so new clouds and landmarks keep arriving.
  const land = [];
  for (let i = 0; i < 16; i++) {
    const x = -130 + i * 42 + rnd(-10, 10), y = rnd(38, 74), s = rnd(0.9, 2);
    for (let k = 0, n = int(3, 6); k < n; k++) { const r = rnd(2, 5) * s; land.push([new THREE.CircleGeometry(r, 24), '#fffaf0', [x + (k - n / 2) * 4 * s, y - (5 * s - r) * 0.8, -300 + k * 0.1]]); }
  }
  land.push([ring(15, 0.6), C.red, [88, 8, -290]], [ring(3, 0.8), C.red, [88, 8, -290]], [box(1.2, 32, 1), C.sea, [81, -8, -291], [0, 0, -0.42]], [box(1.2, 32, 1), C.sea, [95, -8, -291], [0, 0, 0.42]]);
  for (let i = 0; i < 6; i++) land.push([box(0.4, 30, 0.4), C.white, [88, 8, -290], [0, 0, i * Math.PI / 6]]);
  for (let i = 0; i < 12; i++) land.push([new THREE.CircleGeometry(2, 16), i % 2 ? C.sun : C.teal, [88 + Math.cos(i * 0.5236) * 15, 8 + Math.sin(i * 0.5236) * 15, -289]]);
  // Hills stand on the sea's horizon line; the first one carries the big wheel.
  for (const [x, w, h] of [[88, 52, 35], [190, 40, 22], [232, 26, 34], [318, 60, 18], [372, 30, 28], [440, 44, 40]]) {
    land.push([new THREE.CircleGeometry(1, 9, 0, Math.PI), '#5f8f94', [x, -56, -295], [0, 0, 0], [w, h, 1]], [new THREE.CircleGeometry(1, 7, 0, Math.PI), '#54828a', [x + w * 0.35, -56, -294], [0, 0, 0], [w * 0.5, h * 0.6, 1]]);
  }
  const horizon = bake(land, far, false);
  const disc = bake([[new THREE.CircleGeometry(17, 48), '#fff0bd', [0, 0, 0]]], far, false);
  scene.add(horizon, disc);

  const water = bake([[new THREE.PlaneGeometry(500, 300, 20, 60).rotateX(-H), '#ffffff', [0, -3.6, -130]]], wet);
  water.castShadow = false;
  scene.add(water);

  const runner = makeRunner();
  scene.add(runner);

  const drop = o => { scene.remove(o); o.traverse(m => m.geometry?.dispose()); };
  let made = [], length = 1, deckAt, foamAt, sideAt, gate, ferry, paints, kinds, sky = -1;
  const place = (o, at) => { o.at = at; made.push(o); scene.add(o); return o; };
  const stretchAt = at => Math.max(0, Math.min(5, Math.floor(at / length * 6)));

  function grow(dist) {
    while (deckAt < dist + AHEAD && deckAt < length + 14) {
      const to = Math.min(deckAt + CHUNK, length + 14);
      place(makeDeck(STRETCHES[stretchAt((deckAt + to) / 2)], deckAt, to), (deckAt + to) / 2);
      deckAt = to;
    }
    for (; foamAt < dist + 160; foamAt += 36) place(makeFoam(), foamAt);
    for (; gate < 6 && gate * length / 6 < dist + AHEAD; gate++) if (gate) place(makeGate(gate), gate * length / 6);
    for (; sideAt < dist + AHEAD && sideAt < length - 6; sideAt += 9) {
      const i = stretchAt(sideAt), build = STRETCHES[i].build, s = Math.round(sideAt / 9) % 2 ? 1 : -1;
      const kind = (kinds[i] ??= bag(Object.keys(build)))(), [a, b] = (paints[kind] ??= bag(PAIRS))();
      const o = place(bake(build[kind](s, a, b)), sideAt + rnd(-1, 1));
      o.position.x = s * rnd(6.6, 7.4);
      o.look = [kind, a, b].join(' ');
    }
    if (!ferry && length < dist + AHEAD) ferry = place(makeFerry(), length + 16);
  }

  const A = new THREE.Color(), B = new THREE.Color();
  const blend = (f, pick) => {
    const i = Math.min(4, Math.floor(f * 5));
    return A.set(pick(STRETCHES[i])).lerp(B.set(pick(STRETCHES[i + 1])), Math.min(1, f * 5 - i));
  };
  function paintSky(f) {
    const step = Math.round(f * 300);
    if (step === sky) return;
    sky = step;
    const [top, mid, low] = [0, 1, 2].map(k => '#' + blend(f, s => s.sky[k]).getHexString());
    document.body.style.background = `linear-gradient(${top},${mid} 34%,${low} 58%)`;
    scene.fog.color.copy(blend(f, s => s.sky[2])).lerp(B.set(mid), 0.35);
    wet.color.copy(blend(f, s => s.sea));
    sun.color.set('#ffe0ac').lerp(B.set('#ff9d78'), f);
    sun.intensity = 2.6 - f * 0.8;
    glow.color.set('#fff4dc').lerp(B.set('#d9b8e8'), f);
    disc.position.set(-34 + f * 26, 34 - f * 40, -340);
    horizon.position.x = -f * 330;
  }

  // Pearls and bonuses are reused; obstacles are built once each and thrown away.
  const pool = {};
  const take = kind => {
    const o = pool[kind]?.pop() ?? PICKUP[kind]();
    o.kind = kind;
    scene.add(o);
    return o;
  };
  const give = o => { if (o.fresh) drop(o); else { scene.remove(o); (pool[o.kind] ??= []).push(o); } };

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
    runner, take, give, add: o => scene.add(o), stretchAt,
    get made() { return made; },
    reset(metres) {
      made.forEach(drop);
      made = []; length = metres; deckAt = -18; foamAt = -18; sideAt = 0; gate = 0; ferry = null; paints = {}; kinds = {}; sky = -1;
      this.move(0);
    },
    move(dist) {
      grow(dist);
      made = made.filter(o => {
        o.position.z = dist - o.at;
        if (o.position.z < 28) return true;
        drop(o);
        return false;
      });
      paintSky(Math.max(0, Math.min(1, dist / length)));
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
