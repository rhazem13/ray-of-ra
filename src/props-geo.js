// Procedural geometry for the board pieces. Every piece is ONE merged geometry; the surface kind travels in
// vertex attributes (color, aSurf = metal/rough/hoverMask/litMask, aRel = carved relief or painted pattern) so one draw call is enough.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BEAM_Y } from './tomb-kit.js';

const { PI, cos, sin, abs, max, min, sqrt } = Math;

// surfaces: [r,g,b, metal, rough]  (linear colours)
const S = {
  lime:   [0.36, 0.245, 0.145, 0, 0.82],
  column: [0.140, 0.082, 0.046, 0, 0.92],
  limeD:  [0.115, 0.067, 0.038, 0, 0.92],
  gold:   [1.00, 0.63, 0.20, 1, 0.24],
  goldD:  [0.60, 0.33, 0.10, 1, 0.42],
  polish: [1.00, 0.74, 0.42, 1, 0.07],
  bronze: [0.42, 0.24, 0.12, 1, 0.38],
  basalt: [0.050, 0.048, 0.056, 0, 0.62],
  granite:[0.018, 0.018, 0.024, 0, 0.26],
  iron:   [0.17, 0.165, 0.19, 1, 0.42],
  steel:  [0.52, 0.55, 0.62, 1, 0.12],
  lapis:  [0.006, 0.045, 0.36, 0, 0.30],
  turq:   [0.004, 0.23, 0.33, 0, 0.30],
  carn:   [0.36, 0.022, 0.008, 0, 0.28],
  red:    [0.50, 0.02, 0.01, 0, 0.18],
  glass:  [0.45, 0.24, 0.07, 0, 0.12],
};

