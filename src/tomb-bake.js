// Canvas painting -> PBR texture bytes. One pen draws pigment, height and gold at once; bake() weathers them.
// Runs in a worker (see tomb-jobs.js), or in slices on the main thread where OffscreenCanvas is missing.
import { pause, rng } from './tomb-kit.js';
import { GLYPHS, PIGMENT, figureParts } from './tomb-glyphs.js';

const N = 512;
let noiseTile = null;
/** Tileable fbm, 512x512, 0..1. */
function getNoise() {
  if (noiseTile) return noiseTile;
  const out = new Float32Array(N * N), r = rng(7);
  let amp = 1;
  for (let cells = 4; cells <= 256; cells *= 2, amp *= 0.56) {
    const g = new Float32Array(cells * cells).map(r), step = N / cells;
    for (let y = 0; y < N; y++) {
      const fy = y / step, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = y0 * cells, b = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < N; x++) {
        const fx = x / step, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
        const p = g[a + x0] + (g[a + x1] - g[a + x0]) * sx, q = g[b + x0] + (g[b + x1] - g[b + x0]) * sx;
        out[y * N + x] += amp * (p + (q - p) * sy);
      }
    }
  }
  let lo = 9, hi = -9;
  for (const k of out) { if (k < lo) lo = k; if (k > hi) hi = k; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return (noiseTile = out);
}
export const noise2 = (x, y) => getNoise()[(((y * 64) & (N - 1)) * N) + ((x * 64) & (N - 1))];

