// Board pieces and the light beam. See CONTRACT.md for the interface.
import * as THREE from 'three';
import * as Mat from './props-mat.js';
import { BEAM_Y } from './tomb-kit.js';
import { work } from './tomb-pool.js';
import { nothing, prefilter } from './tomb-warm.js';

export { BEAM_Y };
const CAP = 49, SEG = 64, STEP = Math.PI / 8, NEVER = 1e6;

const THEMES = { // core and halo are HDR; hit = sparkle where the beam strikes; lamp = point light; ambD/S tint the ambient
  dawn:  { core: [2.7, 1.55, 0.85], halo: [0.62, 0.18, 0.065], hit: [1.5, 0.62, 0.26], lamp: [1, 0.56, 0.32], ambD: [0.90, 0.72, 0.70], ambS: [1, 0.92, 0.88] },
  noon:  { core: [2.8, 1.85, 0.75], halo: [0.62, 0.235, 0.032], hit: [1.5, 0.80, 0.24], lamp: [1, 0.70, 0.36], ambD: [0.95, 0.85, 0.72], ambS: [1, 1, 1] },
  dusk:  { core: [2.8, 1.25, 0.34], halo: [0.68, 0.17, 0.025], hit: [1.6, 0.52, 0.11], lamp: [1, 0.46, 0.16], ambD: [0.85, 0.58, 0.50], ambS: [1, 0.84, 0.70] },
  night: { core: [1.35, 1.8, 2.6],  halo: [0.10, 0.20, 0.50],  hit: [1.4, 0.80, 0.27], lamp: [0.5, 0.68, 1],    ambD: [0.30, 0.42, 0.80], ambS: [0.62, 0.74, 1.05] },
};