const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** Tag a geometry with a surface and bake its transform. */
function part(geo, surf, mat, { hover = 0, lit = 0, rel = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (mat) g.applyMatrix4(mat);
  const n = g.attributes.position.count, s = S[surf];
  const c = new Float32Array(n * 3), a = new Float32Array(n * 4), r = new Float32Array(n).fill(rel);
  for (let i = 0; i < n; i++) {
    c.set([s[0], s[1], s[2]], i * 3);
    a.set([s[3], s[4], hover, lit], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aSurf', new THREE.BufferAttribute(a, 4));
  g.setAttribute('aRel', new THREE.BufferAttribute(r, 1));
  return g;
}
const join = parts => mergeGeometries(parts.flat(9));

/** Lathe with bevelled corners and crisp flats. seg = 4 gives square plinths of half-width = radius. */
function lathe(profile, seg = 48, bevel = 0.008) {
  const pts = [];
  profile.forEach((p, i) => {
    const a = profile[i - 1], b = profile[i + 1];
    if (!a || !b || p[0] < 1e-4) return pts.push(new THREE.Vector2(p[0], p[1]));
    for (const q of [a, b]) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = min(bevel / d, 0.45);
      pts.push(new THREE.Vector2(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k));
    }
  });
  const g = new THREE.LatheGeometry(pts, seg);
  if (seg === 4) g.scale(Math.SQRT2, 1, Math.SQRT2).rotateY(PI / 4);
  // v = real height so relief strips are not stretched by the bevels
  const y0 = profile[0][1], y1 = profile.reduce((m, p) => max(m, p[1]), 0), uv = g.attributes.uv, po = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (po.getY(i) - y0) / (y1 - y0));
  return toCreasedNormals(g, 0.6);
}

const lerpTable = (tab, t) => {
  for (let i = 1; i < tab.length; i++) if (t <= tab[i][0]) {
    const a = tab[i - 1], b = tab[i]; let k = (t - a[0]) / (b[0] - a[0]); k = k * k * (3 - 2 * k);
    return a[1] + (b[1] - a[1]) * k;
  }
  return tab[tab.length - 1][1];
};

/**
 * Sweep an elliptical section along a curve. `side` is the width axis; w/d are tables, functions of t or constants.
 * bend pushes the outer edges toward the front (cobra hood). paint(t, cosA, sinA) may override the surface.
 */
function sweep({ curve, n = 24, radial = 12, side, w, d, bend = 0, surf, paint, lit = 0, hover = 0, rel = 0 }) {
  const f = v => typeof v === 'function' ? v : Array.isArray(v) ? t => lerpTable(v, t) : () => v;
  const W = f(w), D = f(d), B = f(bend);
  const pos = [], uv = [], col = [], srf = [], idx = [], T = new THREE.Vector3(), N = new THREE.Vector3(), X = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    curve.getPoint(t, P); curve.getTangent(t, T);
    X.copy(side); X.addScaledVector(T, -X.dot(T)).normalize();
    N.crossVectors(X, T).normalize();
    for (let j = 0; j <= radial; j++) {
      const a = -PI / 2 + j / radial * 2 * PI, c = cos(a), s = sin(a), ww = W(t) * c, dd = D(t) * s + B(t) * c * c;
      pos.push(P.x + X.x * ww + N.x * dd, P.y + X.y * ww + N.y * dd, P.z + X.z * ww + N.z * dd);
      uv.push(j / radial, t);
      const o = paint?.(t, c, s), k = S[o?.surf ?? surf];
      col.push(k[0], k[1], k[2]); srf.push(k[3], k[4], hover, o?.lit ?? lit);
      // X x T = N, so (around, along) winds inward: flip it
      if (i < n && j < radial) { const q = i * (radial + 1) + j, r = q + radial + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const nn = g.attributes.normal;
  for (let i = 0; i <= n; i++) { // weld the seam
    const a = i * (radial + 1), b = a + radial;
    T.fromBufferAttribute(nn, a).add(N.fromBufferAttribute(nn, b)).normalize();
    nn.setXYZ(a, T.x, T.y, T.z); nn.setXYZ(b, T.x, T.y, T.z);
  }
  for (let i = 0; i < nn.count; i++) if (!(T.fromBufferAttribute(nn, i).lengthSq() > 0.5)) { // pinched tips have no normal of their own
    curve.getTangent(i < nn.count / 2 ? 0 : 1, N); if (i < nn.count / 2) N.negate(); nn.setXYZ(i, N.x, N.y, N.z);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSurf', new THREE.Float32BufferAttribute(srf, 4));
  g.setAttribute('aRel', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(rel), 1));
  // self-check: the tube must face outward whatever the frame's handedness
  const tri = g.toNonIndexed(), p = tri.attributes.position; let vol = 0;
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) vol += A.fromBufferAttribute(p, i).dot(Bv.fromBufferAttribute(p, i + 1).cross(C.fromBufferAttribute(p, i + 2)));
  if (vol < 0) { flip(tri); const m = tri.attributes.normal.array; for (let i = 0; i < m.length; i++) m[i] = -m[i]; }
  return tri;
}
function flip(g) {
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k], z = a.itemSize, t = a.array;
    for (let i = 0; i < a.count; i += 3) for (let c = 0; c < z; c++) { const p = (i + 1) * z + c, q = (i + 2) * z + c, v = t[p]; t[p] = t[q]; t[q] = v; }
  }
  return g;
}
const crv = (...p) => new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)));
const Xax = new THREE.Vector3(1, 0, 0), Yax = new THREE.Vector3(0, 1, 0), Zax = new THREE.Vector3(0, 0, 1);
const both = g => Array.isArray(g) ? g.map(both) : [g, flip(g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)))];

