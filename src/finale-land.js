// The land outside the tomb as plain numbers: dunes, cliff, pyramids, palms, ruins, boats. Runs in a worker, no three here.
// Metres. The door is the origin, the sun comes up over -z, the tomb front looks along N (72 degrees to the right of the sun).
import { pause, rng } from './tomb-kit.js';

const YAW = (72 * Math.PI) / 180;
export const N = [Math.sin(YAW), -Math.cos(YAW)], U = [-Math.cos(YAW), -Math.sin(YAW)]; // out of the wall, along the wall (towards the sun)
export const K = 3; // the game's gate, wall and guardians are used at three times their size
export const WATER = -14;
export const PYRAMIDS = [ // x, z, half base, height
  [43, -1060, 121, 152], [-158, -1270, 116, 144], [-352, -1430, 60, 76], [212, -1190, 24, 29],
];
export const RUIN = [-2, -166];
export const GRID = { x: 14, z: 14, r0: 1, r1: 2900 };

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- noise, height
const LAT = new Float32Array(65536); { const r = rng(77); for (let i = 0; i < 65536; i++) LAT[i] = r() * 2 - 1; }
export function noise(x, y) { // -1..1
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = (j & 255) << 8, b = ((j + 1) & 255) << 8, c = i & 255, d = (i + 1) & 255;
  const p = LAT[a + c] + (LAT[a + d] - LAT[a + c]) * u, q = LAT[b + c] + (LAT[b + d] - LAT[b + c]) * u;
  return p + (q - p) * v;
}

/** Distance to the water's edge (negative in the river), positive l = our bank. */
const RIVER = { x: 74, z: -262, ax: -0.925, az: -0.38 };
export function river(x, z) {
  const px = x - RIVER.x, pz = z - RIVER.z, s = px * RIVER.ax + pz * RIVER.az;
  const l = px * RIVER.az - pz * RIVER.ax - 34 * Math.sin(s / 150 + 0.5) - 13 * Math.sin(s / 67 + 2.1);
  const slope = (34 / 150) * Math.cos(s / 150 + 0.5) + (13 / 67) * Math.cos(s / 67 + 2.1);
  return { d: Math.abs(l) / Math.sqrt(1 + slope * slope) - 47 - 9 * Math.sin(s / 170 + 1) - 3 * noise(x * 0.03, z * 0.03), l, s };
}

/** One row of dunes: a long rise towards the wind, a sharp crest, a short steep fall. */
function ridge(t) { t -= Math.floor(t); if (t < 0.8) { const s = t / 0.8; return s * (0.3 + s * (1.15 - 0.45 * s)); } const s = (1 - t) / 0.2; return s * s * (3 - 2 * s) * 0.35 + s * 0.65; }
/** World point s metres down the river, l metres off its middle line. */
export function onRiver(s, l, out) { l += 34 * Math.sin(s / 150 + 0.5) + 13 * Math.sin(s / 67 + 2.1); out[0] = RIVER.x + s * RIVER.ax + l * RIVER.az; out[1] = RIVER.z + s * RIVER.az - l * RIVER.ax; return out; }
const WIND = [Math.sin(1.85), -Math.cos(1.85)];
function dunes(x, z) {
  const a = x * WIND[0] + z * WIND[1], b = -x * WIND[1] + z * WIND[0];
  const w = noise(b / 95 + 3, a / 160) * 0.62 + noise(b / 34, a / 50 + 9) * 0.16;
  const amp = 0.42 + 0.58 * smooth(-0.5, 0.45, noise(b / 78 + 11, a / 90 + 4));
  const small = ridge(a / 21 + noise(b / 30, a / 40 + 21) * 0.9 + 0.3) * (0.5 + 0.5 * noise(b / 26 + 31, a / 24));
  return ridge(a / 58 + w) * amp + small * 0.11;
}

