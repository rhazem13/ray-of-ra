import * as THREE from 'three';
import './style.css';
import { createWorld } from './world.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createMusic } from './music.js';
import { FINALE } from './finale-time.js';
import { LEVELS } from './levels.js';
import { trace, isSolved, solve, startRot } from './logic.js';

const canvas = document.getElementById('scene');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const quality = touch || (navigator.hardwareConcurrency || 8) <= 4 ? 'low' : 'high';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mod8 = (r) => ((r % 8) + 8) % 8;
const steps = (a, b) => { const d = mod8(a - b); return Math.min(d, 8 - d); };

// --- saved progress -------------------------------------------------------
const KEY = 'ray-of-ra';
let stars = [];
try { stars = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* storage blocked: play without saving */ }
if (!Array.isArray(stars)) stars = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(stars)); } catch { /* same */ } };
const nextLevel = () => { const i = LEVELS.findIndex((_, n) => !stars[n]); return i < 0 ? 0 : i; };

// --- state ----------------------------------------------------------------
let index = 0, level = LEVELS[0], items = {}, rot = {}, shown = {}, moves = 0, phase = 'title', run = 0;
let lit = 0, danger = 0, beamDirty = false, fresh = true, focused = null, drag = null;
const audio = createAudio(), music = createMusic();
const unlock = () => { audio.unlock(); music.start(); };
const turnable = () => level.items.filter((i) => (i.type === 'mirror' || i.type === 'splitter') && !i.fixed);
const targets = () => level.items.filter((i) => i.type === 'target').length;

const ui = createUI({
  onStart: () => { unlock(); play(nextLevel()); },
  onLevel: (i) => { unlock(); play(i); },
  onReset: () => play(index),
  onNext: () => (index + 1 < LEVELS.length ? play(index + 1) : finale()),
  onEnding: () => { unlock(); finale(); },
  onHint: hint,
  onMute: (m) => { audio.setMuted(m); music.setMuted(m); },
  onLang: () => {},
});
ui.setLevels({ total: LEVELS.length, stars });
ui.setLoading(0);
const world = await createWorld(canvas, { quality, calm, level: LEVELS[nextLevel()], onProgress: (p) => ui.setLoading(p) });
const { tomb, props } = world;

function load(i) {
  leaveEnding();
  index = i; level = LEVELS[i]; run++;
  items = Object.fromEntries(level.items.map((it) => [it.id, it]));
  rot = startRot(level); shown = { ...rot };
  moves = 0; lit = 0; danger = 0; drag = null; focused = null;
  tomb.closeDoor(); tomb.setLevel(level); tomb.setTheme(level.theme); tomb.setCharge(0);
  props.setLevel(level); props.setTheme?.(level.theme);
  for (const id in rot) props.setRot(id, rot[id]);
  props.setHover(null); tomb.setGaze?.(null);
  audio.setTheme(level.theme); music.setTheme(level.theme);
  beamDirty = fresh = true;
}

function play(i) {
  load(i);
  phase = 'play';
  world.frame('play');
  ui.showGame({ index: i, total: LEVELS.length, level, moves: 0, par: level.par });
  ui.setProgress(0, targets());
  ui.setHintAvailable(true);
  if (i === LEVELS.length - 1) prepareFilm();
}

function applyBeam() {
  const r = trace(level, shown);
  props.setBeam(r.segments); props.setState(r);
  if (phase !== 'title' && !fresh) { // a level may open with a disc or a cobra already in the beam: no sound for that
    if (r.lit.size > lit) audio.lit(r.lit.size); else if (r.lit.size < lit) audio.unlit();
    if (r.cobras.size > danger) { audio.cobra(); const c = items[[...r.cobras].at(-1)]; tomb.alert?.(boardX(c), boardZ(c)); }
  }
  if (r.lit.size !== lit || fresh) { tomb.setCharge(r.lit.size / targets()); ui.setProgress(r.lit.size, targets()); }
  lit = r.lit.size; danger = r.cobras.size; fresh = false;
}