// ---------------------------------------------------------------- turntable (static) and the rotor deck
export function turntable() {
  const out = [
    part(lathe([[0, 0], [0.475, 0], [0.475, 0.05], [0.432, 0.05], [0.432, 0.105], [0, 0.105]], 48), 'lime'),
    part(new THREE.TorusGeometry(0.436, 0.0075, 4, 48), 'goldD', M(0, 0.052, 0, PI / 2)),
    // notch ring: dark channel, glowing hairline, 16 marks = 8 stops seen from both ends of the mirror
    part(new THREE.RingGeometry(0.33, 0.418, 48), 'basalt', M(0, 0.1065, 0, -PI / 2)),
    part(new THREE.TorusGeometry(0.418, 0.0065, 5, 48), 'gold', M(0, 0.107, 0, PI / 2), { hover: 1 }),
  ];
  for (let i = 0; i < 16; i++) {
    const a = i * PI / 8, big = i % 4 === 0, r = 0.388;
    out.push(part(new THREE.BoxGeometry(big ? 0.052 : 0.036, 0.016, big ? 0.021 : 0.012), 'gold', M(cos(a) * r, 0.11, sin(a) * r, 0, -a, 0), { hover: 0.75 }));
  }
  return join(out);
}
function deck() {
  const tip = new THREE.Shape([[0.212, -0.014], [0.292, -0.014], [0.292, -0.056], [0.412, 0], [0.292, 0.056], [0.292, 0.014], [0.212, 0.014]].map(p => new THREE.Vector2(...p)));
  const arrow = part(new THREE.ExtrudeGeometry(tip, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }), 'gold', M(0, 0.128, 0, -PI / 2), { hover: 0.55 });
  const bed = new THREE.Shape([[0.205, -0.03], [0.276, -0.03], [0.276, -0.08], [0.33, -0.08], [0.33, 0.08], [0.276, 0.08], [0.276, 0.03], [0.205, 0.03]].map(p => new THREE.Vector2(...p)));
  return [
    both(part(new THREE.ExtrudeGeometry(bed, { depth: 0.003, bevelEnabled: false }), 'basalt', M(0, 0.139, 0, -PI / 2))),
    part(lathe([[0, 0.09], [0.345, 0.09], [0.345, 0.14], [0.2, 0.14], [0.2, 0.165], [0, 0.165]], 40), 'lime'),
    part(new THREE.TorusGeometry(0.203, 0.007, 4, 32), 'gold', M(0, 0.146, 0, PI / 2)),
    both(arrow),
  ];
}

