// Static tomb geometry: SDF-sculpted guardians, papyrus columns, gate, floor, loose props.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise2 } from './tomb-bake.js';
import { BRAZIERS, FLOOR_Y, pause, rng } from './tomb-kit.js';

export const HALF_W = 4.5, BACK_Z = -5, FRONT_Z = 11.5;
export const COLUMN_Z = [-4.42, -1.52, 1.38, 4.28];
export const DOOR = { hw: 0.95, h: 2.0 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Vertex colour from position (and normal): fn(x,y,z,nx,ny,nz) -> brightness or [r,g,b]. */
export function tint(geo, fn) {
  const p = geo.attributes.position, n = geo.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
    if (typeof v === 'number') c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; else c.set(v, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
export function setUV(geo, fn) {
  const p = geo.attributes.position, n = geo.attributes.normal, u = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); u[i * 2] = v[0]; u[i * 2 + 1] = v[1]; }
  geo.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  return geo;
}
/** Grid patch: fn(s, t) -> [x,y,z], s,t in 0..1. */
export function patch(nu, nv, fn, skip) {
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...fn(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip && skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export function merge(list) {
  const flat = list.map((g) => { const f = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(f.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) f.deleteAttribute(k); return f; });
  const m = mergeGeometries(flat); for (const g of [...list, ...flat]) g.dispose(); return m;
}

// ------------------------------------------------------------------ guardian (Anubis enthroned), sculpted as an SDF
const len = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c); // Math.hypot is far slower
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Round cone between a and b with radii r1, r2 (capsule-style approximation, enough for sculpting). */
const cap = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => {
  const ux = bx - ax, uy = by - ay, uz = bz - az, t = clamp(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz));
  return len(x - ax - ux * t, y - ay - uy * t, z - az - uz * t) - (r1 + (r2 - r1) * t);
};
const box = (x, y, z, hx, hy, hz, r) => {
  const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r;
  return len(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
};
const ell = (x, y, z, rx, ry, rz) => { const k = len(x / rx, y / ry, z / rz); return (k - 1) * Math.min(rx, ry, rz) * (k < 1 ? 1 : 1.15); };

function guardianBody(X, y, z) {
  const x = Math.abs(X);
  let d = cap(x, y, z, 0.17, 0.86, -0.22, 0.175, 0.84, 0.36, 0.155, 0.125); // thigh
  d = smin(d, cap(x, y, z, 0.175, 0.82, 0.38, 0.175, 0.3, 0.36, 0.118, 0.07), 0.08); // shin
  d = smin(d, ell(x - 0.175, y - 0.58, z - 0.31, 0.085, 0.2, 0.09), 0.08); // calf
  d = smin(d, box(x - 0.175, y - 0.235, z - 0.47, 0.075, 0.05, 0.19, 0.045), 0.07); // foot
  d = smin(d, box(x, y - 0.86, z - 0.06, 0.3, 0.12, 0.32, 0.09), 0.05); // kilt
  const tz = (z + 0.2) * 1.32; // torso, flattened
  let t = cap(x * 0.88, y, tz, 0, 0.98, 0, 0, 1.42, 0, 0.19, 0.255);
  t = smin(t, ell(x - 0.13, y - 1.42, z + 0.05, 0.14, 0.1, 0.07), 0.1); // chest
  d = smin(d, t, 0.08);
  d = smin(d, ell(x - 0.35, y - 1.51, z + 0.2, 0.13, 0.12, 0.12), 0.1); // shoulder
  let arm = cap(x, y, z, 0.41, 1.47, -0.2, 0.43, 1.1, -0.13, 0.088, 0.07);
  arm = smin(arm, cap(x, y, z, 0.43, 1.1, -0.13, 0.23, 1.02, 0.24, 0.072, 0.052), 0.05);
  arm = smin(arm, box(x - 0.2, y - 1.0, z - 0.34, 0.062, 0.03, 0.115, 0.03), 0.05); // hand on the thigh
  d = smin(d, arm, 0.035);
  d = smin(d, cap(x, y, z, 0, 1.6, -0.2, 0, 1.8, -0.16, 0.105, 0.095), 0.06); // neck
  return d;
}
// The head is turned towards the hall; the twist fades out down the neck so the lappets still lie on the chest.
const TURN = 0.72; let hx = 0, hz = 0;
function turn(x, y, z) { const a = TURN * smooth(1.42, 1.78, y), c = Math.cos(a), s = Math.sin(a), Z = z + 0.18; hx = c * x + s * Z; hz = c * Z - s * x - 0.18; }
function guardianHead(X, y, Z) {
  turn(X, y, Z); const x = Math.abs(hx) / 1.1, z = (hz + 0.14) / 1.1 - 0.14; y = 1.86 + (y - 1.86) / 1.1;
  let d = ell(x, y - 1.92, z + 0.14, 0.13, 0.135, 0.17);
  d = smin(d, cap(x, y, z, 0, 1.915, -0.02, 0, 1.845, 0.3, 0.088, 0.04), 0.07); // muzzle
  d = smin(d, ell(x - 0.06, y - 1.975, z - 0.0, 0.045, 0.03, 0.06), 0.04); // brow
  const ez = (z + 0.17) * 2.3, ear = Math.max(cap(x, y, ez, 0.085, 2.06, 0, 0.12, 2.3, 0, 0.1, 0.05), cap(x, y, ez, 0.09, 1.9, 0, 0.135, 2.5, 0, 0.17, 0.0));
  d = smin(d, Math.max(ear, -(cap(x, y, ez, 0.092, 2.08, 0.115, 0.118, 2.28, 0.075, 0.075, 0.03))), 0.04);
  return d;
}
const guardianWig = (X, y, Z) => {
  turn(X, y, Z); const x = Math.abs(hx), z = hz;
  const d = smin(ell(x, y - 1.88, z + 0.24, 0.2, 0.21, 0.15), cap(x, y, (z + 0.02) * 1.3 - 0.02, 0.165, 1.84, -0.12, 0.155, 1.4, 0.07, 0.075, 0.062), 0.07);
  return d + Math.sin(y * 105) * 0.0035;
};
const guardianSeat = (x, y, z) => Math.min(
  box(x, y - 0.1, z - 0.04, 0.53, 0.1, 0.68, 0.02),
  box(x, y - 0.46, z + 0.24, 0.45, 0.3, 0.42, 0.02),
  box(x, y - 0.86, z + 0.58, 0.45, 0.4, 0.075, 0.03));

let grow = 0; // > 0: the figure alone, that much fatter, so that a coarse grid still catches the ears (jobs never overlap, a global is safe)
function guardianMap(x, y, z) {
  if (grow) return Math.min(guardianBody(x, y, z), guardianHead(x, y, z), guardianWig(x, y, z)) - grow;
  if (y < 0.95) return Math.min(guardianBody(x, y, z), guardianSeat(x, y, z)); // too far from the other half to matter
  if (y > 2.05) return smin(guardianHead(x, y, z), guardianWig(x, y, z), 0.015);
  return Math.min(smin(smin(guardianBody(x, y, z), guardianHead(x, y, z), 0.05), guardianWig(x, y, z), 0.015), guardianSeat(x, y, z));
}

const GRANITE = [0.022, 0.021, 0.027], GOLD = [0.9, 0.56, 0.17], LAPIS = [0.03, 0.09, 0.3], BASALT = [0.15, 0.115, 0.09];
/** [r,g,b,gold,wig,collar] for a surface point. Fine patterns (eyes, ears, stripes) are painted in the shader (tomb.js), the mesh is too coarse for them. */
function guardianPaint(x, y, z) {
  const ax = Math.abs(x), seat = guardianSeat(x, y, z), wig = guardianWig(x, y, z), head = guardianHead(x, y, z), body = guardianBody(x, y, z);
  const m = Math.min(seat, wig, head, body);
  if (seat === m) {
    const front = z > 0.1 && y > 0.2, edge = Math.abs(y - 0.72) < 0.025 || Math.abs(ax - 0.42) < 0.022 && y > 0.2 || Math.abs(y - 0.165) < 0.018 || y > 1.2;
    return edge && !front ? [...GOLD, 1] : [...BASALT, 0];
  }
  if (wig === m) return [...GRANITE, 0, 1, 0];
  if (head === m) {
    return [...GRANITE, 0];
  }
  const r = len(x * 0.92, (y - 1.68) * 1.0);
  if (z > -0.24 && y > 1.2 && r < 0.4 && ax < 0.33) { // broad collar
    return [...GRANITE, 0, 0, 1];
  }
  if (ax > 0.33 && Math.abs(y - 1.3) < 0.035) return [...GOLD, 1]; // armlet
  if (y > 0.98 && y < 1.1 && z > 0.1 && z < 0.19 && ax > 0.17) return [...GOLD, 1]; // bracelet
  if (Math.abs(y - 1.03) < 0.035 && z < 0.06 && ax < 0.3) return [...GOLD, 1]; // belt
  if (y > 0.74 && z > -0.2 && z < 0.4 && ax < 0.33 && y < 1.02) { // pleated kilt with a gold hem and apron
    if (z > 0.33 || ax < 0.05) return [...GOLD, 1];
    return Math.sin(ax * 90) > -0.35 ? [0.42, 0.33, 0.21, 0] : [0.2, 0.14, 0.08, 0];
  }
  if (y < 0.43 && y > 0.36) return [...GOLD, 1]; // anklet
  return [...GRANITE, 0];
}

/** Surface nets over the SDF. `aura` = the coarse, fatter shell for the smoke around it. */
export async function guardian(cell, aura = 0) {
  grow = aura;
  const lo = [-0.6, aura ? 0.4 : -cell, -0.76], hi = [0.6, 2.56 + aura, 0.84];
  const nx = 2 * Math.ceil(hi[0] / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  lo[0] = (-(nx - 1) / 2) * cell;
  const f = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i;
  // One probe per 5^3 block; blocks far from the surface are filled without evaluating every cell.
  const B = 5, far = B * cell * 1.9;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B, await pause()) for (let bi = 0; bi < nx; bi += B) {
    const c = guardianMap(lo[0] + (bi + 2) * cell, lo[1] + (bj + 2) * cell, lo[2] + (bk + 2) * cell), skip = Math.abs(c) > far;
    for (let k = bk; k < Math.min(bk + B, nz); k++) for (let j = bj; j < Math.min(bj + B, ny); j++) for (let i = bi; i < Math.min(bi + B, nx); i++) f[at(i, j, k)] = skip ? c : guardianMap(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++, await pause()) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = f[at(i + C[c][0], j + C[c][1], k + C[c][2])]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; n++;
    }
    vid[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = f[at(i, j, k)] < 0;
    if (s !== f[at(i + 1, j, k)] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !s);
    if (s !== f[at(i, j + 1, k)] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !s);
    if (s !== f[at(i, j, k + 1)] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !s);
  }
  const count = pos.length / 3, nor = new Float32Array(count * 3), col = new Float32Array(count * 3), mat = new Float32Array(count * 4), e = 0.004;
  const tri = (a, o, n) => clamp((a - o) / cell, 0, n - 1.001);
  const near = (x, y, z) => { // trilinear lookup in the sampled field, for occlusion
    const a = tri(x, lo[0], nx), b = tri(y, lo[1], ny), c = tri(z, lo[2], nz), i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, q = at(i, j, k), Y = nx, Z = nx * ny;
    const l = (o) => (f[q + o] * (1 - u) + f[q + o + 1] * u) * (1 - v) + (f[q + o + Y] * (1 - u) + f[q + o + Y + 1] * u) * v;
    return l(0) * (1 - w) + l(Z) * w;
  };
  for (let q = 0; q < count; q++) {
    if (q % 256 === 0) await pause();
    const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    const d0 = guardianMap(x, y, z); let gx = guardianMap(x + e, y, z) - d0, gy = guardianMap(x, y + e, z) - d0, gz = guardianMap(x, y, z + e) - d0;
    const l = 1 / (len(gx, gy, gz) || 1); gx *= l; gy *= l; gz *= l;
    nor.set([gx, gy, gz], q * 3);
    const ao = clamp(0.25 + 0.4 * near(x + gx * 0.08, y + gy * 0.08, z + gz * 0.08) / 0.08 + 0.35 * near(x + gx * 0.25, y + gy * 0.25, z + gz * 0.25) / 0.25);
    const p = guardianPaint(x, y, z), k = ao * ao * (p[3] > 0.5 || p[4] || p[5] ? 1 : 0.92 + noise2(x * 2 + 5, y * 2 + z) * 0.3);
    col.set([p[0] * k, p[1] * k, p[2] * k], q * 3); mat[q * 4] = p[3]; mat[q * 4 + 2] = p[4] ?? 0; mat[q * 4 + 3] = p[5] ?? 0;
    if (y > 1.42) mat[q * 4 + 1] = smooth(1.42, 1.78, y) * (1 - smooth(0, 0.09, Math.min(guardianHead(x, y, z), guardianWig(x, y, z)) - grow)); // how much it follows the head
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setIndex(idx);
  return g;
}

// ------------------------------------------------------------------ papyrus columns (half round, engaged in the side walls)
export const COLUMN_H = 4.9;
function columnRadius(y, a) {
  const lobes = Math.pow(Math.abs(Math.cos(a * 4)), 0.55);
  if (y < 0.14) return 0.58 - 0.03 * smooth(0.1, 0.14, y);
  let r = 0.34 + 0.1 * smooth(0.14, 0.6, y) - 0.07 * smooth(0.6, 3.8, y), l = 0.055;
  if (y > 3.62 && y < 3.98) { l = 0; r = 0.385 + 0.018 * Math.abs(Math.sin((y - 3.62) * 43.6)); } // tie rings
  if (y >= 3.98) { const t = (y - 3.98) / (COLUMN_H - 3.98); r = 0.35 + 0.44 * Math.pow(t, 2.1) + 0.05 * Math.sin(Math.PI * t); l = 0.02 * (1 - t); if (t > 0.97) r -= 0.03; }
  return r - l + l * lobes;
}
export function columns() {
  const ys = [0, 0.1, 0.139, 0.141, 0.3, 0.5, 0.8, 1.3, 1.9, 2.5, 3.1, 3.61, 3.63, 3.67, 3.71, 3.75, 3.79, 3.83, 3.87, 3.91, 3.96, 3.99, 4.15, 4.3, 4.45, 4.58, 4.7, 4.8, 4.86, 4.89, 4.9];
  const out = [];
  for (const side of [-1, 1]) for (const cz of COLUMN_Z) {
    const g = patch(40, ys.length - 1, (s, t) => {
      const a = (s - 0.5) * Math.PI, y = ys[Math.round(t * (ys.length - 1))], r = columnRadius(y, a);
      return [side * (HALF_W + 0.02 - Math.cos(a) * r), y, cz + side * Math.sin(a) * r];
    });
    setUV(g, (x, y, z) => [0.5 + Math.atan2((z - cz) * side, Math.abs(HALF_W + 0.02 - Math.abs(x)) + 1e-4) / Math.PI, y / COLUMN_H]);
    tint(g, (x, y, z) => { const lobe = (len(HALF_W + 0.02 - Math.abs(x), z - cz) - 0.3) / 0.12; return (0.35 + 0.65 * smooth(0, 0.5, y)) * roomFall(x, y, z) * (y < 3.6 && y > 0.15 ? clamp(0.55 + lobe * 0.45, 0.5, 1) : 1); });
    out.push(g);
  }
  return merge(out);
}

/** Painted-in falloff: the room dies into darkness upwards and towards the viewer. */
export function roomFall(x, y, z) {
  return (1 - 0.78 * smooth(4.2, 8.6, y)) * (1 - 0.92 * smooth(3.4, 10.5, z));
}

// ------------------------------------------------------------------ walls, gate
export function backWall() {
  const g = patch(36, 22, (s, t) => [(s - 0.5) * 9, t * 5.5, BACK_Z], (s, t) => Math.abs(s - 0.5) * 9 < 1.25 && t * 5.5 < 2.25);
  setUV(g, (x, y) => [Math.abs(x) / 4.5, y / 5.5]);
  return tint(g, (x, y) => (0.45 + 0.55 * smooth(0, 0.8, y)) * (0.5 + 0.5 * smooth(0, 0.7, 4.5 - Math.abs(x))) * roomFall(0, y, 0) * (1 - 0.6 * smooth(1.8, 4.4, Math.abs(x)) * smooth(1.6, 4.6, y)) * (1 - 0.35 * smooth(1.4, 2.0, Math.abs(x)) * (1 - smooth(1.9, 2.9, y))));
}
/** Bare masonry above the painted zone; shares the paving texture. */
export function upperWall() {
  const g = patch(18, 12, (s, t) => [(s - 0.5) * 9, 5.5 + t * 4.7, BACK_Z]);
  setUV(g, (x, y) => [x / 4.6, y / 4.6]);
  return tint(g, (x, y) => 0.85 * (0.5 + 0.5 * smooth(0, 0.7, 4.5 - Math.abs(x))) * roomFall(0, y, 0));
}
export function sideWalls() {
  return merge([-1, 1].map((side) => {
    const g = patch(48, 30, (s, t) => [side * HALF_W, t * 9, side < 0 ? FRONT_Z - s * (FRONT_Z - BACK_Z) : BACK_Z + s * (FRONT_Z - BACK_Z)]);
    setUV(g, (x, y, z) => [(z - COLUMN_Z[0]) / 5.8 * side, y / 5.8]);
    return tint(g, (x, y, z) => {
      let near = 9; for (const c of COLUMN_Z) near = Math.min(near, Math.abs(z - c));
      return (0.4 + 0.6 * smooth(0, 0.9, y)) * (0.45 + 0.55 * smooth(0.4, 0.95, near)) * (1 - 0.4 * smooth(-1.5, 3.5, z)) * roomFall(x, y, z);
    });
  }));
}
// Level faces (sill, cornice top) take plain stone from the top edge of the sheet.
const planar = (g) => setUV(g, (x, y, z, nx, ny) => ny > 0.7 ? [Math.abs(x) / 2.1, (3.4 + (z + 4.7) * 0.1) / 3.5] : [Math.abs(x) / 2.1 + (Math.abs(nx) > 0.7 ? (z + 4.7) * 0.05 : 0), y / 3.5 + (Math.abs(ny) > 0.7 ? (z + 4.7) * 0.02 : 0)]);
export function gate() {
  const { hw, h } = DOOR, s = new THREE.Shape();
  // right half only, then mirrored: the texture is folded at x = 0 and a face must not span the fold
  s.moveTo(-0.03, h); s.lineTo(-0.03, 2.62); s.lineTo(1.5, 2.62); s.lineTo(1.5, 0); s.lineTo(hw, 0); s.lineTo(hw, h);
  const frame = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelOffset: -0.03, bevelSegments: 2 });
  frame.translate(0, 0, BACK_Z - 0.06);
  const c = new THREE.Shape(); // cavetto cornice profile: x = out from the wall, y = up
  c.moveTo(0, 2.66); c.lineTo(0.37, 2.66); c.bezierCurveTo(0.37, 2.95, 0.44, 3.1, 0.66, 3.17); c.lineTo(0.66, 3.3); c.lineTo(0, 3.3);
  const cor = new THREE.ExtrudeGeometry(c, { depth: 1.65, bevelEnabled: false, curveSegments: 10 });
  cor.rotateY(-Math.PI / 2); cor.translate(1.65, 0, BACK_Z);
  const parts = [frame, cor];
  const roll = new THREE.CylinderGeometry(0.05, 0.05, 1.56, 10); roll.rotateZ(Math.PI / 2); roll.translate(0.78, 2.65, BACK_Z + 0.36); parts.push(roll);
  const v = new THREE.CylinderGeometry(0.05, 0.05, 2.65, 10); v.translate(1.52, 1.325, BACK_Z + 0.33); parts.push(v);
  const sill = new THREE.BoxGeometry(1.35, 0.07, 0.5); sill.translate(0.675, FLOOR_Y + 0.045, BACK_Z + 0.3); parts.push(sill);
  const half = merge(parts), other = half.clone().scale(-1, 1, 1);
  for (const a of Object.values(other.attributes)) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) { const t = a.getComponent(i, c); a.setComponent(i, c, a.getComponent(i + 1, c)); a.setComponent(i + 1, c, t); }
  const g = planar(merge([half, other]));
  return tint(g, (x, y, z, nx, ny, nz) => (0.45 + 0.55 * smooth(0, 0.7, y)) * (z < BACK_Z + 0.24 ? 0.45 : 1) * (ny < -0.5 ? 0.5 : 1));
}
/** One door leaf (side = -1 | 1), local origin at the closed position. */
export function leaf(side) {
  const { hw, h } = DOOR, z = -5.03;
  const slab = new THREE.BoxGeometry(hw, h + 0.1, 0.2, 6, 10, 1); slab.translate((side * hw) / 2, h / 2, z - 0.1);
  const a0 = side > 0 ? -Math.PI / 2 : Math.PI / 2, sh = new THREE.Shape();
  sh.absarc(0, 0, 0.36, a0, a0 + Math.PI, false);
  const boss = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.02, bevelOffset: -0.025, bevelSegments: 2, curveSegments: 24 });
  boss.translate(0, 1.18, z - 0.02);
  return tint(planar(merge([slab, boss])), (x, y) => (0.5 + 0.5 * smooth(0, 0.6, y)) * (1 - 0.45 * smooth(1.5, 2.0, y)) * (1 - 0.4 * smooth(0.7, 0.95, Math.abs(x))));
}