/** Returns at once; shapes and maps are baked in workers and are all in place when `ready` resolves. */
export function createProps(_THREE, { quality = 'high', renderer } = {}) {
  const low = quality === 'low', group = new THREE.Group(), pickables = [], trash = [];
  group.name = 'props';
  const own = o => (trash.push(o), o);
  const pending = [], wait = p => (pending.push(p), p);
  const relief = own(new THREE.DataTexture(null, 1, 1, THREE.RedFormat)); // height of the carving, white = carved
  relief.magFilter = THREE.LinearFilter; relief.minFilter = THREE.LinearMipmapLinearFilter; relief.generateMipmaps = true; relief.wrapS = THREE.RepeatWrapping; relief.anisotropy = 8;
  const sky = own(new THREE.DataTexture(null, 512, 256, THREE.RGBAFormat, THREE.HalfFloatType)); // what the metal mirrors
  sky.mapping = THREE.EquirectangularReflectionMapping; sky.minFilter = sky.magFilter = THREE.LinearFilter;
  const painted = wait(work('sky', 'env').then(r => { sky.image = { data: r.data, width: r.W, height: r.H }; sky.needsUpdate = true; }));
  const env = renderer && prefilter(renderer, sky, painted); if (env) { own(env.target); wait(env.done); } // without a renderer three converts it on first use
  wait(work('sky', 'relief', low).then(r => { relief.image = { data: r.data, width: r.W, height: r.H }; relief.needsUpdate = true; }));
  const u = { uTime: { value: 0 }, uReveal: { value: NEVER }, uPulse: { value: -99 }, uSpill: { value: 2.6 }, uCore: { value: new THREE.Color() }, uHalo: { value: new THREE.Color() } };
  const shared = { env: env ? env.target.texture : sky, relief: { value: relief }, uTime: u.uTime, uHeat: { value: new THREE.Color() }, uAmbD: { value: new THREE.Color() }, uAmbS: { value: new THREE.Color() }, low };

  // ---- instanced pieces: every item writes its transform and its fx into the slots it owns
  const matStone = own(Mat.pieceMaterial(shared, { lit: [0, 0, 0] }));
  const matSun = own(Mat.pieceMaterial(shared, { lit: [1.05, 0.37, 0.035], idle: 0.3, dull: 1 }));
  const matCobra = own(Mat.pieceMaterial(shared, { lit: [1.5, 0.008, 0.003], idle: 0.6, cobra: true }));
  // the room's sun shaft lands right on the source: take most of it off, or lens and barque burn out
  const matSource = own(Mat.pieceMaterial(shared, { lit: [0.62, 0.27, 0.055], shade: 0.22 }));
  const matCrystal = own(Mat.crystalMaterial(shared));
  const pools = {}, empty = own(nothing());
  function pool(name, shape, mat, { cap = CAP, order = 0, shadow = true } = {}) {
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const mesh = own(new THREE.InstancedMesh(empty, mat, cap));
    const take = geo => { own(geo).setAttribute('iFx', fx); mesh.geometry = geo; };
    if (shape.isBufferGeometry) take(shape);
    else wait(work('piece', ...shape).then(r => { const g = new THREE.BufferGeometry(); for (const k in r.attrs) g.setAttribute(k, new THREE.BufferAttribute(...r.attrs[k])); take(g); }));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = shadow; mesh.renderOrder = order; mesh.count = 0; mesh.visible = false; mesh.name = name;
    group.add(mesh);
    return pools[name] = { mesh, fx: fx.array, fxAttr: fx, m: mesh.instanceMatrix.array };
  }
  const disc = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  pool('contact', disc, own(Mat.contactMaterial()), { shadow: false, order: 0.9 }); // under the pool of light (order 1): with equal orders the depth sort decided, and it differed per level
  pool('turntable', ['turntable'], matStone); pool('mirror', ['mirrorRotor'], matStone);
  pool('fixedBase', ['fixedBase'], matStone); pool('fixedMirror', ['fixedRotor'], matStone);
  pool('splitter', ['splitterMount', true], matStone); pool('fixedSplitter', ['splitterMount', false], matStone);
  pool('crystal', ['crystal'], matCrystal, { shadow: false, order: 5.5 });
  pool('target', ['target'], matSun); pool('cobra', ['cobra'], matCobra); pool('source', ['source'], matSource, { cap: 2 });
  for (let v = 0; v < 3; v++) pool('pillar' + v, ['pillar', v], matStone);
  const PARTS = { // [pool, turns with the item]
    mirror: [['turntable', 0], ['mirror', 1]], fixedMirror: [['fixedBase', 0], ['fixedMirror', 1]],
    splitter: [['turntable', 0], ['splitter', 1], ['crystal', 1]], fixedSplitter: [['fixedBase', 0], ['fixedSplitter', 1], ['crystal', 1]],
    target: [['target', 1]], cobra: [['cobra', 1]], source: [['source', 1]], pillar0: [['pillar0', 1]], pillar1: [['pillar1', 1]], pillar2: [['pillar2', 1]],
  };

  // ---- beam, floor light, glows, sparks: fixed buffers
  const attr = (n, z = 4) => new THREE.InstancedBufferAttribute(new Float32Array(n * z), z).setUsage(THREE.DynamicDrawUsage);
  function quads(mat, attrs, x0, order) {
    const g = own(new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, -1, 0, 1, -1, 0, 1, 1, 0, x0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k in attrs) g.setAttribute(k, attrs[k]);
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, own(mat)); m.frustumCulled = false; m.renderOrder = order; group.add(m); return g;
  }
  const iA = attr(SEG), iB = attr(SEG), iE = attr(SEG), spill = Mat.spillMaterial(u); spill.side = THREE.DoubleSide;
  const gSpill = quads(spill, { iA, iB }, 0, 2), gBeam = quads(Mat.beamMaterial(u), { iA, iB, iE }, 0, 5);
  const NG = SEG + CAP + 1, iP = attr(NG), iC = attr(NG), iN = attr(NG), gGlow = quads(Mat.glowMaterial(u), { iP, iC, iN }, -1, 6);
  const NS = low ? 120 : 320, iS = attr(NS), iV = attr(NS), iK = attr(NS), gSpark = quads(Mat.sparkMaterial(u), { iS, iV, iC: iK }, -1, 7);
  iS.array.fill(-NEVER); iV.array.fill(1); gSpark.instanceCount = NS;
  let sparkAt = 0;
  function spark(x, y, z, speed, up, life, size, r, g, b, now) {
    const o = sparkAt * 4, a = Math.random() * Math.PI * 2, s = speed * (0.35 + Math.random() * 0.65); sparkAt = (sparkAt + 1) % NS;
    const S = iS.array, V = iV.array, K = iK.array;
    S[o] = x; S[o + 1] = y; S[o + 2] = z; S[o + 3] = now;
    V[o] = Math.cos(a) * s; V[o + 1] = up * (0.2 + Math.random() * 0.8); V[o + 2] = Math.sin(a) * s; V[o + 3] = life * (0.55 + Math.random() * 0.45);
    K[o] = r; K[o + 1] = g; K[o + 2] = b; K[o + 3] = size * (0.6 + Math.random() * 0.7);
    iS.needsUpdate = iV.needsUpdate = iK.needsUpdate = true;
  }

  const lampA = own(new THREE.PointLight(0xffffff, 0, 5, 1.7)), lampB = own(new THREE.PointLight(0xffffff, 0, 5, 1.7));
  group.add(lampA, lampB);

  const pickGeo = own(new THREE.BoxGeometry(0.98, 0.95, 0.98).translate(0, 0.475, 0)), pickMat = own(new THREE.MeshBasicMaterial());

  // ---- state
  let items = [], byId = new Map(), src = null, theme = THEMES.noon, ox = 0, oz = 0, time = 0;
  let nSeg = 0, maxD = 0, reveal = NEVER, armed = false, party = -1, partyShots = 0, lastLit = null, hovered = null;
  const segHit = new Array(SEG).fill(null);
  const seen = new Float32Array(SEG); // distance at which each segment ends

  function setTheme(name) {
    theme = THEMES[name] || THEMES.noon;
    u.uCore.value.setRGB(...theme.core); u.uHalo.value.setRGB(...theme.halo);
    shared.uHeat.value.setRGB(...theme.hit); shared.uAmbD.value.setRGB(...theme.ambD); shared.uAmbS.value.setRGB(...theme.ambS);
    lampA.color.setRGB(...theme.lamp); lampB.color.setRGB(1, 0.62, 0.26);
  }

  function setLevel(level) {
    ox = -(level.w - 1) / 2; oz = -(level.h - 1) / 2;
    for (const p of pickables) group.remove(p);
    pickables.length = 0; items = []; byId = new Map(); src = null; lastLit = null; hovered = null; party = -1; nSeg = 0; u.uPulse.value = -99;
    for (const k in pools) pools[k].mesh.count = 0;
    let nP = 0;
    level.items.forEach((d, i) => {
      const turns = d.type === 'mirror' || d.type === 'splitter';
      const kind = d.type === 'pillar' ? 'pillar' + nP++ % 3 : d.fixed ? 'fixed' + d.type[0].toUpperCase() + d.type.slice(1) : d.type;
      const it = { id: d.id, type: d.type, x: d.x + ox, z: d.y + oz, a: turns ? d.r * STEP : d.type === 'source' ? d.dir * Math.PI / 4 : d.type === 'pillar' ? i * 2.4 : 0,
        seed: (i * 0.37) % 1, hit: false, heat: 0, hoverOn: false, hover: 0, want: false, lit: false, glow: 0, since: 0, slots: [] };
      for (const [name, rot] of [['contact', 0], ...PARTS[kind]]) { const p = pools[name]; it.slots.push({ p, i: p.mesh.count++, rot }); }
      items.push(it); byId.set(d.id, it);
      if (d.type === 'source') src = it;
      if (turns && !d.fixed) { const m = new THREE.Mesh(pickGeo, pickMat); m.visible = false; m.position.set(it.x, 0, it.z); m.userData.itemId = d.id; m.updateMatrixWorld(); group.add(m); pickables.push(m); }
    });
    for (const k in pools) pools[k].mesh.visible = pools[k].mesh.count > 0;
    setTheme(level.theme);
    if (src) lampA.position.set(src.x + Math.cos(src.a) * 0.9, 0.95, src.z + Math.sin(src.a) * 0.9);
    lampB.intensity = 0; reveal = 0; armed = true; // the next beam travels out from the source
    writeInstances();
  }

  const setRot = (id, r) => { const it = byId.get(id); if (it) it.a = r * STEP; };
  function setHover(id) { if (hovered) hovered.hoverOn = false; hovered = byId.get(id) || null; if (hovered) hovered.hoverOn = true; }
  function setState({ lit, cobras }) { for (const it of items) it.want = it.type === 'target' ? lit.has(it.id) : it.type === 'cobra' ? cobras.has(it.id) : false; }

  function setBeam(segments) {
    const A = iA.array, B = iB.array, N = iN.array, E = iE.array;
    nSeg = Math.min(segments.length, SEG); maxD = 0;
    for (let i = 0; i < nSeg; i++) {
      const s = segments[i], o = i * 4, hit = s.hit == null ? null : byId.get(s.hit) || null;
      let x1 = s.x1 + ox, z1 = s.y1 + oz, x2 = s.x2 + ox, z2 = s.y2 + oz;
      let start = 0; E[o] = E[o + 1] = E[o + 2] = E[o + 3] = 0;
      for (let j = 0; j < i; j++) if (Math.abs(segments[j].x2 - s.x1) + Math.abs(segments[j].y2 - s.y1) < 1e-4) { start = seen[j]; E[o] = E[j * 4 + 2]; E[o + 1] = E[j * 4 + 3]; break; } // parents come first
      let len = Math.hypot(x2 - x1, z2 - z1) || 1e-4; const dx = (x2 - x1) / len, dz = (z2 - z1) / len;
      if (hit && (hit.type === 'target' || hit.type === 'cobra')) { // the tracer stops at the piece's circle; run on into the statue itself
        const k = Math.max(0, (hit.x - x2) * dx + (hit.z - z2) * dz); x2 += dx * k; z2 += dz * k; len += k;
      }
      if (i === 0) { x1 += dx * 0.15; z1 += dz * 0.15; len -= 0.15; } // leave from the front of the lens, so the lens keeps its shape
      A[o] = x1; A[o + 1] = z1; A[o + 2] = x2; A[o + 3] = z2;
      B[o] = start; B[o + 1] = len; B[o + 2] = i * 3.7 + 0.05; // off the integers, the shader floors it
      B[o + 3] = hit?.type === 'target' ? 2 : 1;
      seen[i] = start + len; segHit[i] = hit; if (seen[i] > maxD) maxD = seen[i];
      // side of the mirror that is struck, so a hit on the far side hides behind the disc
      let nx = -dx, nz = -dz;
      if (hit && hit.type === 'mirror') { nx = -Math.sin(hit.a); nz = Math.cos(hit.a); if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; } E[o + 2] = nx; E[o + 3] = nz; }
      const free = !hit || hit.type === 'mirror' ? 1 : 0;
      N[o] = nx * free; N[o + 1] = 0; N[o + 2] = nz * free; N[o + 3] = i * 1.3;
    }
    iA.needsUpdate = iB.needsUpdate = iE.needsUpdate = true; gBeam.instanceCount = gSpill.instanceCount = nSeg;
    if (armed && nSeg) { armed = false; reveal = 0.05; }
  }

  function celebrate() { party = 0; partyShots = 0; }

  function writeInstances() {
    for (const it of items) {
      const c = Math.cos(it.a), s = Math.sin(it.a), e = it.hover, lift = 0.045 * e;
      const shake = it.type === 'cobra' && it.lit ? 0.013 * Math.exp(-it.since * 1.6) + 0.0022 : 0;
      const jx = shake * Math.sin(time * 71), jz = shake * Math.cos(time * 57);
      for (const { p, i, rot } of it.slots) {
        const m = p.m, o = i * 16, f = i * 4, cc = rot ? c : 1, ss = rot ? s : 0;
        // local X -> (cos a, 0, sin a): exactly the contract's reflecting line; local Z is the normal
        m[o] = cc; m[o + 2] = ss; m[o + 5] = 1; m[o + 8] = -ss; m[o + 10] = cc; m[o + 15] = 1;
        m[o + 12] = it.x + (rot ? jx : 0); m[o + 13] = rot ? lift : p === pools.contact ? 0.008 : 0; m[o + 14] = it.z + (rot ? jz : 0);
        p.fx[f] = it.heat * (it === src ? 0.2 : it.type === 'cobra' ? 0.3 : 1); p.fx[f + 1] = it.hover; p.fx[f + 2] = it.type === 'source' ? it.heat : it.glow; p.fx[f + 3] = it.seed;
      }
    }
    for (const k in pools) { const p = pools[k]; if (p.mesh.count) { p.mesh.instanceMatrix.needsUpdate = true; p.fxAttr.needsUpdate = true; } }
  }

  let nG = 0;
  function glow(x, y, z, size, r, g, b, kind, seed, from = -1) {
    const o = nG++ * 4, P = iP.array, C = iC.array, N = iN.array;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = size; C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = kind;
    if (from < 0) { N[o] = N[o + 1] = N[o + 2] = 0; N[o + 3] = seed; }
  }

  function update(t, dt) {
    time = t; u.uTime.value = t;
    if (reveal < NEVER && !armed) { reveal += dt * Math.max(maxD, 1) / 0.35; if (reveal > maxD + 0.5) reveal = NEVER; }
    u.uReveal.value = armed ? 0 : reveal;
    const ease = 1 - Math.exp(-dt * 14), th = theme.hit;

    if (party >= 0) {
      party += dt; const k = party / 1.8;
      u.uPulse.value = -1.5 + (maxD + 3) * ((k * 2) % 1.0001);
      const want = Math.min(6, Math.floor(party / 0.28) + 1);
      while (partyShots < want) { partyShots++; for (const it of items) if (it.type === 'target') for (let i = 0; i < (low ? 6 : 14); i++) spark(it.x, BEAM_Y, it.z, 1.7, 2.9, 1.5, 0.085, 5.0, 2.4, 0.6, t); }
      if (k >= 1) { party = -1; u.uPulse.value = -99; }
    }

    for (const it of items) it.hit = it === src && !armed;
    // The first nSeg glow slots mirror the segments one to one, so iN written by setBeam still lines up.
    nG = 0;
    for (let i = 0; i < nSeg; i++) {
      const o = i * 4, h = segHit[i], there = reveal >= seen[i] ? 1 : 0;
      if (h && there) h.hit = true;
      const y = BEAM_Y, kind = h?.type, size = kind === 'mirror' ? 0.5 : kind === 'splitter' ? 0.3 : h ? 0.3 : 0.42;
      const fl = there * (kind === 'target' ? 0 : kind === 'splitter' ? 0.55 : 1) * (0.94 + 0.06 * Math.sin(t * 9 + i * 2));
      const q = kind === 'cobra' ? 0.25 : 1; // poison red where it strikes a cobra
      glow(iA.array[o + 2], y, iA.array[o + 3], size, th[0] * fl, th[1] * fl * q, th[2] * fl * q, 0, 0, i);
    }

    let hot = null;
    for (const it of items) {
      it.heat += ((it.hit ? 1 : 0) - it.heat) * ease;
      it.hover += ((it.hoverOn ? 1 : 0) - it.hover) * ease;
      const on = it.want && (it.hit || reveal === NEVER);
      if (on !== it.lit) {
        it.lit = on; it.since = 0;
        if (on && it.type === 'target') { lastLit = it; for (let i = 0; i < (low ? 8 : 18); i++) spark(it.x, BEAM_Y, it.z, 1.2, 2.1, 1.15, 0.075, 4.5, 2.1, 0.5, t); }
        if (on && it.type === 'cobra') for (let i = 0; i < 10; i++) spark(it.x, BEAM_Y + 0.15, it.z, 1.0, 1.5, 0.8, 0.07, 4.5, 0.35, 0.1, t);
      }
      it.since += dt;
      if (it.type === 'target') { // ignite: flash over, settle, then breathe
        const s = it.since, goal = on ? 1 + 0.9 * Math.exp(-s * 3.2) * Math.min(1, s * 7) + 0.05 * Math.sin(t * 2.6 + it.seed * 20) : 0;
        it.glow += (goal - it.glow) * (1 - Math.exp(-dt * (on ? 11 : 6)));
        const g = it.glow * (party >= 0 ? 1.25 + 0.25 * Math.sin(party * 21) : 1);
        const e = g + 0.13 * (1 - Math.min(g, 1)) * (0.75 + 0.25 * Math.sin(t * 1.7 + it.seed * 20)); // a faint call when unlit
        glow(it.x, BEAM_Y, it.z, 0.76 + 0.14 * g, 1.5 * e, 0.6 * e, 0.13 * e, 1, it.seed * 9);
      } else if (it.type === 'cobra') {
        const goal = on ? 1 + 0.25 * Math.sin(t * 17) * Math.exp(-it.since) : 0;
        it.glow += (goal - it.glow) * (1 - Math.exp(-dt * (on ? 16 : 5)));
        if (it.glow > 0.01) glow(it.x, 0.72, it.z + 0.05, 0.75, 0.8 * it.glow, 0.03 * it.glow, 0.01 * it.glow, 2, it.seed * 9);
      } else if (it === src && it.heat > 0.01) { const c = theme.halo; glow(it.x, BEAM_Y, it.z, 0.55, c[0] * 0.35 * it.heat, c[1] * 0.35 * it.heat, c[2] * 0.35 * it.heat, 3, 0); }
      if (it.lit && (it.type === 'cobra' || !hot)) hot = it.type === 'cobra' ? it : lastLit?.lit ? lastLit : it;
    }
    iP.needsUpdate = iC.needsUpdate = iN.needsUpdate = true; gGlow.instanceCount = nG;

    // two real lights: the source, and the hottest statue
    lampA.intensity = src ? 1.0 * src.heat : 0;
    if (hot) { lampB.position.set(hot.x, 0.95, hot.z + 0.35); if (hot.type === 'cobra') lampB.color.setRGB(1, 0.09, 0.04); else lampB.color.setRGB(1, 0.62, 0.26); }
    lampB.intensity += ((hot ? 1.0 * Math.min(hot.glow, 1.6) : 0) - lampB.intensity) * ease;
    writeInstances();
  }

  setTheme('noon');
  return { group, ready: Promise.all(pending).then(() => {}), textures: [relief], setLevel, setRot, setHover, setState, setBeam, setTheme, celebrate, pickables, update,
    dispose() { group.removeFromParent(); group.clear(); for (const o of trash) o.dispose(); } };
}
