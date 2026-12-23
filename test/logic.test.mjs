import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trace, isSolved, solve, startRot } from '../src/logic.js';
import { LEVELS } from '../src/levels.js';

const board = (...items) => ({ w: 7, h: 7, items });
const src = (x, y, dir) => ({ id: 's', type: 'source', x, y, dir });
const at = (id, type, x, y, r) => ({ id, type, x, y, r });

test('mirror sends a beam to every direction the reflection law gives', () => {
  // Beam going right into (3,3); the mirror line at r*22.5deg sends it to r*45deg.
  const wall = { 1: [7, 7], 2: [3, 7], 3: [-1, 7], 5: [-1, -1], 6: [3, -1], 7: [7, -1] };
  for (const [r, [x, y]] of Object.entries(wall)) {
    const { segments } = trace(board(src(0, 3, 0), at('m', 'mirror', 3, 3, +r)));
    assert.equal(segments.length, 2);
    assert.deepEqual([segments[0].x2, segments[0].y2], [3, 3]);
    assert.ok(Math.hypot(segments[1].x2 - x, segments[1].y2 - y) < 1e-9, `r=${r}`);
  }
});

test('edge-on mirror lets the beam pass; face-on sends it back to the source', () => {
  const b = board(src(0, 3, 0), at('m', 'mirror', 3, 3, 0));
  assert.deepEqual(trace(b).segments.map((s) => s.hit), [null]);
  assert.deepEqual(trace(b, { m: 4 }).segments.map((s) => s.hit), ['m', 's']);
});

test('diagonal beam passes between orthogonal neighbours', () => {
  const b = board(src(0, 0, 1), at('a', 'pillar', 2, 1), at('b', 'pillar', 1, 2), at('t', 'target', 3, 3));
  assert.ok(isSolved(b, {}));
});

test('splitter both passes and reflects', () => {
  const b = board(src(0, 3, 0), at('y', 'splitter', 3, 3, 2), at('t1', 'target', 6, 3), at('t2', 'target', 3, 6));
  assert.deepEqual([...trace(b).lit].sort(), ['t1', 't2']);
});

test('a lit cobra spoils an otherwise solved board and stops the beam', () => {
  const b = board(src(0, 3, 0), at('y', 'splitter', 3, 3, 2), at('t', 'target', 6, 3), at('c', 'cobra', 3, 5), at('p', 'pillar', 3, 6));
  const res = trace(b);
  assert.deepEqual([[...res.lit], [...res.cobras]], [['t'], ['c']]);
  assert.ok(!res.segments.some((s) => s.hit === 'p'));
  assert.equal(isSolved(b, {}), false);
  assert.equal(solve(b).moves, 1);
});

test('looping beams end, at snapped and at float settings', () => {
  const b = board(src(0, 0, 0), at('y', 'splitter', 2, 0, 2), at('b', 'mirror', 5, 0, 6), at('c', 'mirror', 5, 3, 2), at('d', 'mirror', 2, 3, 6));
  assert.ok(trace(b).segments.length < 16);
  for (let k = 0; k < 200; k++) assert.ok(trace(b, { y: 2 + k / 997, b: 6 - k / 991, c: 2 + k / 983 }).segments.length <= 64);
});

test('settings next to an integer give nearly the same path', () => {
  for (const level of LEVELS) {
    const { rot } = solve(level);
    const near = Object.fromEntries(Object.entries(rot).map(([id, r]) => [id, r + 1e-4]));
    const a = trace(level, rot).segments;
    const b = trace(level, near).segments;
    for (const s of a) {
      assert.ok(b.some((q) => q.hit === s.hit && Math.hypot(q.x1 - s.x1, q.y1 - s.y1, q.x2 - s.x2, q.y2 - s.y2) < 0.05), `level ${level.id} -> ${s.hit}`);
    }
  }
});

test('solver turns a mirror that starts edge-on to the beam', () => {
  const b = board(src(0, 3, 0), at('m', 'mirror', 3, 3, 0), at('t', 'target', 3, 6));
  assert.deepEqual(solve(b), { moves: 2, rot: { m: 2 } });
});

test('solver agrees with brute force on levels 1 to 6', () => {
  for (const level of LEVELS.slice(0, 6)) {
    const free = level.items.filter((i) => 'r' in i && !i.fixed);
    let best = Infinity;
    for (let code = 0; code < 8 ** free.length; code++) {
      let moves = 0;
      const rot = startRot(level);
      free.forEach((it, n) => {
        const k = Math.floor(code / 8 ** n) % 8;
        rot[it.id] = (it.r + k) % 8;
        moves += Math.min(k, 8 - k);
      });
      if (moves < best && isSolved(level, rot)) best = moves;
    }
    assert.equal(solve(level).moves, best, `level ${level.id}`);
  }
});

for (const level of LEVELS) {
  test(`level ${level.id}: valid board, par proven, not solved at start`, () => {
    const { items, w, h } = level;
    assert.ok(w <= 7 && h <= 7);
    assert.equal(new Set(items.map((i) => `${i.x},${i.y}`)).size, items.length);
    assert.equal(new Set(items.map((i) => i.id)).size, items.length);
    assert.ok(items.every((i) => i.type && i.x >= 0 && i.x < w && i.y >= 0 && i.y < h));
    assert.ok(items.every((i) => !('r' in i) || (Number.isInteger(i.r) && i.r >= 0 && i.r < 8)));
    assert.equal(items.filter((i) => i.type === 'source').length, 1);
    assert.equal(isSolved(level, startRot(level)), false);
    const best = solve(level);
    assert.equal(best.moves, level.par);
    assert.ok(isSolved(level, best.rot));
  });
}