// ------------------------------------------------------------------ floor with baked occlusion
export function floor() {
  const g = patch(56, 96, (s, t) => [(s - 0.5) * 9.2, FLOOR_Y, FRONT_Z - t * (FRONT_Z - BACK_Z + 0.1)]);
  setUV(g, (x, y, z) => [x / 4.6 + 0.13, -z / 4.6]);
  return tint(g, (x, y, z) => {
    const ax = Math.abs(x); let k = 0.62 * (0.35 + 0.65 * smooth(0, 0.8, HALF_W - ax));
    for (const c of COLUMN_Z) k *= 0.35 + 0.65 * smooth(0.45, 1.05, len(HALF_W - ax, z - c));
    k *= 0.35 + 0.65 * smooth(0.0, 0.8, z - BACK_Z - 0.3);
    const sx = Math.max(Math.abs(ax - 2.55) - 0.6, 0), sz = Math.max(Math.abs(z + 4.28) - 0.8, 0); k *= 0.4 + 0.6 * smooth(0, 0.45, len(sx, sz));
    return k * (1 - 0.94 * smooth(2.6, 9.5, z));
  });
}
export function boardSlab(w, h, m) { // top at y = 0 with a thin worn lip
  const W = w / 2 + m, H = h / 2 + m, b = 0.03;
  const top = patch(20, 20, (s, t) => [(s - 0.5) * 2 * W, 0, (0.5 - t) * 2 * H]);
  const ring = [[-W, H], [W, H], [W, -H], [-W, -H], [-W, H]], q = [];
  for (let i = 0; i < 4; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[i + 1], o = (x, z, k) => [x + Math.sign(x) * b * k, z + Math.sign(z) * b * k]; q.push(patch(1, 1, (s, t) => { const x = s ? x1 : x0, z = s ? z1 : z0, [a, c] = o(x, z, 1 - t); return [a, t ? 0 : FLOOR_Y - 0.01, c]; })); }
  const g = merge([top, ...q]);
  setUV(g, (x, y, z) => [clamp(x / (2 * W) + 0.5), clamp(0.5 - z / (2 * H))]);
  return tint(g, (x, y, z, nx, ny) => (ny < 0.9 ? 0.5 : 1) * 0.8 * (0.7 + 0.3 * smooth(0, 1.6, HALF_W + 0.4 - Math.abs(x))) * (1 - 0.25 * smooth(2.4, 4, z)));
}