export const cvs = (w, h) => { if (globalThis.OffscreenCanvas) return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export class Pen {
  /** w,h in world units; ppu = pixels per unit. World coordinates have y up from the bottom edge. */
  constructor(w, h, ppu) {
    this.w = w; this.h = h; this.ppu = ppu;
    const W = (this.W = Math.round(w * ppu)), H = (this.H = Math.round(h * ppu));
    this.c = cvs(W, H).getContext('2d', { willReadFrequently: true });
    this.z = cvs(W, H).getContext('2d', { willReadFrequently: true });
    this.g = cvs(W, H).getContext('2d', { willReadFrequently: true });
    this.z.fillStyle = 'rgb(200,200,200)'; this.z.fillRect(0, 0, W, H);
    this.g.fillStyle = '#000'; this.g.fillRect(0, 0, W, H);
    this.all = [this.c, this.z, this.g];
  }
  /** Run fn in a local box: 100 local units = `s` world units, origin at world (x, y), y down. */
  box(x, y, s, flip, fn) {
    const k = (s * this.ppu) / 100;
    for (const q of this.all) { q.save(); q.translate(x * this.ppu, this.H - y * this.ppu); q.scale(flip ? -k : k, k); q.lineJoin = 'round'; q.lineCap = 'round'; }
    fn();
    for (const q of this.all) q.restore();
  }
  /** depth: 0..255 height value (200 = surface). gold: 0..1 charge order, or undefined; soft < 1 dims the glow of big areas. */
  part(d, role, { sw = 0, depth = 120, gold, soft = 1, alpha = 0.92 } = {}) {
    const p = new Path2D(d), col = PIGMENT[role] || role;
    const go = (q, style) => { q.fillStyle = q.strokeStyle = style; if (sw) { q.lineWidth = sw; q.stroke(p); } else q.fill(p, 'evenodd'); };
    this.c.globalAlpha = alpha; go(this.c, col); this.c.globalAlpha = 1;
    if (depth != null) go(this.z, `rgb(${depth},${depth},${depth})`);
    if (gold === undefined) go(this.g, '#000'); // paint hides the gold under it
    else go(this.g, `rgb(${255 * soft},${gold * soft * 255},0)`);
  }
  parts(list, opt = {}) {
    list.forEach(([d, role, sw], i) => {
      if (!sw && opt.gold === undefined) { this.c.strokeStyle = 'rgba(30,16,10,.75)'; this.c.lineWidth = 3; this.c.stroke(new Path2D(d)); }
      this.part(d, opt.role || role, { sw, depth: i % 2 ? 150 : 105, ...opt });
    });
  }
  glyph(name, x, y, s, opt = {}) {
    const o = opt.goldAt ? { ...opt, gold: opt.goldAt(y + s / 2) } : opt;
    this.box(x + (opt.flip ? s : 0), y + s, s, opt.flip, () => this.parts(GLYPHS[name], o));
  }
  /** Figure, 1 wide x 2 high, h = body height. */
  figure(head, pose, x, y, h, flip) { this.box(x + (flip ? h / 2 : 0), y + h, h / 2, flip, () => this.parts(figureParts(head, pose))); }
  rect(x, y, w, h, role, opt) { this.box(0, 0, 100, false, () => this.part(`M${x} ${-y}H${x + w}V${-y - h}H${x}Z`, role, { depth: 170, ...opt })); }
  line(x1, y1, x2, y2, w, role, opt) { this.box(0, 0, 100, false, () => this.part(`M${x1} ${-y1}L${x2} ${-y2}`, role, { sw: w, depth: 120, ...opt })); }
}

/** Weather the pen's layers into RGBA bytes { map, normalMap, roughnessMap (R = glow order, G = roughness, B = gold) }, bottom row first. */
export async function bake(pen, { stone = [196, 158, 108], vary = 0.34, wear = 0.5, relief = 5, rough = 0.86, grain = 1, seed = 0, wrap = true, goldRough = 0.3, goldColor = [206, 142, 54] } = {}) {
  const { W, H } = pen, n = getNoise();
  const soft = cvs(W, H).getContext('2d', { willReadFrequently: true }); // soften carved edges so they catch light
  soft.filter = `blur(${(pen.ppu / 200) * 1.1}px)`; soft.drawImage(pen.z.canvas, 0, 0);
  const C = pen.c.getImageData(0, 0, W, H).data, Z = soft.getImageData(0, 0, W, H).data, G = pen.g.getImageData(0, 0, W, H).data;
  const hgt = new Float32Array(W * H), [out, nor, orm] = [0, 1, 2].map(() => new Uint8ClampedArray(W * H * 4));
  const ox = (seed * 97) & 511, oy = (seed * 57) & 511, k = 1024 / Math.max(W, H);
  const lim = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  await pause();
  for (let y = 0, i = 0; y < H; y++) {
    if (y % 32 === 0) await pause();
    const Y = (y * k) | 0, r1 = ((Y + oy) & 511) * N, r2 = (((Y >> 1) + ox) & 511) * N, r3 = ((Y * 3 + oy) & 511) * N;
    for (let x = 0; x < W; x++, i++) {
      const j = i * 4, o = ((H - 1 - y) * W + x) * 4, X = (x * k) | 0;
      const big = n[r2 + (((X >> 1) + oy) & 511)], mid = n[r1 + ((X + ox) & 511)], fine = n[r3 + ((X * 3 + ox) & 511)];
      const gold = G[j] / 255;
      const chip = lim((mid * 0.62 + big * 0.5 - (0.86 - wear * 0.36)) * 9) * (1 - gold * 0.8); // bites where noises agree
      hgt[i] = Z[j] / 255 - chip * 0.2 + ((mid - 0.5) * 0.12 + (fine - 0.5) * 0.075) * grain;
      const v = 1 + (big - 0.5) * vary * 1.5 + (mid - 0.5) * vary + (fine - 0.5) * vary * 0.5, rust = (big - 0.45) * 0.3;
      let r = stone[0] * v, g = stone[1] * v * (1 - rust * 0.35), b = stone[2] * v * (1 - rust);
      const a = (C[j + 3] / 255) * (1 - chip) * lim(1.5 - wear * (0.55 + fine * 0.7 + mid * 0.9)), pv = 0.78 + fine * 0.4;
      r += (C[j] * pv - r) * a; g += (C[j + 1] * pv - g) * a; b += (C[j + 2] * pv - b) * a;
      const cav = 0.62 + 0.38 * Math.min(1, Z[j] / 200); // dirt in the cuts
      r *= cav; g *= cav; b *= cav;
      if (gold > 0) { const gv = 0.72 + mid * 0.5; r += (goldColor[0] * gv - r) * gold; g += (goldColor[1] * gv - g) * gold; b += (goldColor[2] * gv - b) * gold; }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
      orm[o] = gold > 0.02 ? G[j + 1] / gold : 255; // un-premultiply so antialiased edges keep their order
      orm[o + 1] = 255 * (rough + (goldRough + mid * 0.25 - rough) * gold - (1 - gold) * fine * 0.1);
      orm[o + 2] = 255 * gold; orm[o + 3] = 255;
    }
  }
  const str = relief * (pen.ppu / 200);
  for (let y = 0; y < H; y++) {
    if (y % 64 === 0) await pause();
    const up = ((y - 1 + H) % H) * W, dn = ((y + 1) % H) * W, ro = y * W, fr = (H - 1 - y) * W;
    for (let x = 0; x < W; x++) {
      const nx = (hgt[ro + ((x - 1 + W) % W)] - hgt[ro + ((x + 1) % W)]) * str, ny = (hgt[dn + x] - hgt[up + x]) * str;
      const l = 127 / Math.sqrt(nx * nx + ny * ny + 1), j = (fr + x) * 4;
      nor[j] = 128 + nx * l; nor[j + 1] = 128 + ny * l; nor[j + 2] = 128 + l; nor[j + 3] = 255;
    }
  }
  return { W, H, wrap, map: out, normalMap: nor, roughnessMap: orm };
}