const back = (al) => (al > 62 ? -0.0021 * (al - 62) ** 2 : al < -34 ? -0.012 * (al + 34) ** 2 : 0); // the line of the cliff bends away
export function height(x, z, wet) {
  const { d, l } = wet ?? river(x, z), q = x * N[0] + z * N[1], al = x * U[0] + z * U[1], Q = q - back(al);
  if (d < 0) return WATER - 2.6 * smooth(0, 9, -d);
  let h, dune;
  if (l > 0) {
    h = mix(-12.3, 0, smooth(168, 24, Q + 12 * noise(x / 60, z / 60)) * smooth(34, 128, d));
    // a trough leads from the door to the river; the dunes stand left and right of it
    dune = smooth(20, 74, Q) * smooth(26, 86, d) * (0.35 + 0.65 * smooth(8, 46, Math.abs(al + 6 + Q * 0.1))) * 8.6;
  } else {
    h = mix(-12.3, 2, smooth(60, 480, d));
    dune = smooth(46, 190, d) * 10.5;
    for (const [px, pz, b] of PYRAMIDS) dune *= 1 - 0.9 * smooth(b * 2.1, b * 1.05, Math.max(Math.abs(x - px), Math.abs(z - pz)));
  }
  const far = Math.sqrt(x * x + z * z), near = smooth(9, 30, far);
  h = mix(WATER, h, smooth(-1, 9, d)) + noise(x / 11, z / 13) * (0.08 + 0.3 * near) * smooth(6, 40, d);
  if (dune > 0.01) h += dune * dunes(x, z);
  if (far > 1500) h += smooth(1500, 2500, far) * (26 + 34 * noise(x / 260, z / 260) + 12 * noise(x / 90, z / 90));
  return h;
}

/** Three-metre grid of everything that throws long shadows: angle (tangent) at which the sun clears the land, and how crest-like a spot is. */
async function horizon() {
  const C = 3, X0 = -900, Z0 = -1560, W = 601, H = 587, h = new Float32Array(W * H), sun = new Float32Array(W * H), crest = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    if (j % 6 === 0) await pause();
    for (let i = 0; i < W; i++) {
      const x = X0 + i * C, z = Z0 + j * C; let v = height(x, z);
      const al = x * U[0] + z * U[1], q = x * N[0] + z * N[1] - back(al);
      if (q < -4 && al < 520) v = Math.max(v, 34 * smooth(520, 200, al));
      for (const [px, pz, b, H0] of PYRAMIDS) { const m = Math.max(Math.abs(x - px), Math.abs(z - pz)); if (m < b) v = Math.max(v, 2 + H0 * 0.62 * (1 - m / b)); } // lower than they are: their shadows must not reach us
      h[j * W + i] = v;
    }
  }
  const stack = new Int32Array(H);
  for (let i = 0; i < W; i++) { // upper hull along each line towards the sun
    if (i % 60 === 0) await pause();
    let n = 0;
    for (let j = 0; j < H; j++) {
      const y = h[j * W + i], tan = (k) => (h[k * W + i] - y) / ((j - k) * C);
      while (n > 1 && tan(stack[n - 1]) <= tan(stack[n - 2])) n--;
      sun[j * W + i] = n ? tan(stack[n - 1]) : -1; stack[n++] = j;
    }
  }
  for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) { const k = j * W + i; crest[k] = h[k] - (h[k - 2] + h[k + 2] + h[k - 2 * W] + h[k + 2 * W]) * 0.25; }
  return (x, z, out) => {
    const a = clamp((x - X0) / C, 0, W - 1.001), b = clamp((z - Z0) / C, 0, H - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * W + i;
    const get = (f) => (f[k] * (1 - u) + f[k + 1] * u) * (1 - v) + (f[k + W] * (1 - u) + f[k + W + 1] * u) * v;
    out[0] = get(sun); out[1] = get(crest);
  };
}

const F = new Float32Array(1), I = new Int32Array(F.buffer);
function half(v) { F[0] = v; const x = I[0], e = ((x >> 23) & 255) - 112, s = (x >> 16) & 0x8000; return e <= 0 ? s : e > 30 ? s | 0x7bff : s | (e << 10) | ((x >> 13) & 1023); }