/** Commit a snapped setting: count the steps, then check for the win once the mirror has stopped. */
function commit(id, to, from) {
  const n = steps(to, from);
  if (!n) return;
  rot[id] = to; moves += n;
  ui.setMoves(moves); audio.rotate();
}
const turn = (id, by) => { if (phase === 'play') commit(id, rot[id] + by, rot[id]); };

async function win() {
  phase = 'won';
  const mine = run, n = moves <= level.par ? 3 : moves <= level.par + 3 ? 2 : 1;
  stars[index] = Math.max(stars[index] || 0, n); save();
  props.setHover(null); ui.setHintAvailable(false);
  props.celebrate(); audio.win(); music.duck(5, 0.45);
  await wait(1100); if (mine !== run) return;
  world.frame('door'); audio.door();
  await tomb.openDoor(); if (mine !== run) return;
  ui.showWin({ moves, par: level.par, stars: n, last: index === LEVELS.length - 1 });
}

// --- the ending: through the door, out into the desert, the credits ---------
let film = null, ending = null; // film: the built desert scene (a promise); ending: the one that is running
function prepareFilm() {
  film ??= import('./finale.js').then(async ({ createFinale }) => {
    const f = createFinale(THREE, { renderer: world.renderer, quality, calm });
    await f.ready; return f;
  });
  music.preload?.('finale');
  return film;
}
/** The desert starts at full sharpness, whatever the tomb had to fall back to; it lowers its own when it must. */
function fitFilm() {
  const full = Math.min(devicePixelRatio || 1, quality === 'low' ? 1.5 : 2);
  world.renderer.setPixelRatio(full); world.renderer.setSize(innerWidth, innerHeight, false);
  ending.f.setSize(innerWidth, innerHeight, full); ending.sharp = true;
}
async function finale() {
  if (phase !== 'won' || index !== LEVELS.length - 1) { // watched again from the level select: start before an open door
    load(LEVELS.length - 1); Object.assign(rot, solve(level, rot)?.rot); Object.assign(shown, rot); phase = 'won'; world.frame('door', true); tomb.setCharge(1); tomb.openDoor();
  }
  const mine = ++run, f = await prepareFilm();
  if (mine !== run) return;
  phase = 'finale'; world.frame('exit'); music.finale?.(); audio.outside(true);
  const from = performance.now();
  ending = { f, skip: 0, words: ui.finale({ onSkip: skip, onAgain: () => play(0), onLevels: () => { load(0); phase = 'title'; world.frame('title', true); ui.showLevels({ total: LEVELS.length, stars }); } }),
    // the music is the clock, so picture and sound agree after a hidden tab; without it (muted, blocked) plain time
    get t() { return Math.max(this.skip, music.finaleTime?.() ?? (performance.now() - from) / 1000 + this.skip); } };
}
function skip() { if (ending && ending.t < FINALE.rest) { ending.skip = FINALE.rest; music.finale?.(FINALE.rest); } }
function leaveEnding() { audio.outside(false); ending?.words.close(); if (ending?.sharp) world.resize(); ending = null; }

function hint() {
  if (phase !== 'play') return;
  const s = solve(level, rot); if (!s) return;
  const it = turnable().find((i) => steps(s.rot[i.id] ?? rot[i.id], rot[i.id]));
  if (!it) return;
  let d = mod8(s.rot[it.id] - rot[it.id]); if (d > 4) d -= 8;
  focus(it.id); turn(it.id, d);
}

// --- input ----------------------------------------------------------------
const usable = (id) => id && items[id] && id in rot && !items[id].fixed && items[id].type !== 'target';
const boardX = (it) => it.x - (level.w - 1) / 2, boardZ = (it) => it.y - (level.h - 1) / 2;
/** The mirror in hand: it glows, and the two guardians turn to watch it. */
const focus = (id) => { focused = id; props.setHover(id); const it = items[id]; if (it) tomb.setGaze?.(boardX(it), boardZ(it)); else tomb.setGaze?.(null); };
const angleAt = (id, e) => { const p = world.toScreen(level, items[id]); return Math.atan2(e.clientY - p.y, e.clientX - p.x); };

canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (phase !== 'play' || drag || e.button > 2) return;
  const id = world.pick(e.clientX, e.clientY);
  if (!usable(id)) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, last: angleAt(id, e), r: rot[id], from: rot[id], moved: false, back: e.button === 2 };
  focus(id);
});
canvas.addEventListener('pointermove', (e) => {
  world.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  if (!drag) {
    if (e.pointerType === 'mouse') {
      const id = phase === 'play' ? world.pick(e.clientX, e.clientY) : null, ok = usable(id) ? id : null;
      if (ok !== focused) focus(ok);
      canvas.style.cursor = ok ? 'grab' : '';
    }
    return;
  }
  if (e.pointerId !== drag.pointer) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < (e.pointerType === 'mouse' ? 5 : 9)) return;
  if (!drag.moved) { drag.moved = true; drag.last = angleAt(drag.id, e); canvas.style.cursor = 'grabbing'; }
  const p = world.toScreen(level, items[drag.id]), a = angleAt(drag.id, e);
  let d = a - drag.last; d = Math.atan2(Math.sin(d), Math.cos(d));
  drag.last = a;
  if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return; // too close to the pivot to mean anything
  const before = Math.round(drag.r);
  drag.r += d / (Math.PI / 8);
  if (Math.round(drag.r) !== before) audio.rotate();
});
function release(e) {
  if (!drag || e.pointerId !== drag.pointer) return;
  const { id, moved, r, from, back } = drag;
  drag = null; canvas.style.cursor = '';
  if (phase !== 'play') return;
  if (moved) commit(id, Math.round(r), from); else if (e.type === 'pointerup') turn(id, back ? -1 : 1);
  if (e.pointerType !== 'mouse') props.setHover(null);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

addEventListener('keydown', (e) => {
  if (phase !== 'play' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role=dialog]:not([hidden])')) return;
  const list = turnable(), at = list.findIndex((i) => i.id === focused);
  const go = { ArrowRight: 1, ArrowLeft: -1 }[e.key], by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
  if (go) focus(list[(at + go + list.length + (at < 0 && go < 0 ? 1 : 0)) % list.length].id);
  else if (by && at >= 0) turn(focused, by);
  else if (e.code === 'KeyR') play(index);
  else if (e.code === 'KeyH') hint();
  else return;
  e.preventDefault();
});

// --- loop -----------------------------------------------------------------
addEventListener('resize', () => { world.resize(); if (ending?.sharp) fitFilm(); });
let last = performance.now(), stale = false;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(Math.max(0, now - last) / 1000, 0.5); last = now; // the first frame's timestamp can be older than `last`
  let settled = true;
  for (const id in shown) {
    const to = drag?.id === id ? drag.r : rot[id], gap = to - shown[id];
    if (!gap) continue;
    shown[id] = Math.abs(gap) < 0.004 ? to : shown[id] + gap * (1 - Math.exp(-Math.min(dt, 0.1) * (drag?.id === id ? 40 : 15)));
    props.setRot(id, shown[id]);
    beamDirty = true;
    if (shown[id] !== to) settled = false;
  }
  if (!settled) stale = true; else if (stale) { stale = false; tomb.refreshShadows(); } // shadows are static: redraw once a mirror stops
  if (beamDirty) { beamDirty = false; applyBeam(); }
  if (phase === 'play' && settled && !drag && moves && isSolved(level, rot)) win();
  const t = ending ? ending.t : 0;
  if (t < FINALE.white) world.render(now / 1000, Math.min(dt, 0.1), calm); else { if (!ending.sharp) fitFilm(); ending.f.render(t, Math.min(dt, 0.1)); }
  ending?.words.at(t);
}

load(nextLevel());
world.frame('title', true);
ui.setLoading(1);
ui.showTitle();
requestAnimationFrame(tick);

// Hooks for automated play-testing: open with ?test
if (new URLSearchParams(location.search).has('test')) {
  window.__ra = { LEVELS, solve, play, world, finale, FINALE, get t() { return ending?.t; }, screen: (id) => ({ ...world.toScreen(level, items[id]) }), get s() { return { index, moves, phase, lit, rot: { ...rot }, ratio: world.ratio }; } };
}