// ---------------------------------------------------------------- mirrors. Local X = the reflecting line, Z = normal
function face(surfFace, surfRim, tube = 0.026, deep = 1.15) {
  return [
    part(new THREE.SphereGeometry(1, 36, 14), surfFace, M(0, BEAM_Y, 0, 0, 0, 0, 0.4, 0.338, 0.036)),
    part(new THREE.TorusGeometry(0.394, tube, 8, 48), surfRim, M(0, BEAM_Y, 0, 0, 0, 0, 1, 0.85, deep)),
  ];
}
export function mirrorRotor() {
  const el = (a, k = 1) => [cos(a) * 0.405 * k, BEAM_Y + sin(a) * 0.345 * k, 0];
  const d = PI / 180;
  // papyrus leaves that hug the disc
  const leaf = sweep({ curve: crv([0.03, 0.19, 0], [0.12, 0.245, 0], el(-52 * d, 1.05), el(-32 * d, 1.07), el(-12 * d, 1.075)), n: 16, radial: 8, side: Zax,
    w: [[0, 0.06], [0.35, 0.084], [0.75, 0.058], [1, 0]], d: [[0, 0.03], [0.4, 0.024], [1, 0.004]], surf: 'gold' });
  const volute = sweep({ curve: crv([0.05, 0.2, 0], [0.13, 0.205, 0], [0.205, 0.235, 0], [0.235, 0.205, 0], [0.205, 0.182, 0], [0.188, 0.2, 0]), n: 16, radial: 6, side: Zax, w: [[0, 0.03], [1, 0.022]], d: [[0, 0.018], [1, 0.010]], surf: 'gold' });
  return join([
    deck(), face('polish', 'gold', 0.026, 1.9), both(leaf), both(volute),
    // lotus bosses at both ends of the line: they carry the shape when the disc is seen edge-on
    both([part(new THREE.SphereGeometry(0.047, 12, 8), 'gold', M(0.402, BEAM_Y, 0, 0, 0, 0, 0.62, 1, 1.25)), part(new THREE.SphereGeometry(0.026, 10, 6), 'lapis', M(0.424, BEAM_Y, 0, 0, 0, 0, 0.6, 1, 1.2))]),
    part(lathe([[0, 0.16], [0.105, 0.16], [0.105, 0.178], [0.05, 0.19], [0.046, 0.215], [0.075, 0.245], [0.135, 0.292], [0, 0.31]], 20, 0.005), 'gold', M(0, 0, 0, 0, 0, 0, 1, 1, 0.8)),
    part(new THREE.TorusGeometry(0.052, 0.011, 5, 18), 'lapis', M(0, 0.206, 0, PI / 2, 0, 0, 1, 0.62, 1)),
    // sun bead with small horns on top, so the line is readable from above
    part(new THREE.SphereGeometry(0.034, 12, 8), 'carn', M(0, BEAM_Y + 0.388, 0)),
    both(sweep({ curve: crv([0.0, 0.962, 0], [0.045, 0.975, 0], [0.072, 1.012, 0], [0.066, 1.055, 0]), n: 8, radial: 6, side: Zax, w: [[0, 0.018], [1, 0.002]], d: [[0, 0.013], [1, 0.002]], surf: 'gold' })),
  ]);
}
export function fixedBase() {
  const out = [part(lathe([[0, 0], [0.455, 0], [0.455, 0.07], [0.41, 0.09], [0.41, 0.19], [0, 0.19]], 4, 0.012), 'basalt')];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    out.push(part(new RoundedBoxGeometry(0.15, 0.022, 0.15, 1, 0.006), 'iron', M(x * 0.325, 0.196, z * 0.325)));
    out.push(part(lathe([[0.04, 0], [0.04, 0.02], [0.022, 0.034], [0, 0.034]], 6, 0.004), 'iron', M(x * 0.325, 0.205, z * 0.325, 0, 0.4, 0)));
  }
  return join(out);
}
export function fixedRotor() {
  // iron yoke: two heavy posts gripping the disc
  const post = sweep({ curve: crv([0.13, 0.2, 0], [0.30, 0.235, 0], [0.392, 0.36, 0], [0.418, 0.5, 0], [0.42, BEAM_Y + 0.05, 0]), n: 18, radial: 4, side: Zax, w: [[0, 0.1], [1, 0.062]], d: [[0, 0.05], [1, 0.034]], surf: 'iron' });
  return join([
    face('steel', 'iron', 0.034), both(toCreasedNormals(post, 0.5)),
    part(new RoundedBoxGeometry(0.4, 0.09, 0.2, 2, 0.015), 'iron', M(0, 0.225, 0)),
    [-1, 1].map(s => [part(new THREE.CylinderGeometry(0.034, 0.034, 0.15, 6), 'iron', M(s * 0.405, BEAM_Y, 0, PI / 2)), part(new RoundedBoxGeometry(0.07, 0.11, 0.115, 1, 0.012), 'iron', M(s * 0.41, BEAM_Y, 0))]),
  ]);
}

