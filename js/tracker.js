// Follows one person through the webcam and turns where they stand into a lane.
// Everything runs in the browser: frames go from the <video> straight into the local model.
const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;
const BONES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28]];

async function download(name, type, onBytes) {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const reader = res.body.getReader(), chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.length);
  }
  return new Blob(chunks, { type });
}

// Lane choice with hysteresis: a bigger step to leave a lane than to stay in it,
// so standing near a boundary doesn't flicker. offset is in shoulder widths.
export function pickLane(offset, lane, reach) {
  const out = reach, back = reach * 0.6;
  if (offset > out) return 1;
  if (offset < -out) return -1;
  if (lane === 1 && offset > back) return 1;
  if (lane === -1 && offset < -back) return -1;
  return 0;
}

export class Tracker {
  constructor(video, overlay) {
    this.video = video;
    this.overlay = overlay;
    this.reach = 0.55;
    this.reset();
  }

  reset() {
    this.body = null;      // latest measurement, or null when nobody is in view
    this.home = null;      // { x, width } where the player stood when calibrated
    this.lane = 0;
    this.lastSeen = 0;
    this.handsSince = 0;
  }

  async openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No camera API', 'NotFoundError');
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false,
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  async loadModel(onMB) {
    if (this.model) return;
    let bytes = 0;
    const add = n => { bytes += n; onMB(bytes / 1e6); };
    const [lib, wasm, task] = await Promise.all([
      import(BASE + 'vision_bundle.js'),
      download('vision_wasm_internal.wasm', 'application/wasm', add),
      download('pose_landmarker_lite.task', 'application/octet-stream', add),
    ]);
    // Reuse the bytes we already have; if blob fetches are not allowed, load by path.
    let wasmBinaryPath = URL.createObjectURL(wasm);
    try { await (await fetch(wasmBinaryPath)).body.cancel(); } catch { wasmBinaryPath = BASE + 'vision_wasm_internal.wasm'; }
    const files = { wasmLoaderPath: BASE + 'vision_wasm_internal.js', wasmBinaryPath };
    const modelAssetBuffer = new Uint8Array(await task.arrayBuffer());
    const make = delegate => lib.PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1,
    });
    try { this.model = await make('GPU'); } catch { this.model = await make('CPU'); }
  }

  close() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.reset();
  }

  get live() { return !!this.stream && this.stream.getVideoTracks()[0]?.readyState === 'live'; }
  get missingFor() { return performance.now() - this.lastSeen; }

  // Call once per animation frame; it only does work when the camera has a new frame.
  update() {
    const v = this.video;
    if (!this.model || !this.stream || v.readyState < 2 || v.currentTime === this.frameTime) return;
    this.frameTime = v.currentTime;
    const now = performance.now();
    const p = this.model.detectForVideo(v, now).landmarks[0];
    const seen = p && p[11].visibility > 0.5 && p[12].visibility > 0.5;
    if (seen) {
      const aspect = v.videoWidth / v.videoHeight;
      const px = i => (1 - p[i].x) * aspect, py = i => p[i].y; // mirrored, in frame heights
      const x = (px(11) + px(12)) / 2;
      // Shoulders look narrow when the player turns, so torso length sets a minimum width.
      const hips = p[23].visibility > 0.5 && p[24].visibility > 0.5;
      const torso = hips ? Math.hypot((px(23) + px(24)) / 2 - x, (py(23) + py(24) - py(11) - py(12)) / 2) : 0;
      const width = Math.max(Math.hypot(px(11) - px(12), py(11) - py(12)), torso * 0.7);
      const raise = (s, w) => p[w].visibility > 0.4 ? Math.atan2(Math.abs(px(w) - px(s)), py(w) - py(s)) : 0;
      const b = this.body, k = 0.65;
      this.body = {
        x: b ? b.x + (x - b.x) * k : x,
        width: b ? b.width + (width - b.width) * 0.2 : width,
        frame: x / aspect, aspect,
        leftArm: raise(11, 15), rightArm: raise(12, 16), // 0 = hanging down, PI = straight up
        handsUp: py(15) < py(0) && py(16) < py(0) && p[15].visibility > 0.4 && p[16].visibility > 0.4,
      };
      this.lastSeen = now;
      if (!this.body.handsUp) this.handsSince = 0; else this.handsSince ||= now;
      if (this.home) this.lane = pickLane((this.body.x - this.home.x) / this.home.width, this.lane, this.stepSize());
    } else if (this.missingFor > 400) {
      this.body = null;
      this.handsSince = 0;
    }
    this.draw(seen ? p : null);
  }

  // Never ask for a step that would take the player out of the picture.
  stepSize() {
    const { x, width, aspect } = this.home;
    return Math.min(this.reach, Math.max(0.2, (Math.min(x, aspect - x) - width / 2) / width * 0.75));
  }

  handsHeld(ms) { return this.handsSince > 0 && performance.now() - this.handsSince > ms; }

  calibrate() {
    this.home = { x: this.body.x, width: this.body.width, aspect: this.body.aspect };
    this.lane = 0;
  }

  // What is wrong with where the player is standing, or '' when it is good.
  advice() {
    const b = this.body;
    if (!b) return 'Step into view';
    if (b.width > 0.42) return 'Take a step back';
    if (b.width < 0.09) return 'Come a little closer';
    if (b.frame < 0.36) return 'Move to your right';
    if (b.frame > 0.64) return 'Move to your left';
    return '';
  }

  draw(p) {
    const c = this.overlay, W = c.width = this.video.videoWidth, H = c.height = this.video.videoHeight;
    const g = c.getContext('2d');
    if (this.home) {
      const { x, width, aspect } = this.home, step = this.stepSize() * width;
      const at = u => W * (1 - u / aspect), l = at(x - step), r = at(x + step);
      const zone = { '-1': [l, W], 0: [r, l], 1: [0, r] }[this.lane];
      g.fillStyle = 'rgba(255,201,77,.38)';
      g.fillRect(zone[0], 0, zone[1] - zone[0], H);
      g.fillStyle = '#fff6e6';
      g.fillRect(l - 2, 0, 4, H);
      g.fillRect(r - 2, 0, 4, H);
    }
    if (!p) return;
    g.strokeStyle = '#fff'; g.lineWidth = W / 80; g.lineCap = 'round';
    g.beginPath();
    for (const [a, b] of BONES) if (p[a].visibility > 0.4 && p[b].visibility > 0.4) {
      g.moveTo(p[a].x * W, p[a].y * H);
      g.lineTo(p[b].x * W, p[b].y * H);
    }
    g.stroke();
    g.fillStyle = '#e8412f';
    g.beginPath();
    g.arc((p[11].x + p[12].x) / 2 * W, (p[11].y + p[12].y) / 2 * H, W / 36, 0, 7);
    g.fill();
  }
}