/** Rings around GRID: fine texture (normal x, z, sun angle, crest) over a coarser mesh, cut in sectors that can be culled. */
export async function land(low) {
  const NA = low ? 960 : 1536, NR = low ? 449 : 705, S = 4, P = new Float32Array((NA + 1) * NR * 3), D = new Float32Array((NA + 1) * NR), look = await horizon(), ln = Math.log(GRID.r1 / GRID.r0);
  for (let j = 0; j < NR; j++) {
    if (j % 4 === 0) await pause();
    const r = j ? GRID.r0 * Math.exp((ln * j) / (NR - 1)) : 0.02; // the first ring closes the middle
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * 2 * Math.PI, x = GRID.x + Math.sin(a) * r, z = GRID.z - Math.cos(a) * r, w = river(x, z), k = j * (NA + 1) + i;
      P[k * 3] = x; P[k * 3 + 1] = height(x, z, w); P[k * 3 + 2] = z; D[k] = w.l > 0 ? w.d : -w.d - 1000; // the far bank is marked by its sign
      if (w.d < 0) D[k] = w.d;
    }
  }
  const tex = new Uint16Array(NA * NR * 4), h = [0, 0];
  for (let j = 0; j < NR; j++) {
    if (j % 8 === 0) await pause();
    const jm = Math.max(0, j - 1) * (NA + 1), jp = Math.min(NR - 1, j + 1) * (NA + 1);
    for (let i = 0; i < NA; i++) {
      const k = j * (NA + 1), l = (k + ((i + NA - 1) % NA)) * 3, r = (k + i + 1) * 3, d = (jm + i) * 3, t = (jp + i) * 3;
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[t] - P[d], by = P[t + 1] - P[d + 1], bz = P[t + 2] - P[d + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, m = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz) * Math.sign(ny || 1), o = (j * NA + i) * 4;
      look(P[(k + i) * 3], P[(k + i) * 3 + 2], h);
      tex[o] = half(nx * m); tex[o + 1] = half(nz * m); tex[o + 2] = half(h[0]); tex[o + 3] = half(h[1]);
    }
  }
  const mw = NA / S + 1, mh = (NR - 1) / S + 1, pos = new Float32Array(mw * mh * 3), uv = new Float32Array(mw * mh * 2), wet = new Float32Array(mw * mh), sectors = [], SECT = 8, per = (mw - 1) / SECT;
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
    const k = (j * S * (NA + 1) + i * S), o = j * mw + i;
    pos.set(P.subarray(k * 3, k * 3 + 3), o * 3); uv[o * 2] = (i * S + 0.5) / NA; uv[o * 2 + 1] = (j * S + 0.5) / NR; wet[o] = D[k];
  }
  await pause();
  const hid = (k) => { const x = pos[k * 3], z = pos[k * 3 + 2], al = x * U[0] + z * U[1]; return x * N[0] + z * N[1] - back(al) < -9 && al < 460 && al > -200; }; // inside the rock
  for (let s = 0; s < SECT; s++) {
    const idx = [];
    for (let j = 0; j < mh - 1; j++) for (let i = s * per; i < (s + 1) * per; i++) { const a = j * mw + i, b = a + 1, c = a + mw, d = c + 1; if (!(hid(a) && hid(d))) idx.push(a, b, d, a, d, c); }
    sectors.push(new Uint32Array(idx));
  }
  return { pos, uv, wet, sectors, tex, w: NA, h: NR };
}

// ---------------------------------------------------------------- small kit for hand-made geometry
function kit() {
  const pos = [], col = [], extra = [];
  const tri = (a, b, c, k, e = 0) => { pos.push(...a, ...b, ...c); for (const v of [a, b, c]) { const q = typeof k === 'function' ? k(v) : k; col.push(...q); extra.push(typeof e === 'function' ? e(v) : e); } };
  const quad = (a, b, c, d, k, e) => { tri(a, b, c, k, e); tri(a, c, d, k, e); };
  /** Rings of points -> skin. */
  const skin = (rings, k, e) => { for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < rings[j].length; i++) { const n = (i + 1) % rings[j].length; quad(rings[j][i], rings[j][n], rings[j + 1][n], rings[j + 1][i], k, e); } };
  const box = (x, y, z, sx, sy, sz, ry, k) => {
    const c = Math.cos(ry), s = Math.sin(ry), p = (a, b, d) => [x + (a * sx * c + d * sz * s) / 2, y + (b * sy) / 2, z + (-a * sx * s + d * sz * c) / 2];
    const v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map((q) => p(...q));
    for (const [a, b, d, e] of [[1, 0, 3, 2], [4, 5, 6, 7], [0, 4, 7, 3], [5, 1, 2, 6], [3, 7, 6, 2], [0, 1, 5, 4]]) quad(v[a], v[b], v[d], v[e], k);
  };
  const done = (crease = 0.6) => { // smooth normals where faces meet softly
    const n = pos.length / 3, f = new Float32Array(n * 3), at = new Map(), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 3) {
      const o = i * 3, ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2], vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, m = 1 / (Math.hypot(x, y, z) || 1);
      for (let k = 0; k < 3; k++) { f.set([x * m, y * m, z * m], (i + k) * 3); const key = `${pos[(i + k) * 3].toFixed(3)},${pos[(i + k) * 3 + 1].toFixed(3)},${pos[(i + k) * 3 + 2].toFixed(3)}`; (at.get(key) ?? at.set(key, []).get(key)).push(i + k); }
    }
    for (const list of at.values()) for (const i of list) {
      let x = 0, y = 0, z = 0;
      for (const j of list) if (f[i * 3] * f[j * 3] + f[i * 3 + 1] * f[j * 3 + 1] + f[i * 3 + 2] * f[j * 3 + 2] > crease) { x += f[j * 3]; y += f[j * 3 + 1]; z += f[j * 3 + 2]; }
      const m = 1 / (Math.hypot(x, y, z) || 1); nor.set([x * m, y * m, z * m], i * 3);
    }
    return { position: [new Float32Array(pos), 3], normal: [nor, 3], color: [new Float32Array(col), 3], aE: [new Float32Array(extra), 1] };
  };
  return { tri, quad, skin, box, done, get count() { return pos.length / 9; } };
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const STONE = [0.56, 0.37, 0.21], WOOD = [0.16, 0.08, 0.04], SAIL = [0.78, 0.62, 0.42], LEAF = [0.055, 0.085, 0.03];

