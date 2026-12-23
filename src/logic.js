// Beam tracer and solver. Pure JS, no rendering.
// Directions are floats in units of 45deg and mirror settings in units of 22.5deg, so a reflection is just
// `out = r - in`: exact for integers, no trigonometric drift.

export const MIRROR_HALF = 0.42;
export const RADIUS = { source: 0.36, target: 0.3, cobra: 0.3, pillar: 0.42 };
const MAX_SEGMENTS = 64;
const EPS = 1e-6;

const mod8 = (v) => ((v % 8) + 8) % 8;
const turnable = (it) => it.type === 'mirror' || it.type === 'splitter';
const D = Math.SQRT1_2;
const COS = [1, D, 0, -D, -1, -D, 0, D];
const cos8 = (a) => (Number.isInteger(a) ? COS[mod8(a)] : Math.cos((a * Math.PI) / 4));
const sin8 = (a) => (Number.isInteger(a) ? COS[mod8(a - 2)] : Math.sin((a * Math.PI) / 4));

/** `open` (solver only): ids whose setting is still undecided; the beam is not followed past them. */
function cast(level, rot, open) {
  const segments = [], lit = new Set(), cobras = new Set();
  const { items, w, h } = level;
  const src = items.find((it) => it.type === 'source');
  // Breadth-first, so if the cap ever bites it drops the deepest beams.
  const queue = [{ x: src.x, y: src.y, a: src.dir, from: src, depth: 0 }];

  for (let q = 0; q < queue.length && segments.length < MAX_SEGMENTS; q++) {
    const { x, y, a, from, depth } = queue[q];
    const dx = cos8(a), dy = sin8(a);

    // Wall: one cell beyond the outermost cell centres.
    let best = Math.min(
      dx > EPS ? (w - x) / dx : dx < -EPS ? (-1 - x) / dx : Infinity,
      dy > EPS ? (h - y) / dy : dy < -EPS ? (-1 - y) / dy : Infinity,
    );
    let hit = null;

    for (const it of items) {
      if (it === from) continue; // a straight ray cannot meet the piece it just left again
      const cx = it.x - x, cy = it.y - y;
      let t;
      if (open?.has(it.id)) {
        // Undecided: reached if the beam crosses its centre, even when the starting setting is edge-on.
        if (Math.abs(cx * dy - cy * dx) > EPS) continue;
        t = cx * dx + cy * dy;
      } else if (turnable(it)) {
        const m = (rot[it.id] ?? it.r) / 2;
        const mx = cos8(m), my = sin8(m);
        const den = dx * my - dy * mx;
        if (Math.abs(den) < EPS) continue; // edge-on: passes
        t = (cx * my - cy * mx) / den;
        if (Math.abs((cx * dy - cy * dx) / den) > MIRROR_HALF) continue;
      } else {
        const along = cx * dx + cy * dy, off = cx * dy - cy * dx, R = RADIUS[it.type];
        if (Math.abs(off) >= R) continue;
        t = along - Math.sqrt(R * R - off * off);
      }
      if (t > EPS && t < best) { best = t; hit = it; }
    }

    let x2 = x + dx * best, y2 = y + dy * best;
    if (hit && turnable(hit) && Math.abs(x2 - hit.x) < EPS && Math.abs(y2 - hit.y) < EPS) { x2 = hit.x; y2 = hit.y; }

    // A beam that retraces an existing segment is a loop: stop.
    if (segments.some((s) => Math.abs(s.x1 - x) < EPS && Math.abs(s.y1 - y) < EPS && Math.abs(s.x2 - x2) < EPS && Math.abs(s.y2 - y2) < EPS)) continue;
    segments.push({ x1: x, y1: y, x2, y2, depth, hit: hit && hit.id });

    if (!hit) continue;
    if (hit.type === 'target') lit.add(hit.id);
    else if (hit.type === 'cobra') cobras.add(hit.id);
    else if (turnable(hit) && !open?.has(hit.id)) {
      if (hit.type === 'splitter') queue.push({ x: x2, y: y2, a, from: hit, depth: depth + 1 });
      queue.push({ x: x2, y: y2, a: mod8((rot[hit.id] ?? hit.r) - a), from: hit, depth: depth + 1 });
    }
  }
  return { segments, lit, cobras };
}

export const trace = (level, rot = {}) => cast(level, rot);

const solvedBy = (level, { lit, cobras }) =>
  !cobras.size && level.items.every((it) => it.type !== 'target' || lit.has(it.id));

export const isSolved = (level, rot) => solvedBy(level, trace(level, rot));

/** Settings of every mirror and splitter, fixed ones included. */
export const startRot = (level) => Object.fromEntries(level.items.filter(turnable).map((it) => [it.id, it.r]));

/** Fewest single steps from `from` (default: the level's start; pass the current settings to get a hint). */
export function solve(level, from = startRot(level)) {
  const start = startRot(level);
  for (const id in start) start[id] = mod8(Math.round(from[id] ?? start[id]));
  const open = new Set(level.items.filter((it) => turnable(it) && !it.fixed).map((it) => it.id));
  // Dijkstra with one bucket per cost; branches only on the first undecided mirror the beam reaches.
  const buckets = [[{ rot: start, open }]];
  for (let moves = 0; moves < buckets.length; moves++) {
    for (const s of buckets[moves] ?? []) {
      const res = cast(level, s.rot, s.open);
      if (res.cobras.size) continue;
      const next = res.segments.find((seg) => s.open.has(seg.hit))?.hit;
      if (!next) {
        if (solvedBy(level, res)) return { moves, rot: s.rot };
        continue;
      }
      const rest = new Set(s.open);
      rest.delete(next);
      for (let k = 0; k < 8; k++) {
        (buckets[moves + Math.min(k, 8 - k)] ??= []).push({ rot: { ...s.rot, [next]: mod8(start[next] + k) }, open: rest });
      }
    }
    buckets[moves] = null;
  }
  return null;
}
