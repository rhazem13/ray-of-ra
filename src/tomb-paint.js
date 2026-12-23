// What is painted where: gate, back wall, side walls, columns, floor, board.
import { Pen, bake } from './tomb-bake.js';
import { pause, rng } from './tomb-kit.js';
import { glyphColumn } from './tomb-glyphs.js';

/** One wing spreading to +x from (x, y) (top inner corner). Longest feathers first. */
function wing(pen, x, y, len, h, { gold, soft, sag = 0.06, fine = 0.011, n0 = 17 } = {}) {
  const rows = [[1, n0, 'L', 'T'], [0.66, n0 - 2, 'R', 'O'], [0.36, n0 - 4, 'T', 'L']];
  pen.box(x, y, 100, false, () => {
    for (const [k, n, c1, c2] of rows) for (let i = n - 1; i >= 0; i--) {
      const t = (i + 0.5) / n, w = (len / n) * 0.62, bx = t * len * 0.93, by = Math.sin(t * Math.PI) * -sag + t * t * sag * 1.5;
      const a = 0.08 + t * 1.12, L = h * k * (1 - 0.42 * t * t) + (k === 1 ? len * 0.07 * t : 0), dx = Math.sin(a), dy = Math.cos(a);
      const P = (u, v) => `${(bx + dx * u + dy * v).toFixed(4)} ${(by + dy * u - dx * v).toFixed(4)}`;
      const d = `M${P(0, -w)}L${P(L * 0.8, -w)}Q${P(L * 1.06, 0)} ${P(L * 0.8, w)}L${P(0, w)}Z`;
      pen.part(d, i % 2 ? c1 : c2, { depth: 120 + i % 2 * 25 });
      pen.part(d, 'G', { sw: fine, depth: 235, soft, gold: gold ? gold(t) : undefined });
    }
    const bar = `M0 0Q${len * 0.5} ${-sag * 2} ${len * 0.95} ${sag * 1.5}`;
    pen.part(bar, 'G', { sw: 0.035, depth: 245, soft, gold: gold ? gold(0.5) : undefined });
  });
}
const disc = (x, y, r) => `M${x - r} ${-y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const inWorld = (pen, fn) => pen.box(0, 0, 100, false, fn);

/** Half gate, x from the centre line. Gold order climbs: threshold, frame, sun, rays, jambs, winged disc. */
export async function gateTexture(px) {
  const pen = new Pen(2.1, 3.5, px / 3.5), r = rng(21);
  // door leaf: dark polished stone with an inlaid sun
  pen.rect(0, 0, 0.95, 2.05, '#33251c', { depth: 200, alpha: 0.86 });
  inWorld(pen, () => {
    const cy = 1.18;
    for (let i = 0; i < 25; i++) { // rays
      const a = -Math.PI / 2 + ((i + 0.5) / 25) * Math.PI, long = i % 2, c = Math.cos(a), s = Math.sin(a), r0 = 0.44;
      const far = Math.min(long ? 2 : 0.66, (0.83 - 0) / Math.max(c, 1e-3), s > 0 ? (1.92 - cy) / s : s < 0 ? (cy - 0.46) / -s : 9);
      const w0 = 0.011, w1 = long ? 0.024 : 0.015, N = 5;
      for (let k = 0; k < N; k++) {
        const u0 = r0 + ((far - r0) * k) / N, u1 = r0 + ((far - r0) * (k + 1.02)) / N, a0 = w0 + (w1 - w0) * (k / N), a1 = w0 + (w1 - w0) * ((k + 1) / N);
        const P = (u, v) => `${c * u - s * v} ${-(cy + s * u + c * v)}`;
        pen.part(`M${P(u0, -a0)}L${P(u1, -a1)}L${P(u1, a1)}L${P(u0, a0)}Z`, 'G', { depth: 110, gold: 0.42 + (k / N) * 0.26 });
      }
    }
    pen.part(disc(0, cy, 0.4), '#120c09', { depth: 120 });
    pen.part(disc(0, cy, 0.385), 'G', { sw: 0.022, depth: 110, gold: 0.34 });
    pen.part(disc(0, cy, 0.33), 'R', { depth: 200 });
    pen.part(disc(0, cy, 0.31), 'G', { sw: 0.03, depth: 160, gold: 0.28 });
    pen.part(disc(0, cy, 0.215), 'G', { sw: 0.014, depth: 160, gold: 0.25 });
    pen.part(disc(0, cy, 0.13), 'G', { depth: 220, gold: 0.2, soft: 0.8 });
  });
  await pause();
  // leaf frame, bottom to top
  for (let k = 0; k < 14; k++) pen.line(0.885, 0.1 + k * 0.133, 0.885, 0.1 + (k + 1) * 0.133, 0.022, 'G', { gold: 0.06 + k * 0.025 });
  pen.line(0.03, 0.1, 0.885, 0.1, 0.022, 'G', { gold: 0.03 }); pen.line(0.03, 1.965, 0.885, 1.965, 0.022, 'G', { gold: 0.44 });
  pen.line(0.03, 0.42, 0.885, 0.42, 0.014, 'G', { gold: 0.1 });
  for (let i = 0; i < 3; i++) pen.glyph(['lotus', 'papyrus', 'lotus'][i], 0.06 + i * 0.275, 0.13, 0.25, { gold: 0.08 + i * 0.02 });
  pen.line(0, 0, 0, 2.05, 0.012, 'K', { depth: 20 });
  await pause();
  // jamb: carved column between gold fillets
  pen.rect(0.95, 0, 0.6, 2.62, '#b98f58', { depth: 200, alpha: 0.35 });
  for (const x of [1.0, 1.45]) for (let k = 0; k < 20; k++) pen.line(x, 0.06 + k * 0.1, x, 0.06 + (k + 1) * 0.1, 0.016, 'G', { gold: 0.1 + k * 0.027 });
  glyphColumn(pen, r, 1.04, 0.06, 0.37, 1.92, { goldAt: (y) => 0.14 + (y / 2) * 0.52, depth: 95, soft: 0.85 });
  await pause();
  // lintel: winged sun
  pen.rect(0, 2.04, 1.55, 0.56, '#173a72', { depth: 190, alpha: 0.75 });
  wing(pen, 0.16, 2.42, 1.42, 0.36, { gold: (t) => 0.74 + t * 0.16, soft: 0.8, n0: 13, fine: 0.012 });
  inWorld(pen, () => {
    pen.part('M0.14 -2.24C0.3 -2.24 0.3 -2.08 0.42 -2.1C0.5 -2.12 0.46 -2.24 0.37 -2.22', 'G', { sw: 0.03, depth: 230, gold: 0.72 }); // uraeus tail
    pen.part(disc(0, 2.33, 0.21), 'G', { depth: 250, gold: 0.7, soft: 0.75 });
    pen.part(disc(0, 2.33, 0.15), 'R', { depth: 235 });
    pen.part(disc(0, 2.33, 0.1), 'G', { depth: 250, gold: 0.7 });
  });
  pen.line(0, 2.065, 1.5, 2.065, 0.018, 'G', { gold: 0.68 }); pen.line(0, 2.575, 1.5, 2.575, 0.018, 'G', { gold: 0.92 });
  await pause();
  // cavetto cornice: palm leaves
  for (let i = 0; i < 15; i++) { const x = i * 0.118; pen.rect(x + 0.01, 2.7, 0.098, 0.46, ['L', 'O', 'T', 'R'][i % 4], { depth: 130, alpha: 0.85 }); }
  pen.rect(0, 3.17, 2.1, 0.14, 'O', { depth: 205, alpha: 0.6 });
  for (let i = 0; i < 12; i++) pen.glyph(i % 2 ? 'sun' : 'ankh', 0.03 + i * 0.145, 3.18, 0.115, { depth: 110 });
  return bake(pen, { stone: [186, 142, 92], wear: 0.36, seed: 2, wrap: false, relief: 6 });
}

const band = (pen, x, w, y, cols, h = 0.05) => cols.forEach((c, i) => pen.rect(x, y + i * h, w, h * 0.86, c, { depth: 175, alpha: 0.85 }));
function kheker(pen, x0, x1, y, s) { for (let x = x0; x < x1 - 0.01; x += s) pen.box(x, y + s * 1.6, s, false, () => { pen.part('M30 160L22 70Q4 34 34 6H66Q96 34 78 70L70 160Z', 'L', { depth: 130 }); pen.part('M40 160L36 70Q28 40 44 14H56Q72 40 64 70L60 160Z', 'O', { depth: 150 }); pen.part('M20 76H80V90H20Z', 'R', { depth: 160 }); }); }
function blocks(pen, r, rowH, wMin, wMax, alpha) { // masonry joints
  for (let y = rowH, row = 0; y < pen.h + rowH; y += rowH, row++) {
    pen.line(0, y, pen.w, y, 0.012, `rgba(40,24,14,${alpha})`, { depth: 150 });
    for (let x = r() * wMax; x < pen.w; x += wMin + r() * (wMax - wMin)) pen.line(x, y - rowH, x, y, 0.012, `rgba(40,24,14,${alpha})`, { depth: 150 });
  }
}

/** Half of the back wall, x from the centre line, 4.5 x 5.5. Everything faces the sun in the middle. */
export async function backTexture(px) {
  const pen = new Pen(4.5, 5.5, px / 5.5), r = rng(9);
  blocks(pen, r, 0.78, 1.0, 1.7, 0.5);
  pen.rect(0, 0, 4.5, 0.5, '#3a241a', { depth: 200, alpha: 0.7 });
  band(pen, 0, 4.5, 0.5, ['R', 'O', 'L', 'O']);
  await pause();
  // text columns behind the guardians
  for (let i = 0; i < 7; i++) { const x = 1.72 + i * 0.385; pen.line(x, 0.76, x, 3.12, 0.014, 'L', { depth: 110 }); glyphColumn(pen, r, x + 0.03, 0.78, 0.335, 2.3); }
  band(pen, 0, 4.5, 3.18, ['O', 'L', 'R', 'O']);
  await pause();
  // great winged scarab lifting the sun
  wing(pen, 0.24, 4.38, 1.42, 0.62, { sag: -0.16, gold: (t) => 0.88 + t * 0.08 });
  inWorld(pen, () => {
    pen.part(disc(0, 4.82, 0.33), 'O', { sw: 0.03, depth: 235, gold: 0.97 }); pen.part(disc(0, 4.82, 0.27), 'R', { depth: 170 }); for (const [q, sw] of [[0.27, 0.02], [0.2, 0.012], [0.13, 0.012]]) pen.part(disc(0, 4.82, q), 'O', { sw, depth: 210, gold: 0.95 }); pen.part(disc(0, 4.82, 0.07), 'O', { depth: 215, gold: 0.94 });
    pen.part('M0 -4.5C0.16 -4.5 0.2 -4.4 0.2 -4.32L0 -4.26Z', 'L', { depth: 120 });
    pen.part('M0 -4.3C0.22 -4.34 0.36 -4.2 0.34 -3.98C0.32 -3.7 0.18 -3.56 0 -3.54Z', 'T', { depth: 110 });
    pen.part('M0 -4.3Q0.2 -4.26 0.32 -4.16M0 -4.3V-3.54M0.09 -4.24V-3.6M0.18 -4.2V-3.66', 'O', { sw: 0.018, depth: 210, gold: 0.93 });
    pen.part('M0.18 -4.36L0.32 -4.5L0.26 -4.68M0.3 -3.78L0.44 -3.68L0.42 -3.5M0.16 -3.56L0.22 -3.44', 'K', { sw: 0.035, depth: 110 });
  });
  pen.glyph('shen', -0.12, 3.4, 0.24);
  await pause();
  // adoration: gods and king come towards the sun
  const row = [['falcon', 'seated', 1.72], ['king', 'offer', 2.62], ['isis', 'stand', 3.28], ['jackal', 'stand', 3.86]];
  for (const [h, p, x] of row) pen.figure(h, p, x, 3.4, 1.4, true);
  for (const [x, y, n] of [[1.62, 4.9, 'ankh'], [2.42, 4.86, 'reeds'], [2.42, 4.66, 'sun'], [3.2, 4.86, 'eye'], [3.72, 4.88, 'falcon'], [4.2, 4.88, 'was']]) pen.glyph(n, x, y, 0.22, { flip: true });
  band(pen, 0, 4.5, 5.18, ['L', 'O']);
  return bake(pen, { stone: [190, 148, 98], wear: 0.46, seed: 12, relief: 6 });
}

/** Side wall: 5.8 long, two bays between columns, 5.8 high. */
export async function sideTexture(px) {
  const pen = new Pen(5.8, 5.8, px / 5.8), r = rng(33);
  blocks(pen, r, 0.8, 1.1, 1.8, 0.5);
  pen.rect(0, 0, 5.8, 0.55, '#3a241a', { depth: 200, alpha: 0.7 });
  for (let i = 0; i < 14; i++) pen.glyph(i % 2 ? 'papyrus' : 'lotus', i * 0.414 + 0.03, 0.08, 0.36, { alpha: 0.7 });
  band(pen, 0, 5.8, 0.56, ['R', 'O', 'L', 'O'], 0.055);
  const bays = [[['king', 'offer'], ['falcon', 'seated']], [['jackal', 'stand'], ['isis', 'stand']]];
  bays.forEach((figs, b) => {
    const x = b * 2.9 + 0.5;
    pen.figure(...figs[0], x + 0.02, 0.84, 1.72, false); pen.figure(...figs[1], x + 1.0, 0.84, 1.72, b === 0);
    for (let i = 0; i < 5; i++) { const gx = x + 0.0 + i * 0.38; pen.line(gx, 3.06, gx, 4.2, 0.014, 'L', { depth: 110 }); glyphColumn(pen, r, gx + 0.03, 3.08, 0.32, 1.12); }
    for (const [dx, n] of [[0.68, 'reeds'], [0.94, 'ankh']]) pen.glyph(n, x + dx, 2.46, 0.24);
  });
  await pause();
  band(pen, 0, 5.8, 2.86, ['O', 'L', 'R']); band(pen, 0, 5.8, 4.28, ['R', 'O', 'L']);
  kheker(pen, 0, 5.8, 4.46, 0.29);
  return bake(pen, { stone: [188, 146, 96], wear: 0.58, seed: 11, relief: 6 });
}

export async function columnTexture(px) {
  const pen = new Pen(1.4, 4.9, px / 4.9), r = rng(4);
  for (let i = 0; i < 7; i++) pen.box(i * 0.2, 0.72, 0.2, false, () => { pen.part('M2 280V120Q50 -10 98 120V280Z', i % 2 ? 'T' : 'L', { depth: 150 }); pen.part('M50 30V280', 'O', { sw: 6, depth: 120 }); });
  band(pen, 0, 1.4, 0.76, ['O', 'R', 'O']);
  for (let i = 0; i < 4; i++) glyphColumn(pen, r, 0.02 + i * 0.35, 1.0, 0.31, 1.0);
  await pause();
  band(pen, 0, 1.4, 2.04, ['L', 'O', 'L']);
  for (let i = 0; i < 2; i++) { const x = 0.12 + i * 0.7; pen.box(x, 3.42, 0.46, false, () => { pen.part('M14 0H86Q100 0 100 18V232Q100 250 86 250H14Q0 250 0 232V18Q0 0 14 0Z', 'O', { depth: 215, alpha: 0.5 }); pen.part('M14 0H86Q100 0 100 18V232Q100 250 86 250H14Q0 250 0 232V18Q0 0 14 0ZM-4 262H104', 'L', { sw: 9, depth: 120 }); }); ['sun', 'scarab', 'ankh'].forEach((n, k) => pen.glyph(n, x + 0.08, 3.08 - k * 0.35, 0.31)); }
  band(pen, 0, 1.4, 3.62, ['R', 'O', 'L', 'O', 'T', 'O', 'R'], 0.05);
  for (let i = 0; i < 7; i++) pen.box(i * 0.2, 4.9, 0.2, false, () => { pen.part('M8 0H92L56 440H44Z', i % 2 ? 'T' : 'L', { depth: 140 }); pen.part('M50 20V440', 'O', { sw: 8, depth: 110 }); pen.part('M0 0L0 220', 'R', { sw: 10, depth: 160 }); });
  return bake(pen, { stone: [196, 154, 102], wear: 0.46, seed: 17, relief: 5 });
}

/** Tileable worn paving, 4.6 x 4.6. */
export async function floorTexture(px) {
  const pen = new Pen(4.6, 4.6, px / 4.6), r = rng(14), rows = 5, rh = 4.6 / rows;
  for (let j = 0; j < rows; j++) {
    const cuts = [0, 1.1 + r() * 0.5, 2.4 + r() * 0.6, 3.6 + r() * 0.3], off = r() * 1.2;
    cuts.forEach((c, i) => {
      const x = c + off, w = (cuts[i + 1] ?? 4.6) - c, v = 60 + r() * 60;
      for (const o of [0, -4.6]) {
        pen.rect(x + o, j * rh, w, rh, `rgb(${v + 40},${v + 12},${v - 20})`, { depth: 185 + r() * 25, alpha: 0.22 });
        pen.line(x + o, j * rh, x + o, (j + 1) * rh, 0.034, '#a8855c', { depth: 125, alpha: 0.6 });
      }
    });
    pen.line(0, j * rh, 4.6, j * rh, 0.036, '#a8855c', { depth: 125, alpha: 0.6 }); if (!j) pen.line(0, 4.6, 4.6, 4.6, 0.036, '#a8855c', { depth: 125, alpha: 0.6 });
  }
  return bake(pen, { stone: [128, 101, 74], vary: 0.24, wear: 0.4, seed: 23, relief: 6, rough: 0.9, grain: 1.3 });
}

export const plainTexture = (px) => bake(new Pen(1, 1, px), { stone: [226, 214, 200], vary: 0.3, wear: 0.4, seed: 31, relief: 4 });

/** The inlaid game board. Cells read by joint, tone and a small bronze stud where four cells meet. */
export async function boardTexture(w, h, m, px) {
  const W = w + 2 * m, H = h + 2 * m, pen = new Pen(W, H, px / Math.max(W, H)), r = rng(w * 13 + h);
  pen.rect(0, 0, W, H, '#4a3322', { depth: 200, alpha: 0.55 });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = 27 + r() * 13 + ((x + y) % 2) * 6, X = m + x, Y = m + y;
    pen.rect(X, Y, 1, 1, '#8d6a43', { depth: 95, alpha: 0.75 });
    pen.box(X + 0.022, Y + 0.978, 0.956, false, () => {
      pen.part('M4 0H96Q100 0 100 4V96Q100 100 96 100H4Q0 100 0 96V4Q0 0 4 0Z', `rgb(${v + 15},${v + 5},${v - 2})`, { depth: 190 + r() * 16, alpha: 0.94 });
      pen.part('M15 9H85L91 15V85L85 91H15L9 85V15Z', '#000', { sw: 1, depth: 160, alpha: 0.25 });
    });
  }
  for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) pen.box(m + x, m + y, 0.13, false, () => pen.part('M0 -50Q8 -8 50 0Q8 8 0 50Q-8 8 -50 0Q-8 -8 0 -50Z', 'G', { depth: 225, gold: 1 }));
  await pause();
  // border: bronze, lapis band with gold lozenges, bronze
  const ring = (o, sw, col, opt) => { const a = m - o; pen.box(0, 0, 100, false, () => pen.part(`M${a} ${-a}H${W - a}V${-(H - a)}H${a}Z`, col, { sw, ...opt })); };
  ring(0.17, 0.2, '#122f63', { depth: 150 }); ring(0.05, 0.022, 'G', { depth: 220, gold: 1 }); ring(0.29, 0.022, 'G', { depth: 220, gold: 1 });
  const loz = (x, y, i) => pen.box(x, y, 0.13, false, () => (i % 3 ? pen.part('M0 -22L22 0L0 22L-22 0Z', 'G', { depth: 200, gold: 1 }) : pen.part('M-40 0A40 40 0 1 0 40 0A40 40 0 1 0 -40 0ZM-18 0A18 18 0 1 0 18 0A18 18 0 1 0 -18 0Z', 'G', { depth: 200, gold: 1 })));
  for (let i = 0; i <= w * 3; i++) { loz(m + i / 3, m - 0.17, i); loz(m + i / 3, H - m + 0.17, i); }
  for (let i = 0; i <= h * 3; i++) { loz(m - 0.17, m + i / 3, i); loz(W - m + 0.17, m + i / 3, i); }
  return bake(pen, { stone: [50, 40, 33], vary: 0.14, wear: 0.1, seed: 3, relief: 4, rough: 0.8, grain: 0.6, goldRough: 0.36, goldColor: [150, 96, 38], wrap: false });
}