// ---------------------------------------------------------------- the cliff with the cut for the tomb front
export async function cliff() {
  const xs = []; for (let a = -92; a < 640;) { xs.push(a); a += a < -24 ? 1.3 : a < 24 ? 0.42 : a < 110 ? 1.1 : a < 240 ? 2.6 : 9; }
  const R = 52, W = xs.length, pos = new Float32Array(W * R * 3), out = new Float32Array(W * R), ao = new Float32Array(W * R), uv = new Float32Array(W * R * 2);
  const CUT = 14.6, TOP = 20.6;
  for (let i = 0; i < W; i++) {
    if (i % 8 === 0) await pause();
    const al = xs[i], near = Math.exp(-((al / (al < 0 ? 34 : 17)) ** 2)), H = mix(33 - 11 * smooth(14, 44, al) + 10 * smooth(120, 260, al) + 7 * noise(al / 46, 3) + 4 * noise(al / 15, 8) + 1.4 * noise(al / 4, 5), 37 + 2 * noise(al / 9, 1), near) * smooth(660, 330, al) + 4;
    const talus = 7 + 5 * noise(al / 21, 40) + 2.5 * noise(al / 7, 44) - 14 * smooth(46, 24, Math.abs(al));
    for (let j = 0; j < R; j++) {
      const t = j / (R - 4), y = j > R - 4 ? H + (j - R + 4) * 0.6 : -3 + (H + 3) * t, k = Math.min(1, t);
      const s = y / 9 + 0.35 * noise(al / 30, 12), step = Math.floor(s) + smooth(0.0, 0.22, s - Math.floor(s)); // beds of harder rock
      let q = back(al) - 1.5 * step - y * 0.07;
      const big = noise(al / 17 + 7, y / 90), fold = 1 - Math.abs(noise(al / 7.5 + big, y / 40 + 3));
      const rib = noise(al / 3.3 + 0.6 * noise(al / 9, y / 12), y / 26); q += 5.2 * big + 2.8 * fold * fold + 1.5 * (0.5 - Math.abs(rib)) * 2 + (al < 140 ? 0.75 * (0.5 - Math.abs(noise(al / 1.7, y / 3.1))) : 0);
      q -= 1.3 * Math.exp(-(((s - Math.floor(s)) - 0.12) ** 2) / 0.018); // overhang shadows under each bed
      q = Math.max(q, back(al) + (talus - y) * 1.35 + 1.2 * noise(al / 5, y / 4));
      const rim = Math.abs(al), by = smooth(50, 21, rim); // beside the front the rock steps back: the low sun has to rake along the wall
      q = mix(q, 0.2 + 1.1 * fold + 0.5 * noise(al / 2, y / 3) + 1.5 * smooth(20, 26, y) * (0.3 + fold) - 0.05 * Math.max(0, y - 27), by);
      if (rim < CUT && y < TOP) q = -2.6;
      if (j > R - 4) q -= (j - R + 4) * 14;
      const o = j * W + i; out[o] = q; uv[o * 2] = al; uv[o * 2 + 1] = y;
      pos.set([U[0] * al + N[0] * q, y, U[1] * al + N[1] * q], o * 3);
    }
  }
  await pause();
  for (let j = 0; j < R; j++) for (let i = 0; i < W; i++) { let m = 0, n = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const x = i + a * 2, y = j + b; if (x >= 0 && x < W && y >= 0 && y < R) { m += out[y * W + x]; n++; } } ao[j * W + i] = clamp(0.72 + (out[j * W + i] - m / n) * 0.16, 0.18, 1); }
  const idx = []; for (let j = 0; j < R - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (Math.abs(xs[i]) < CUT - 1 && j / (R - 4) * 40 < 14) continue; idx.push(a, b, d, a, d, c); }
  const nor = new Float32Array(W * R * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const p of [a, b, c]) { nor[p] += x; nor[p + 1] += y; nor[p + 2] += z; }
  }
  for (let i = 0; i < nor.length; i += 3) { const m = 1 / (Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1); nor[i] *= m; nor[i + 1] *= m; nor[i + 2] *= m; }
  const near = idx.filter((v, i) => Math.abs(xs[idx[i - (i % 3)] % W]) < 34); // the part that can throw a shadow on the front
  return { index: new Uint32Array(idx), near: new Uint32Array(near), attrs: { position: [pos, 3], normal: [nor, 3], uv: [uv, 2], aE: [ao, 1] } };
}