// ------------------------------------------------------------------ loose things
const SAND = [0.86, 0.62, 0.36], CLAY = [0.5, 0.2, 0.09], STONE = [0.62, 0.47, 0.31];
const boxUV = (g) => setUV(g, (x, y, z, nx, ny, nz) => { const a = Math.abs(nx), b = Math.abs(ny), c = Math.abs(nz); return b >= a && b >= c ? [x * 0.7, z * 0.7] : a > c ? [z * 0.7, y * 0.7] : [x * 0.7, y * 0.7]; });
const paint = (g, col, fall = 1) => tint(boxUV(g), (x, y, z) => { const k = (0.4 + 0.6 * smooth(-0.05, 0.3, y)) * fall * roomFall(x, y, z); return [col[0] * k, col[1] * k, col[2] * k]; });

function brokenBlock(w, h, d, seed) { // chamfered ashlar with two fracture planes
  let g = new THREE.BoxGeometry(w, h, d, 9, 9, 9); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, r = Math.min(w, h, d) * 0.09, q = rng(seed * 31 + 1);
  const cuts = [0, 1].map((i) => { const v = new THREE.Vector3((q() < 0.5 ? -1 : 1) * (0.5 + q()), i ? 0.35 : 1, (q() < 0.5 ? -1 : 1) * (0.3 + q())).normalize(); return [v, (Math.abs(v.x) * w + Math.abs(v.y) * h + Math.abs(v.z) * d) / 2 * (0.62 + q() * 0.16)]; });
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); c.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c); if (v.lengthSq() > 0) v.setLength(r); v.add(c);
    const n = noise2(v.x * 1.4 + seed + v.z + 9, v.y * 1.4 + seed * 1.7 + v.z * 0.6 + 9) - 0.5;
    for (const [m, k] of cuts) { const o = v.dot(m) - k - n * 0.09; if (o > 0) v.addScaledVector(m, -o); }
    v.multiplyScalar(1 + n * 0.05); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