// ---------------------------------------------------------------- splitter
export function splitterMount(withDeck) {
  const claw = sweep({ curve: crv([0.05, 0.19, 0.02], [0.2, 0.225, 0.05], [0.31, 0.35, 0.062], [0.335, 0.47, 0.05], [0.30, 0.54, 0.035]), n: 14, radial: 6, side: Zax, w: [[0, 0.03], [0.6, 0.02], [1, 0.003]], d: [[0, 0.024], [0.6, 0.016], [1, 0.003]], surf: 'gold' });
  const back = claw.clone().rotateY(PI);
  return join([
    withDeck ? deck() : part(new RoundedBoxGeometry(0.4, 0.05, 0.3, 2, 0.012), 'iron', M(0, 0.2, 0)),
    both(claw), both(back),
    part(lathe([[0, 0.16], [0.115, 0.16], [0.115, 0.182], [0.06, 0.2], [0.07, 0.235], [0.12, 0.262], [0, 0.285]], 20, 0.005), 'gold'),
    part(new THREE.TorusGeometry(0.068, 0.012, 5, 18), 'turq', M(0, 0.21, 0, PI / 2)),
  ]);
}
/** Marquise cut, long along the reflecting line. position / flat normal / aFace id / aPlane flag. */
export function crystal() {
  const ring = (y, a, b, off) => Array.from({ length: 10 }, (_, i) => { const t = (i + off) / 10 * 2 * PI; return [cos(t) * a, BEAM_Y + y, sin(t) * b]; });
  const rows = [ring(0.235, 0.2, 0.075, 0), ring(0.06, 0.4, 0.165, 0.5), ring(-0.06, 0.4, 0.165, 0), ring(-0.27, 0.12, 0.06, 0.5)];
  const top = [0, BEAM_Y + 0.275, 0], bot = [0, BEAM_Y - 0.345, 0], v = [];
  const c0 = new THREE.Vector3(0, BEAM_Y, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
  const tri = (a, b, c) => { // wind every face outward
    A.set(...a); B.set(...b); C.set(...c); N.subVectors(B, A).cross(C.clone().sub(A));
    v.push(...a, ...(N.dot(A.sub(c0)) > 0 ? [...b, ...c] : [...c, ...b]));
  };
  for (let i = 0; i < 10; i++) {
    const j = (i + 1) % 10;
    tri(rows[0][j], rows[0][i], top); tri(rows[3][i], rows[3][j], bot);
    for (let k = 0; k < 3; k++) {
      const P = rows[k], Q = rows[k + 1];
      if (k % 2 === 0) { tri(P[i], P[j], Q[i]); tri(P[j], Q[j], Q[i]); }
      else { tri(P[i], P[j], Q[j]); tri(P[i], Q[j], Q[i]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  const n = v.length / 3;
  g.setAttribute('aFace', new THREE.BufferAttribute(new Float32Array(n).map((_, i) => Math.floor(i / 3)), 1));
  g.setAttribute('aPlane', new THREE.BufferAttribute(new Float32Array(n), 1));
  // the silvered plane inside
  const q = new THREE.CircleGeometry(1, 24).toNonIndexed().applyMatrix4(M(0, BEAM_Y, 0, 0, 0, 0, 0.375, 0.2, 1));
  q.deleteAttribute('uv');
  q.setAttribute('aFace', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count), 1));
  q.setAttribute('aPlane', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(1), 1));
  return mergeGeometries([q, g]);
}

// ---------------------------------------------------------------- cobra
/** The markings (scutes, hood eyes, rim, scales) are drawn per pixel by the material: aRel 3 = body, 4 = coil. */
function cobraBody(nT, nR, surf, rel) {
  const curve = crv([0, 0.1, -0.03], [0, 0.2, 0.05], [0, 0.36, 0.075], [0, 0.55, 0.01], [0, 0.72, -0.065], [0, 0.835, -0.06], [0, 0.885, 0.03], [0, 0.862, 0.15]);
  return sweep({ curve, n: nT, radial: nR, side: Xax, surf, rel,
    w: [[0, 0.1], [0.2, 0.082], [0.32, 0.12], [0.5, 0.272], [0.62, 0.25], [0.76, 0.085], [0.81, 0.07], [0.88, 0.094], [0.95, 0.066], [0.985, 0.036], [1, 0]],
    d: [[0, 0.09], [0.2, 0.075], [0.5, 0.036], [0.72, 0.042], [0.86, 0.062], [0.95, 0.045], [0.985, 0.026], [1, 0]],
    bend: [[0, 0], [0.3, 0], [0.5, 0.062], [0.64, 0.05], [0.76, 0], [1, 0]] });
}
export function cobra() {
  const pts = []; // one snake, coiled two and a half times
  for (let i = 0; i <= 60; i++) { const k = i / 60, a = -PI / 2 - k * PI * 4.6, r = 0.315 - 0.2 * k ** 1.25; pts.push([cos(a) * r, 0.165 + 0.13 * k ** 1.3, sin(a) * r]); }
  const coil = sweep({ curve: crv(...pts), n: 108, radial: 8, side: Yax, surf: 'granite', rel: 4,
    w: [[0, 0.006], [0.12, 0.034], [0.4, 0.066], [1, 0.078]], d: [[0, 0.006], [0.12, 0.034], [0.4, 0.066], [1, 0.078]] });
  const fang = part(new THREE.ConeGeometry(0.009, 0.05, 6), 'gold', M(0.028, 0.815, 0.128, PI + 0.2));
  const eye = part(new THREE.SphereGeometry(0.0225, 10, 8), 'red', M(0.066, 0.893, 0.062), { lit: 1.8 });
  const brow = sweep({ curve: crv([0.05, 0.925, 0.0], [0.078, 0.918, 0.05], [0.062, 0.892, 0.105]), n: 8, radial: 6, side: Xax, w: [[0, 0.004], [0.5, 0.012], [1, 0.003]], d: [[0, 0.004], [0.5, 0.009], [1, 0.003]], surf: 'gold' });
  return join([
    part(lathe([[0, 0], [0.43, 0], [0.43, 0.045], [0.385, 0.06], [0.385, 0.105], [0, 0.105]], 8, 0.008).rotateY(PI / 8), 'granite'),
    part(new THREE.TorusGeometry(0.372, 0.009, 4, 40), 'goldD', M(0, 0.107, 0, PI / 2)),
    coil, join([cobraBody(64, 32, 'granite', 3), both(eye), both(brow), both(fang)]).applyMatrix4(M(0, -0.012, 0, 0, 0, 0, 1.2, 1.13, 1.2)),
  ]);
}

// ---------------------------------------------------------------- target: winged sun
export function target() {
  const out = [], tint = ['lapis', 'turq', 'carn'], d = PI / 180, N = 9;
  const feather = (len, w, th) => {
    const s = new THREE.Shape(); s.moveTo(0, -w * 0.55); s.lineTo(len * 0.72, -w); s.quadraticCurveTo(len, -w * 0.8, len, 0); s.quadraticCurveTo(len * 0.96, w, len * 0.7, w); s.lineTo(0, w * 0.55); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 3 }).translate(0, 0, -th / 2);
  };
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), phi = (-84 + k * 84) * d, dir = (4 + 78 * k ** 0.9) * d, len = 0.142 + 0.145 * sin(PI * (0.12 + 0.72 * k)), z = i % 2 ? 0.007 : -0.007;
    const at = M(cos(phi) * 0.236, BEAM_Y + sin(phi) * 0.236, z, 0, 0, dir);
    out.push(both(part(feather(len, 0.026, 0.018), 'gold', at)));
    out.push(both(part(feather(len * 0.83, 0.0165, 0.032), tint[i % 3], at.clone().multiply(M(len * 0.09, 0, 0)))));
  }
  const ur = cobraBody(30, 14, 'gold', 0).applyMatrix4(M(0, 0.222, 0.155, -0.12, 0, 0, 0.25, 0.25, 0.3)); // small uraeus below the disc
  const disc = part(new THREE.SphereGeometry(1, 36, 14), 'bronze', M(0, BEAM_Y, 0, 0, 0, 0, 0.226, 0.226, 0.066), { lit: 1, rel: 2 });
  const p = disc.attributes.position, u = disc.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 0.46 + 0.5, (p.getY(i) - BEAM_Y) / 0.46 + 0.5);
  const body = join([out, disc, part(new THREE.TorusGeometry(0.232, 0.021, 8, 44), 'gold', M(0, BEAM_Y, 0, 0, 0, 0, 1, 1, 1.5), { lit: 0.8 })]);
  body.applyMatrix4(M(0, BEAM_Y, 0, -0.2, 0, 0, 1.22, 1.22, 1.1).multiply(M(0, -BEAM_Y, 0))); // lean back toward the high camera, pivot at beam height
  return join([
    body, ur,
    part(lathe([[0, 0], [0.34, 0], [0.34, 0.045], [0.265, 0.045], [0.24, 0.17], [0.243, 0.185], [0.275, 0.225], [0.275, 0.25], [0, 0.25]], 4, 0.006), 'lime', null, { rel: 1 }),
    part(new THREE.BoxGeometry(0.5, 0.014, 0.5), 'gold', M(0, 0.183, 0)),
    part(lathe([[0, 0.245], [0.13, 0.245], [0.12, 0.27], [0.055, 0.29], [0.045, 0.34], [0.09, 0.39], [0, 0.40]], 16, 0.005), 'gold', M(0, 0, 0, 0, 0, 0, 1, 1, 0.75)),
  ]);
}