/** What frames the painted wall: battered posts, roll, cavetto cornice, steps, side walls of the cut. In wall units (see K). */
export function frame() {
  const k = kit(), S = STONE, z0 = -5;
  for (const s of [-1, 1]) {
    const y1 = 5.62, a = 4.32, b = 5.02, c = 4.92; // leaning outer face
    const f = (x, y, z) => [s * x, y, z], q = (...v) => (s > 0 ? k.quad(...v) : k.quad(v[1], v[0], v[3], v[2], v[4]));
    const dirt = (v) => shade(S, 0.5 + 0.5 * smooth(-0.1, 0.9, v[1]));
    q(f(a, -0.6, z0 + 0.34), f(b + 0.12, -0.6, z0 + 0.42), f(c, y1, z0 + 0.3), f(a, y1, z0 + 0.3), dirt);
    q(f(a, -0.6, z0 - 0.3), f(a, -0.6, z0 + 0.34), f(a, y1, z0 + 0.3), f(a, y1, z0 - 0.3), dirt);
    q(f(b + 0.12, -0.6, z0 + 0.42), f(b + 0.12, -0.6, z0 - 1.5), f(c, y1, z0 - 1.5), f(c, y1, z0 + 0.3), dirt);
  }
  const ring = (y, z, r, x) => Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [x, y + Math.sin(a) * r, z + Math.cos(a) * r]; });
  k.skin([ring(5.64, z0 + 0.34, 0.075, -4.98), ring(5.64, z0 + 0.34, 0.075, 4.98)], [0.62, 0.36, 0.12], 1);
  const prof = [[0.28, 5.7], [0.29, 5.86], [0.34, 6.02], [0.45, 6.16], [0.62, 6.25], [0.62, 6.42], [-1.4, 6.42]], W = 5.0, n = 40; // cavetto, painted with palm leaves
  const PAL = [[0.03, 0.11, 0.34], [0.62, 0.3, 0.05], [0.05, 0.26, 0.2], [0.42, 0.08, 0.035]];
  for (let i = 0; i < n; i++) for (let j = 0; j < prof.length - 1; j++) {
    const x0 = -W + (2 * W * i) / n, x1 = -W + (2 * W * (i + 1)) / n, e = 0.012, [az, ay] = prof[j], [bz, by] = prof[j + 1], fl = j < 4 ? 1 : 0;
    k.quad([x0 + (fl ? e : 0), ay, z0 + az], [x1 - (fl ? e : 0), ay, z0 + az], [x1 - (fl ? e : 0), by, z0 + bz], [x0 + (fl ? e : 0), by, z0 + bz], j < 4 ? shade(PAL[i % 4], 0.62) : S, 0);
    if (fl) k.quad([x1 - e, ay, z0 + az - 0.006], [x1 + e, ay, z0 + az - 0.006], [x1 + e, by, z0 + bz - 0.006], [x1 - e, by, z0 + bz - 0.006], [0.62, 0.36, 0.12], 1);
  }
  for (const s of [-1, 1]) { const p = prof.map(([z, y]) => [s * W, y, z0 + z]); for (let i = 1; i < p.length - 1; i++) (s > 0 ? k.tri(p[0], p[i], p[i + 1], S) : k.tri(p[0], p[i + 1], p[i], S)); }
  for (let i = 0; i < 3; i++) k.box(0, -0.06 - i * 0.12, z0 + 0.75 + i * 0.32, 3.5 + i * 0.5, 0.13, 1.5 + i * 0.64, 0, shade(S, 0.95 - i * 0.12)); // steps
  for (const s of [-1, 1]) k.box(s * 2.5, -0.2, z0 + 0.72, 1.5, 0.44, 1.75, 0, shade(S, 0.8)); // plinths of the guardians
  return { attrs: k.done() };
}