function amphora(s) {
  const pts = [[0, 0], [0.05, 0.005], [0.075, 0.04], [0.15, 0.2], [0.205, 0.42], [0.205, 0.55], [0.15, 0.7], [0.075, 0.78], [0.062, 0.92], [0.095, 0.97], [0.095, 1.0], [0.06, 0.99], [0.045, 0.85]];
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))).getPoints(30).map((v) => new THREE.Vector2(Math.max(0.001, v.x), v.y));
  const parts = [new THREE.LatheGeometry(curve, 24)];
  for (const k of [-1, 1]) { const h = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.07, 0.9], [0.16, 0.89], [0.19, 0.8], [0.15, 0.68]].map(([x, y]) => new THREE.Vector3(k * x, y, 0))), 10, 0.017, 6); parts.push(h); }
  const g = tint(boxUV(merge(parts)), (x, y) => { const b = (y > 0.5 && y < 0.53) || (y > 0.575 && y < 0.605), c = y > 0.535 && y < 0.57; const k = 0.4 + 0.6 * smooth(0, 0.35, y); return b ? [0.72 * k, 0.5 * k, 0.26 * k] : c ? [0.05, 0.13, 0.32] : [CLAY[0] * k, CLAY[1] * k, CLAY[2] * k]; });
  return g.scale(s, s, s);
}
function drift(side, z0, z1, width, seed) { // sand banked against a side wall
  const L = z1 - z0;
  const top = (z) => { const e = smooth(0, 0.8, z - z0) * smooth(0, 0.8, z1 - z); return e * (0.12 + 0.42 * noise2(z * 0.35 + seed, seed * 3 + 2)); };
  const g = patch(10, Math.ceil(L * 7), (s, t) => {
    const z = z0 + t * L, d = (side < 0 ? s : 1 - s), w = width * (0.55 + 0.7 * noise2(z * 0.5 + seed * 2, 4)), h = top(z);
    return [side * (HALF_W + 0.02 - d * w), FLOOR_Y - 0.012 + h * Math.pow(1 - d, 1.7) + Math.sin(z * 26 + d * 9) * 0.006 * d * (1 - d) * 4, z];
  });
  if (g.attributes.normal.getY(20) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
  return paint(g, SAND, 0.75);
}
function coffin() { // anthropoid lid on a stone chest, banded in lapis and gold
  const prof = new THREE.CatmullRomCurve3([[0, 0.02], [0.02, 0.2], [0.09, 0.25], [0.2, 0.2], [0.42, 0.3], [0.62, 0.41], [0.72, 0.43], [0.785, 0.32], [0.82, 0.255], [0.88, 0.28], [0.95, 0.24], [0.99, 0.12], [1, 0.02]].map(([t, w]) => new THREE.Vector3(t, w, 0)));
  const v = new THREE.Vector3();
  const lid = patch(22, 72, (s, t) => { prof.getPoint(t, v); const a = Math.PI * s, foot = 0.16 * Math.exp(-((v.x - 0.06) ** 2) / 0.003), head = 0.1 * Math.exp(-((v.x - 0.89) ** 2) / 0.004); return [-Math.cos(a) * v.y, 0.5 + Math.pow(Math.sin(a), 0.8) * (0.14 + v.y * 0.5 + foot + head), 1.2 - v.x * 2.4]; });
  tint(boxUV(lid), (x, y, z) => {
    const t = (1.2 - z) / 2.4, k = 0.35 + 0.65 * smooth(0.5, 0.72, y), ax = Math.abs(x); let c;
    if (t > 0.81) c = ax < 0.13 && t < 0.95 ? GOLD : Math.sin(t * 190) > 0 ? GOLD : LAPIS; // face and striped wig
    else if (t > 0.66) c = Math.sin(t * 150) > 0.2 ? GOLD : Math.sin(t * 75) > 0 ? LAPIS : [0.05, 0.27, 0.2]; // collar
    else c = ax < 0.035 || Math.abs(((t * 9) % 1) - 0.5) < 0.1 ? GOLD : (t * 9 | 0) % 2 ? LAPIS : [0.3, 0.07, 0.03];
    return c.map((q) => q * k);
  });
  const chest = new THREE.BoxGeometry(1.2, 0.46, 2.7); chest.translate(0, 0.22, 0);
  const rim = new THREE.BoxGeometry(1.32, 0.1, 2.82); rim.translate(0, 0.45, 0);
  return merge([lid, tint(boxUV(chest), (x, y) => STONE.map((q) => q * (y < 0.1 ? 0.3 : 0.85))), tint(boxUV(rim), () => STONE)]);
}
function brazier(x, z) {
  const prof = [[0.001, 0], [0.2, 0], [0.21, 0.03], [0.12, 0.07], [0.06, 0.16], [0.055, 0.3], [0.1, 0.36], [0.22, 0.43], [0.29, 0.54], [0.31, 0.6], [0.285, 0.6], [0.25, 0.54], [0.001, 0.5]].map(([a, b]) => new THREE.Vector2(a, b));
  const g = new THREE.LatheGeometry(prof, 28); g.translate(x, FLOOR_Y, z);
  return tint(boxUV(g), (X, y) => (y > 0.54 || Math.abs(y - 0.3) < 0.03 ? [0.5, 0.3, 0.1] : [0.13, 0.085, 0.05]));
}
const move = (g, x, y, z, ry = 0, rz = 0) => { if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const dim = (g) => { const c = g.attributes.color, p = g.attributes.position; for (let i = 0; i < c.count; i++) { const k = roomFall(p.getX(i), p.getY(i), p.getZ(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g; };

export function looseProps() {
  const y = FLOOR_Y, list = [];
  for (const [x, z] of BRAZIERS) list.push(brazier(x, z));
  list.push(
    move(amphora(0.95), 4.12, y, -0.35, 0.4), move(amphora(0.72), 4.2, y, 0.12, 1.2), move(amphora(0.85), 4.18, y, -0.82, 2),
    move(amphora(0.9), -4.14, y, 2.5, 0.9), move(amphora(0.7), -4.2, y, 2.95, 0.2),
    dim(move(amphora(1.15), -3.3, y, 5.3, 0.5)), dim(move(amphora(0.95), -3.75, y, 5.75, 1.5)), dim(move(amphora(0.85), -2.85, y + 0.16, 5.85, 0.3, 1.45)),
    paint(move(brokenBlock(0.5, 0.34, 0.6, 1), -4.18, y + 0.15, -0.2, 0.5), STONE), paint(move(brokenBlock(0.3, 0.22, 0.34, 2), -4.1, y + 0.1, 0.42, 1.1), STONE),
    paint(move(brokenBlock(0.42, 0.3, 0.5, 3), 4.2, y + 0.13, 2.75, -0.4), STONE), paint(move(brokenBlock(0.8, 0.5, 0.9, 4), -3.6, y + 0.22, 6.9, 0.35), STONE),
    paint(move(brokenBlock(0.45, 0.3, 0.4, 5), -2.7, y + 0.13, 6.7, 0.9), STONE),
    dim(move(coffin(), 3.0, y, 6.3, -0.42)),
  );
  // architrave on the side columns, cornice shelf on the back wall
  for (const s of [-1, 1]) {
    for (const z of COLUMN_Z) list.push(paint(move(new THREE.BoxGeometry(0.62, 0.2, 0.62), s * 4.44, COLUMN_H + 0.1, z), STONE));
    list.push(paint(move(new THREE.BoxGeometry(0.62, 0.62, 16, 1, 2, 32), s * 4.5, COLUMN_H + 0.51, 3), STONE));
  }
  const shelf = new THREE.Shape(); shelf.moveTo(0, 5.4); shelf.lineTo(0.12, 5.4); shelf.bezierCurveTo(0.13, 5.62, 0.2, 5.74, 0.42, 5.8); shelf.lineTo(0.42, 5.98); shelf.lineTo(0, 5.98);
  const sg = new THREE.ExtrudeGeometry(shelf, { depth: 9, bevelEnabled: false, curveSegments: 8, steps: 12 }); sg.rotateY(-Math.PI / 2); sg.translate(4.5, 0, BACK_Z);
  list.push(paint(sg, STONE));
  list.push(drift(-1, -3.6, 3.7, 0.62, 1), drift(1, -3.3, 1.2, 0.55, 2.3), drift(1, 1.6, 7.5, 0.8, 5.1), drift(-1, 3.4, 9, 1.0, 7.7));
  const r = rng(5); // rubble
  for (let i = 0; i < 26; i++) { const s = 0.03 + r() * 0.06, sd = r() < 0.5 ? -1 : 1; list.push(paint(move(new THREE.IcosahedronGeometry(s, 0), sd * (3.95 + r() * 0.45), y + s * 0.4, -3.4 + r() * 10, r() * 3, r()), STONE)); }
  return merge(list);
}

/** Pane behind the gate; its shader looks through it into a deep descending passage. */
export const sanctum = () => new THREE.PlaneGeometry(2.3, 2.15).translate(0, 1.04, -5.26);