// ---------------------------------------------------------------- source: lotus and lens on a solar barque. Local +X = beam
export function source() {
  const out = [], d = PI / 180;
  out.push(part(lathe([[0, 0], [0.475, 0], [0.475, 0.045], [0.42, 0.045], [0.40, 0.13], [0.43, 0.165], [0, 0.165]], 8, 0.007).rotateY(PI / 8), 'basalt')); // dark, because the sun shaft falls on it
  out.push(part(new THREE.TorusGeometry(0.442, 0.010, 4, 8), 'gold', M(0, 0.05, 0, PI / 2, 0, PI / 8)));
  out.push(part(new THREE.TorusGeometry(0.4, 0.011, 6, 48), 'gold', M(0, 0.166, 0, PI / 2)));
  out.push(sweep({ curve: crv([-0.44, 0.52, 0], [-0.445, 0.44, 0], [-0.36, 0.32, 0], [-0.18, 0.245, 0], [0, 0.225, 0], [0.18, 0.245, 0], [0.36, 0.31, 0], [0.46, 0.41, 0], [0.485, 0.485, 0]), n: 52, radial: 14, side: Zax,
    w: [[0, 0.022], [0.12, 0.03], [0.5, 0.17], [0.88, 0.03], [1, 0.022]], d: [[0, 0.02], [0.15, 0.03], [0.5, 0.062], [0.85, 0.03], [1, 0.02]], surf: 'goldD',
    paint: (t, c, s) => t > 0.16 && t < 0.84 && abs(s) < 0.45 ? { surf: (t * 26) % 1 < 0.75 ? ((t * 26) % 2 < 1 ? 'lapis' : 'turq') : 'goldD' } : null }));
  for (const [x, y, r] of [[-0.44, 0.515, 0.12], [0.487, 0.48, -0.25]]) out.push(part(lathe([[0, -0.01], [0.02, 0], [0.026, 0.02], [0.05, 0.05], [0, 0.058]], 16, 0.003), 'gold', M(x, y, 0, 0, 0, r)));
  // lotus holding the lens, open on the beam side
  for (let i = 0; i < 10; i++) {
    const a = (36 + i * 32) * d, inner = i % 2; if (cos(a) > 0.82) continue;
    const r = inner ? 0.9 : 1.1;
    out.push(sweep({ curve: crv([0.03, 0.29, 0], [0.13 * r, 0.36, 0], [0.205 * r, 0.5, 0], [0.225 * r, 0.62, 0], [0.275 * r, inner ? 0.69 : 0.735, 0]), n: 12, radial: 8, side: Zax,
      w: [[0, 0.02], [0.55, 0.062], [0.8, 0.045], [1, 0]], d: [[0, 0.012], [0.5, 0.010], [1, 0.002]], surf: inner ? 'turq' : 'gold', paint: (t, c) => abs(c) > 0.8 ? { surf: 'gold' } : null }).applyMatrix4(M(0, 0, 0, 0, -a, 0)));
  }
  out.push(part(new THREE.SphereGeometry(0.135, 22, 14), 'glass', M(0, BEAM_Y, 0), { lit: 1 }));
  // the muzzle: three shrinking rings
  for (const [x, r] of [[0.17, 0.125], [0.255, 0.1], [0.335, 0.078]]) out.push(part(new THREE.TorusGeometry(r, 0.0135, 6, 26), 'gold', M(x, BEAM_Y, 0, 0, PI / 2)));
  for (let i = 0; i < 3; i++) { const a = PI / 2 + i * PI * 2 / 3, y = sin(a), z = cos(a);
    out.push(sweep({ curve: crv([0.10, BEAM_Y + y * 0.135, z * 0.135], [0.23, BEAM_Y + y * 0.108, z * 0.108], [0.335, BEAM_Y + y * 0.078, z * 0.078]), n: 4, radial: 6, side: Yax, w: 0.009, d: 0.009, surf: 'gold' })); }
  return join(out);
}