// ---------------------------------------------------------------- far away: pyramids
export function pyramids() {
  const k = kit();
  PYRAMIDS.forEach(([cx, cz, b, H], p) => {
    const n = p === 0 ? 34 : 20, base = -6, r = rng(p + 3), wear = (y, a) => (y > (p === 0 ? 0.8 : 0.9) ? 0 : 1) * (0.7 + 2.0 * Math.abs(noise(y * 26 + p * 9, a * 5)) + 1.2 * Math.max(0, noise(y * 90, a * 21)));
    for (let f = 0; f < 4; f++) {
      const c = [1, 0, -1, 0][f], s = [0, 1, 0, -1][f];
      const at = (a, y) => { const w = b * (1 - y), i = wear(y, a + f * 3) * (Math.abs(a) > 0.999 ? 0.8 : 1), u = a * (w - i), v = w - i; return [cx + c * u + s * v, base + (H - base + 0) * y, cz - s * u + c * v]; };
      for (let j = 0; j < n; j++) for (let i = 0; i < 10; i++) {
        const y0 = j / n, y1 = (j + 1) / n, a0 = -1 + i / 5, a1 = -1 + (i + 1) / 5, tone = 0.82 + 0.26 * r(), gold = p < 2 && y0 > (p ? 0.94 : 0.91), cas = p < 2 && y0 > 0.8;
        const col = gold ? [0.95, 0.6, 0.18] : shade(cas ? [0.7, 0.5, 0.32] : [0.56, 0.36, 0.21], tone);
        k.quad(at(a0, y0), at(a1, y0), at(a1, y1), at(a0, y1), col, gold ? 1 : 0);
      }
    }
  });
  return { attrs: k.done(0.9) };
}

// ---------------------------------------------------------------- the valley: palms, ruins, boats
export function palm() {
  const k = kit(), r = rng(8), H = 9.5, trunk = [], bend = (y) => 1.1 * (y / H) ** 2;
  for (let j = 0; j <= 7; j++) { const y = (H * j) / 7, w = 0.3 - 0.1 * (y / H) + (j ? 0 : 0.14); trunk.push(Array.from({ length: 6 }, (_, i) => { const a = (-i / 6) * 6.2832; return [bend(y) + Math.cos(a) * w, y, Math.sin(a) * w]; })); }
  k.skin(trunk, (v) => shade([0.15, 0.09, 0.05], 0.6 + 0.6 * (v[1] / H)), 0);
  for (let f = 0; f < 19; f++) {
    const a = f * 2.39996 + r() * 0.3, lift = 1.3 - (f / 19) * 1.65 + r() * 0.16, L = 4.1 + r() * 0.9, c = Math.cos(a), s = Math.sin(a), rib = [[bend(H), H, 0]], M = 13;
    for (let i = 1; i <= M; i++) { const t = i / M, g = lift - t * t * 1.25 - t * 0.25, d = L / M, p = rib[i - 1]; rib.push([p[0] + c * Math.cos(g) * d, p[1] + Math.sin(g) * d, p[2] + s * Math.cos(g) * d]); }
    for (let i = 0; i < M; i++) {
      const p = rib[i], q = rib[i + 1], w = 1.05 * Math.sin(Math.PI * Math.min(1, (i + 1.3) / (M + 1.6))) ** 0.7, e = 0.2 + 0.8 * (i / M), col = shade(LEAF, 0.75 + r() * 0.6);
      for (const o of [-1, 1]) k.tri(p, q, [q[0] + (q[0] - p[0]) * 1.5 - s * o * w * 0.8, (p[1] + q[1]) / 2 + (q[1] - p[1]) * 1.2 - w * (0.30 + 0.2 * r()), q[2] + (q[2] - p[2]) * 1.5 + c * o * w * 0.8], col, e);
    }
  }
  return { attrs: k.done(-1) };
}
/** Where the palms stand: x, z, size, turn. Groves on our bank, a line on the other one, a few by the tomb. */
export function grove() {
  const r = rng(41), list = [[17, 46, 1.05, 0.5], [9.5, 51, 0.85, 2.4], [26, -31, 1.0, 4.2]];
  for (let tries = 0; list.length < 128 && tries < 9000; tries++) {
    const x = -420 + r() * 860, z = -560 + r() * 560, { d, l } = river(x, z);
    if (d < 5 || d > (l > 0 ? 44 : 34) || Math.hypot(x - RUIN[0], z - RUIN[1]) < 27) continue;
    if (noise(x / 34 + 5, z / 34) + 0.45 * noise(x / 11, z / 11) < (l > 0 ? 0.16 : 0.05) + r() * 0.3) continue;
    list.push([x, z, 0.75 + r() * 0.55, r() * 6.28]);
  }
  list.sort((a, b) => Math.hypot(a[0] - 47, a[1] - 45) - Math.hypot(b[0] - 47, b[1] - 45));
  return new Float32Array(list.flatMap(([x, z, s, a]) => [x, height(x, z) - 0.15, z, s, a]));
}