// ---------------------------------------------------------------- broken columns
export function pillar(v) {
  const R = 0.315, H = [0.98, 0.8, 0.9][v], lobes = [16, 8, 16][v], seg = 48, rings = 15, capR = 8, pos = [], uv = [], idx = [], relA = [];
  const h3 = (x, z) => sin(x * 9.1 + v * 7) * 0.45 + sin(z * 12.7 - x * 5 + v * 3) * 0.35 + sin((x + z) * 27 + v) * 0.2;
  // the break: a few intersecting fracture planes, a little roughness on top
  const cut = [[[0.5, 0.2, 0.02], [-0.35, 0.55, 0.05], [0.1, -0.9, 0.11]], [[-0.6, 0.3, 0.03], [0.4, 0.5, 0.06], [0.7, -0.6, 0.13]], [[0.15, -0.55, 0.02], [-0.8, 0.1, 0.10], [0.5, 0.45, 0.05]]][v];
  const top = (x, z) => H + Math.min(...cut.map(([a, b, c]) => (a * x + b * z) * 0.42 + c * 0.6)) + h3(x, z) * 0.010;
  const rad = a => R * (v === 1 ? 0.87 + 0.13 * sqrt(abs(cos(a * lobes / 2))) : 0.93 + 0.07 * sqrt(abs(sin(a * lobes / 2))));
  const push = (x, y, z, u, w, r) => { pos.push(x, y, z); uv.push(u, w); relA.push(r); };
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
    const a = j / seg * 2 * PI, k = i / rings, r0 = rad(a), T = top(cos(a) * r0, sin(a) * r0);
    const band = k > 0.36 && k < 0.66, r = (band ? R * 1.012 : r0) * (1 - 0.05 * k) * (i === rings ? 0.975 : 1);
    push(cos(a) * r, 0.1 + (T - 0.1) * k, sin(a) * r, j / seg, (k - 0.36) / 0.3, band ? 1 : 0);
  }
  const s = seg + 1;
  const quads = (o, n) => { for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const q = o + i * s + j; idx.push(q, q + s, q + 1, q + 1, q + s, q + s + 1); } };
  quads(0, rings);
  const c0 = pos.length / 3;
  for (let i = 0; i <= capR; i++) for (let j = 0; j <= seg; j++) {
    const a = j / seg * 2 * PI, r = rad(a) * 0.95 * 0.975 * (1 - i / capR), x = cos(a) * r, z = sin(a) * r;
    push(x, i ? top(x, z) + 0.004 : top(cos(a) * rad(a), sin(a) * rad(a)), z, 0, 0, 0);
  }
  quads(c0, capR);
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aRel', new THREE.Float32BufferAttribute(relA, 1));
  g.setIndex(idx); const rel = g.toNonIndexed().attributes.aRel;
  g.deleteAttribute('aRel');
  const shaft = part(toCreasedNormals(g, 0.45), 'column'); shaft.setAttribute('aRel', rel);
  const out = [part(lathe([[0, 0], [0.43, 0], [0.43, 0.075], [0.385, 0.105], [0, 0.105]], 36, 0.01), 'limeD'), shaft];
  for (let i = 0; i < 4; i++) { const a = v * 1.7 + i * 1.9, r = 0.4 + 0.03 * (i % 2), q = 0.045 + 0.02 * ((i * 7 + v) % 3);
    out.push(part(new THREE.IcosahedronGeometry(q, 0), i % 2 ? 'column' : 'limeD', M(cos(a) * r, q * 0.5 + (r < 0.42 ? 0.1 : 0.05), sin(a) * r, a, a * 2, 0, 1, 0.7, 1.2))); }
  return join(out);
}