export function ruins() {
  const k = kit(), r = rng(19), tone = (v) => shade(STONE, 0.72 + 0.3 * noise(v[0] * 0.7, v[1] * 0.9 + v[2]) + 0.1 * noise(v[0] * 3, v[1] * 3));
  const column = (x, z, h, whole) => {
    const rings = [], put = (y, w) => rings.push(Array.from({ length: 10 }, (_, i) => { const a = (-i / 10) * 6.2832; return [x + Math.cos(a) * w, y, z + Math.sin(a) * w]; }));
    put(-1, 1.05); put(0.35, 1.05); put(0.4, 0.78); put(1.6, 0.9); put(h * 0.8, 0.72);
    if (whole) { put(h * 0.82, 0.78); put(h * 0.86, 0.72); put(h * 0.93, 0.92); put(h, 1.35); put(h + 0.01, 0.05); } else { put(h * 0.8 + 0.3, 0.6); put(h * 0.8 + 0.2, 0.02); }
    k.skin(rings, tone);
  };
  const A = 0.42, c = Math.cos(A), s = Math.sin(A), P = (x, z) => [c * x + s * z, -s * x + c * z];
  for (let i = 0; i < 7; i++) for (const o of [-1, 1]) { const [x, z] = P(-13 + i * 4.4, o * 3.9), whole = o < 0 ? i !== 2 && i !== 6 : i > 0 && i < 4; column(x, z, whole ? 9 : 2.5 + r() * 5, whole); }
  for (const [i, o] of [[0, -1], [3, -1], [4, -1], [1, 1], [2, 1]]) { const [x, z] = P(-13 + (i + 0.5) * 4.4, o * 3.9); k.box(x, 9.75, z, 5.6, 1.4, 1.9, A, tone); }
  { const [x, z] = P(-13 + 1.5 * 4.4, 0); k.box(x, 11, z, 6.4, 1.0, 10.4, A, tone); }
  // two towers of a gate, laid in courses: one nearly whole, one fallen
  for (const o of [-1, 1]) for (let j = 0; j < (o < 0 ? 12 : 7); j++) {
    const t = j / 12, half = 4.7 * (1 - 0.17 * t), cut = o < 0 ? Math.max(0, j - 9) * 1.7 : Math.max(0, j - 2) * 1.25 * (0.7 + r() * 0.5), a = -half + (o < 0 ? 0 : cut), b = half - (o < 0 ? cut : 0), [x, z] = P(20.5, o * 7.6 + (a + b) / 2);
    k.box(x + r() * 0.12, 0.6 + j * 1.25, z, 4 * (1 - 0.2 * t), 1.27, b - a, A, tone);
  }
  for (let i = 0; i < 16; i++) { const [x, z] = P(-20 + r() * 46, (r() - 0.5) * 26); k.box(x, r() * 0.4, z, 1 + r() * 1.8, 0.8 + r(), 1 + r(), r() * 3, tone); }
  return { attrs: k.done(0.5) };
}

/** Hull with a rising bow, short mast, long yard, one big triangular sail. aE = 1 on the sail. */
export function boat() {
  const k = kit(), hull = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, x = -6.2 + 12.8 * t, w = 1.55 * Math.pow(Math.sin(Math.PI * clamp(0.1 + t * 0.89)), 0.7), top = 0.75 + 1.5 * (t - 0.42) ** 2 * (t > 0.42 ? 3.6 : 1.4); hull.push([[x, top, -w], [x, 0.1, -w * 0.72], [x, -0.5, 0], [x, 0.1, w * 0.72], [x, top, w], [x, top - 0.3, 0]]); }
  k.skin(hull, (v) => shade(WOOD, v[1] > 0.55 ? 2.6 : 1)); for (const e of [0, 10]) for (let i = 1; i < 5; i++) k.tri(hull[e][0], hull[e][e ? i : i + 1], hull[e][e ? i + 1 : i], WOOD);
  const bar = (a, b, w) => { const d = [b[0] - a[0], b[1] - a[1]], m = Math.hypot(...d), nx = (-d[1] / m) * w, ny = (d[0] / m) * w, ringAt = (p) => [[p[0] + nx, p[1] + ny, p[2]], [p[0], p[1], p[2] + w], [p[0] - nx, p[1] - ny, p[2]], [p[0], p[1], p[2] - w]]; k.skin([ringAt(a), ringAt(b)], WOOD); };
  bar([1.2, 0, 0], [1.5, 7.4, 0], 0.11); bar([4.9, 1.9, 0.12], [-3.0, 14.6, 0.12], 0.1);
  const A = [4.7, 2.2, 0.15], B = [-2.9, 14.3, 0.15], C = [-5.0, 1.9, 0.9], n = 7, at = (u, v) => { const p = [0, 1, 2].map((i) => A[i] * (1 - u) + B[i] * u), q = p.map((w, i) => w + (C[i] - w) * v); q[2] += 1.7 * Math.sin(Math.PI * v) * Math.sin(Math.PI * clamp(u * 0.9 + 0.05)); return q; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) k.quad(at(i / n, j / n), at((i + 1) / n, j / n), at((i + 1) / n, (j + 1) / n), at(i / n, (j + 1) / n), shade(SAIL, i % 2 ? 1 : 0.93), 1);
  return { attrs: k.done(0.3) };
}
/** Boulders at the foot of the cliff and stones in the sand. */
export function rocks() {
  const k = kit(), r = rng(23);
  for (let i = 0; i < 46; i++) {
    const side = r() < 0.5 ? -1 : 1, al = side * (17 + r() * r() * 60), q = back(al) + 6 + r() * r() * 26, s = 0.35 + r() * r() * 2.2, x = U[0] * al + N[0] * q, z = U[1] * al + N[1] * q, y = height(x, z), sd = r() * 90;
    const at = (a, b) => { const c = Math.cos(b), d = [Math.cos(a) * c, Math.sin(b), Math.sin(a) * c], m = s * (0.85 + 0.45 * noise(d[0] * 1.7 + sd, d[1] * 1.7 + d[2] * 1.3)); return [x + d[0] * m * 1.25, y + d[1] * m * 0.8 + s * 0.2, z + d[2] * m]; };
    for (let u = 0; u < 8; u++) for (let v = 0; v < 4; v++) { const a0 = -u / 8 * 6.2832, a1 = -(u + 1) / 8 * 6.2832, b0 = -0.9 + v * 0.62, b1 = v === 3 ? 1.5708 : b0 + 0.62; k.quad(at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1), (p) => shade(STONE, 0.62 + 0.4 * smooth(y - 0.2, y + s, p[1])), y - 1000); } // the ground under it, for its shadow
  }
  return { attrs: k.done(0.55) };
}
/** Where the wind lifts sand: crests near the last stand of the camera. x, y, z, sharpness. */
export function drift() {
  const r = rng(77), all = [], out = [];
  for (let i = 0; i < 3200; i++) { const x = 48 + (r() * 2 - 1) * 170, z = 34 - Math.pow(r(), 1.3) * 230, h = height(x, z), c = h - (height(x + 6.7, z + 1.9) + height(x - 6.7, z - 1.9)) / 2; if (c > 0.22 && h > -11) all.push([x, h, z, c]); }
  all.sort((a, b) => b[3] - a[3]);
  for (const p of all) if (out.length < 150 && !out.some((q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 2.2)) out.push(p);
  return new Float32Array(out.flat());
}
export const JOBS = { land, cliff, frame, pyramids, palm, grove, ruins, boat, rocks, drift };
