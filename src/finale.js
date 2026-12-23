// The ending: out of the door into the last of the night, over the land, and the sun over the pyramid. Storyboard in seconds (finale-time.js):
//   white..out   the golden doorway, then nothing but stars
//   out..rise    the gaze climbs into the milky way and turns with it
//   rise..18     down again onto the tomb front, black guardians beside a burning door
//   18..sun      the crane goes up and swings to the river and the pyramids; the sky warms
//   sun..title   the sun looks over the point of the great pyramid; one ray runs over the land into the disc above the door
//   title..      its light spreads from that line over everything; then the morning just breathes
// Everything is a function of t alone. finale-land.js = shapes, -things.js = meshes, -glsl.js = light and air, -post.js = finish.
import * as THREE_NS from 'three';
import { FINALE } from './finale-time.js';
import { NOISE_TILE, RIPPLE_TILE, ROCK_TILE } from './finale-glsl.js';
import * as make from './finale-things.js';
import { createPost } from './finale-post.js';
import { height, JOBS, K, N, onRiver, PYRAMIDS, RUIN, WATER } from './finale-land.js';
import { pause } from './tomb-kit.js';
import { work } from './tomb-pool.js';

const RAD = Math.PI / 180, L = 1080, APEX = [PYRAMIDS[0][0], PYRAMIDS[0][3], PYRAMIDS[0][1]], DISC = [N[0] * 0.9, 14.5, N[1] * 0.9];
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };

// ---------------------------------------------------------------- the light, by the clock: [t, value...] rows, smooth in between
const C = (hex, k = 1) => { const c = new THREE_NS.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
const MOOD = [ // zenith, middle, low, horizon by the sun, horizon away from it, glow, cloud lit, cloud dim, mist | stars, haze, mist depth, cloud cover, cloud height
  [5, C('#050a22', 1), C('#0a1740', 1), C('#142a5e', 1), C('#22407a', 1), C('#0f2150', 1), C('#000000'), C('#24386e', .6), C('#0a1434', .7), C('#0a1436', .6), 1, .00026, .0016, .25, .2],
  [14, C('#060c28', 1), C('#0d1b4a', 1), C('#1d3270', 1), C('#3b4f8c', 1), C('#122455', 1), C('#000000'), C('#34467c', .7), C('#0c1739', .8), C('#101c48', .7), 1, .00030, .0020, .35, .2],
  [18.5, C('#0a1438', 1), C('#1b2b62', 1), C('#544a86', 1), C('#b56f86', 1), C('#1d2c62', 1), C('#d0607a', .15), C('#a8607e', 1), C('#1c2450', 1), C('#2a2a5a', .7), .72, .00036, .0028, .55, .26],
  [22, C('#15235a', 1), C('#3a407f', 1), C('#a0668a', 1), C('#f39a6a', 1.1), C('#3b4a80', 1), C('#ff8a50', .45), C('#f0806a', 1.25), C('#3a3568', 1), C('#54406a', .8), .22, .00042, .0036, .75, .30],
  [25, C('#22346f', 1), C('#54508e', 1), C('#cf7d7c', 1), C('#ffa95a', 1.25), C('#565f92', 1), C('#ff9a48', 1.0), C('#ff9468', 1.5), C('#514470', 1.1), C('#7a5068', .7), .03, .00040, .0036, .85, .30],
  [29, C('#2a427c', 1), C('#6f6698', 1), C('#e59a76', 1), C('#ffb45c', 1.25), C('#6c7098', 1), C('#ffa450', 1.05), C('#ffac74', 1.6), C('#6c5678', 1.15), C('#8a5c58', .6), 0, .00036, .0034, .9, .30],
  [40, C('#2c4f98', 1), C('#8480b4', 1), C('#f2a87c', 1), C('#ffbe6c', 1.15), C('#9484a8', 1), C('#ffac58', .95), C('#ffc48c', 1.45), C('#80697e', 1.15), C('#8c6450', .55), 0, .00033, .0031, .9, .30],
  [72, C('#2e5aa6', 1), C('#8b96c6', 1), C('#f6b288', 1), C('#ffc274', 1.08), C('#a894b2', 1), C('#ffb462', .85), C('#ffcf9c', 1.4), C('#a47e94', 1.15), C('#8c6a54', .5), 0, .00030, .0028, .85, .30],
  [240, C('#3266ae', 1.05), C('#90a6d0', 1.05), C('#f7be94', 1.02), C('#ffca82', 1.04), C('#a8a4c0', 1.05), C('#ffbe74', .8), C('#ffd6a8', 1.35), C('#a88ea0', 1.2), C('#8c705c', .5), 0, .00028, .0026, .8, .30],
];
const LAMP = [ // sun colour, sky light from above, light from below, glow of the horizon on what faces it, door
  [5, 0, 0, 0, .070, .098, .215, .024, .032, .070, .018, .034, .090, 2.1, .76, .18],
  [14, 0, 0, 0, .072, .102, .225, .025, .034, .074, .032, .048, .115, 2.1, .76, .18],
  [18.5, 0, 0, 0, .082, .104, .235, .032, .036, .078, .13, .090, .170, 2.0, .72, .17],
  [22, 0, 0, 0, .092, .104, .225, .044, .040, .070, .29, .150, .175, 1.9, .68, .17],
  [25, 0, 0, 0, .090, .102, .205, .052, .040, .060, .44, .225, .165, 1.7, .62, .16],
  [27, 2.1, .94, .27, .100, .112, .210, .064, .046, .062, .46, .24, .16, 1.7, .62, .16],
  [32, 2.45, 1.22, .43, .115, .128, .222, .084, .058, .068, .36, .21, .16, 1.6, .58, .15],
  [40, 2.60, 1.36, .54, .130, .148, .238, .098, .068, .072, .27, .175, .15, 1.3, .46, .12],
  [70, 2.66, 1.46, .62, .140, .165, .252, .106, .076, .076, .22, .155, .14, 1.1, .38, .10],
  [240, 2.72, 1.62, .80, .150, .182, .268, .116, .088, .084, .17, .13, .13, 1.0, .35, .09],
];
const flat = (rows) => rows.map((r) => Float64Array.from(r.flat()));
/** Smooth (monotone cubic) lookup of a whole row. */
function table(rows) {
  const R = flat(rows), n = R.length, w = R[0].length - 1, M = R.map(() => new Float64Array(w)), out = new Float64Array(w);
  for (let c = 0; c < w; c++) for (let i = 1; i < n - 1; i++) {
    const a = (R[i][c + 1] - R[i - 1][c + 1]) / (R[i][0] - R[i - 1][0]), b = (R[i + 1][c + 1] - R[i][c + 1]) / (R[i + 1][0] - R[i][0]);
    M[i][c] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  return (t) => {
    let i = 0; while (i < n - 2 && t >= R[i + 1][0]) i++;
    const h = R[i + 1][0] - R[i][0], s = clamp((t - R[i][0]) / h), s2 = s * s, s3 = s2 * s;
    for (let c = 0; c < w; c++) out[c] = R[i][c + 1] * (2 * s3 - 3 * s2 + 1) + R[i + 1][c + 1] * (3 * s2 - 2 * s3) + h * (M[i][c] * (s3 - 2 * s2 + s) + M[i + 1][c] * (s3 - s2));
    return out;
  };
}

// ---------------------------------------------------------------- the camera: t, x, y, z, yaw (0 = where the sun comes up, + = right), pitch, field of view
const WIDE = [
  [5, -3.6, 2.2, 1.2, 72, 3, 52],
  [8.6, 5.6, 2.5, -1.7, 67, 14, 52],
  [12, 19, 4.0, 1, 26, 40, 52],
  [15.2, 26, 6.0, 12, -30, 24, 50],
  [18.4, 31, 8.6, 21, -46, 8.5, 47],
  [22, 38, 13, 31, -35, 5.5, 46],
  [25, 45, 16.4, 42, -26, 3.0, 46],
  [28, 47, 17.6, 45, -24, 3.2, 46],
  [34, 47.8, 18.4, 46.4, -23.4, 3.8, 46],
  [44, 48.8, 19.3, 48.0, -23.0, 4.2, 46],
  [58, 49.4, 20.0, 49, -22.8, 4.4, 46],
];
const TALL = [
  [5, -3.6, 2.2, 1.2, 72, 3, 62],
  [8.6, 5.6, 2.5, -1.7, 67, 16, 62],
  [12, 19, 4.0, 1, 26, 42, 62],
  [15.2, 27, 6.4, 14, -30, 26, 62],
  [18.4, 34, 9.5, 26, -50, 10, 62],
  [22, 34.6, 16.8, 42.6, -31, 5.2, 68],
  [25, 31.6, 21.4, 52.4, -16.8, 5.2, 71.4],
  [28, 30.9, 23.0, 55.6, -14.2, 5.8, 72],
  [34, 31.0, 23.8, 56.8, -13.9, 6.6, 72],
  [44, 31.3, 24.5, 57.8, -13.9, 7.0, 72],
  [58, 31.6, 24.9, 58.4, -14.0, 7.2, 72],
];
/** Cubic spline with continuous acceleration, at rest at both ends: no key can be felt. */
function spline(keys) {
  const n = keys.length, w = keys[0].length - 1, T = keys.map((k) => k[0]), D = keys.map(() => new Float64Array(w)), cp = new Float64Array(n), dp = new Float64Array(n);
  for (let c = 1; c <= w; c++) {
    for (let i = 0; i < n; i++) {
      const h0 = i ? T[i] - T[i - 1] : 0, h1 = i < n - 1 ? T[i + 1] - T[i] : 0;
      const a = i ? h0 : 0, d = i < n - 1 ? h1 : 0, b = 2 * (h0 + h1);
      const r = 6 * ((i < n - 1 ? (keys[i + 1][c] - keys[i][c]) / h1 : 0) - (i ? (keys[i][c] - keys[i - 1][c]) / h0 : 0)), m = b - a * (i ? cp[i - 1] : 0);
      cp[i] = d / m; dp[i] = (r - a * (i ? dp[i - 1] : 0)) / m;
    }
    for (let i = n - 1; i >= 0; i--) D[i][c - 1] = dp[i] - (i < n - 1 ? cp[i] * D[i + 1][c - 1] : 0);
  }
  return (t, out) => {
    t = clamp(t, T[0], T[n - 1]); let i = 0; while (i < n - 2 && t >= T[i + 1]) i++;
    const h = T[i + 1] - T[i], b = (t - T[i]) / h, a = 1 - b;
    for (let c = 0; c < w; c++) out[c] = a * keys[i][c + 1] + b * keys[i + 1][c + 1] + ((a * a * a - a) * D[i][c] + (b * b * b - b) * D[i + 1][c]) * h * h / 6;
    return out;
  };
}

export function createFinale(THREE = THREE_NS, { renderer, quality = 'high', calm = false } = {}) {
  const low = quality === 'low', scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1.6, 0.3, 6000), group = new THREE.Group();
  scene.matrixWorldAutoUpdate = true; scene.add(group);
  const v3 = (...a) => ({ value: new THREE.Vector3(...a) }), num = (value) => ({ value });
  const post = createPost(renderer, { low }), trash = [];
  const sunMap = new THREE.WebGLRenderTarget(low ? 768 : 1536, low ? 768 : 1536, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  sunMap.depthTexture.compareFunction = THREE.LessEqualCompare; sunMap.depthTexture.minFilter = sunMap.depthTexture.magFilter = THREE.LinearFilter;
  const u = {
    uTime: num(0), uPx: num(900), uPI: { value: camera.projectionMatrixInverse }, uCW: { value: camera.matrixWorld }, uAz: { value: new THREE.Vector2(0, -1) }, uSun: v3(0, 0, -1),
    uZen: v3(), uMid: v3(), uLow: v3(), uHor: v3(), uAnti: v3(), uGlow: v3(), uCloudLit: v3(), uCloudDim: v3(), uMist: v3(), uStars: num(1), uAir: { value: new THREE.Vector4() }, uCloud: { value: new THREE.Vector2() }, uDisc: v3(), uStarM: { value: new THREE.Matrix3() },
    uSunCol: v3(), uAmbUp: v3(), uAmbLow: v3(), uAmbGlow: v3(), uDoor: v3(), uBeam: v3(), uRay: { value: new THREE.Vector4(L, 1, DISC[0], DISC[2]) }, uRayDir: { value: new THREE.Vector2(APEX[0] - DISC[0], APEX[2] - DISC[2]).normalize() },
    uShadow: { value: sunMap.depthTexture }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: num(0), uNoise: num(null), uRip: num(null), uRock: num(null),
    uCharge: num(0), uGold: num(0), uEye: v3(), uCap: num(0), uFlash: num(0), uVeil: num(0), uMotes: num(0),
    uFlockA: { value: new THREE.Vector4() }, uFlockB: { value: new THREE.Vector4() }, uFrom: v3(...APEX), uTo: v3(...DISC), uShot: { value: new THREE.Vector4() }, uWide: num(1),
  };
  const shadowScene = new THREE.Scene(), sunCam = new THREE.OrthographicCamera(-27, 27, 38, -14, 1, 190), caster = new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(1.);}' });
  const keep = (o) => (trash.push(o), o);
  const front = new THREE.Group(); front.rotation.y = Math.PI - 72 * RAD; front.scale.setScalar(K); front.position.set(N[0] * 5 * K, 0, N[1] * 5 * K); group.add(front); // the game's back wall stands at z = -5
  let fleet = null, spots = null, alive = true, done = false, W = 0, H = 0, held = -1;

  // ---- keep the game's renderer as it was
  const saved = { target: null, auto: true, info: true, tone: 0, alpha: 1 }, clear = new THREE.Color();
  function borrow(fn) {
    saved.target = renderer.getRenderTarget(); saved.auto = renderer.autoClear; saved.info = renderer.info.autoReset; saved.tone = renderer.toneMapping; renderer.getClearColor(clear); saved.alpha = renderer.getClearAlpha();
    renderer.autoClear = false; renderer.info.autoReset = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0, 1);
    try { return fn(); } finally { renderer.setRenderTarget(saved.target); renderer.autoClear = saved.auto; renderer.info.autoReset = saved.info; renderer.toneMapping = saved.tone; renderer.setClearColor(clear, saved.alpha); }
  }

  // ---------------------------------------------------------------- building, a little at a time
  const crew = []; let ids = 0; const open = new Map();
  function job(name, ...args) {
    const here = async () => { await pause(); return JOBS[name](...args); };
    if (!globalThis.Worker) return here();
    return new Promise((resolve, reject) => {
      const id = ids++, w = crew[id ? 1 : 0] ??= Object.assign(new Worker(new URL('./finale-worker.js', import.meta.url), { type: 'module' }), { onmessage: ({ data: [i, r] }) => { open.get(i)?.[0](r); open.delete(i); } });
      open.set(id, [resolve, () => here().then(resolve, reject)]);
      w.onerror = () => { for (const [i, o] of open) { open.delete(i); o[1](); } };
      w.postMessage([id, name, args]);
    });
  }
  /** Until the graphics card has done what it was given: the next call that wants an answer from it gets one at once. */
  async function idle() {
    const gl = renderer.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    do await new Promise((r) => setTimeout(r, 4)); while (alive && !gl.isContextLost() && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED);
    gl.deleteSync(f);
  }
  const tile = (size, fragmentShader) => { // painted by the GPU once
    const t = keep(new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }));
    return { t, m: keep(new THREE.ShaderMaterial({ vertexShader: make.FULL, fragmentShader, depthTest: false, depthWrite: false })) };
  };
  const paint = (name, px) => work('art', name, px).then(async (r) => {
    const set = {}; for (const k of ['map', 'normalMap', 'roughnessMap']) {
      const t = set[k] = keep(new THREE.DataTexture(r[k], r.W, r.H)); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (k === 'map') t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      await pause(); if (alive) renderer.initTexture(t); await idle();
    }
    return set;
  });
  const raw = ({ index, near, attrs }) => ({ index: index?.length ? index : null, near, attrs });
  const add = (mesh, parent = group) => { parent.add(mesh); mesh.updateMatrix?.(); return mesh; };
  const solidMesh = (g, m, parent, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; return add(o, parent); };
  const casts = (o, g = o.geometry) => { const c = new THREE.Mesh(g, caster); c.matrixAutoUpdate = false; c.frustumCulled = false; o.updateWorldMatrix(true, false); c.matrix.copy(o.matrixWorld); shadowScene.add(c); return o; };

  async function build() {
    const noise = tile(512, NOISE_TILE), ripple = tile(low ? 512 : 1024, RIPPLE_TILE), rock = tile(low ? 512 : 1024, ROCK_TILE);
    u.uNoise.value = noise.t.texture; u.uRip.value = ripple.t.texture; u.uRock.value = rock.t.texture;
    const px = low ? 512 : 1024;
    const J = { land: job('land', low), cliff: job('cliff'), frame: job('frame'), pyramids: job('pyramids'), palm: job('palm'), grove: job('grove'), ruins: job('ruins'), boat: job('boat'), rocks: job('rocks'), drift: job('drift'), wall: work('geo', 'backWall'), gate: work('geo', 'gate'), guard: work('geo', 'guardian', low ? 0.042 : 0.034), wallArt: paint('backTexture', px), gateArt: paint('gateTexture', px) };
    for (const p of Object.values(J)) p.catch(() => {});
    group.add(make.sky(u), make.stars(u, low ? 2600 : 5200), make.meteor(u)); await pause();
    for (const { t, m } of [noise, ripple, rock]) { await (await compile(m, t))(); if (!alive) return; borrow(() => post.draw(m, t)); await idle(); }

    const g = {}; for (const k of ['cliff', 'frame', 'pyramids', 'palm', 'ruins', 'boat', 'rocks', 'wall', 'gate', 'guard']) { g[k] = keep(make.geometry(raw(await J[k]))); g[k].computeBoundingSphere(); await pause(); }
    const land = await J.land; if (!alive) return;
    const ground = make.ground(u, land, group); keep(ground.texture); await pause();
    group.add(make.water(u, WATER, PYRAMIDS));
    const rim = keep(new THREE.BufferGeometry()).setAttribute('position', g.cliff.attributes.position).setIndex(new THREE.BufferAttribute((await J.cliff).near, 1)); casts(solidMesh(g.cliff, make.cliffMat(u)), rim); solidMesh(g.pyramids, make.pyramidMat(u)); solidMesh(g.rocks, make.plainStone(u));
    const under = new THREE.Mesh(g.rocks, make.shadowMat(u, 'attribute float aE;', 'float base=aE+1000.08;')); under.renderOrder = 2.6; under.frustumCulled = false; group.add(under);
    const stone = make.plainStone(u, THREE.DoubleSide); casts(solidMesh(g.frame, stone, front));
    const ruin = solidMesh(g.ruins, stone), base = height(RUIN[0], RUIN[1]) - 0.2; ruin.position.set(RUIN[0], base, RUIN[1]);
    const fall = new THREE.Mesh(g.ruins, make.shadowMat(u, '', `float base=${(base + 0.45).toFixed(2)};`)); fall.position.copy(ruin.position); fall.renderOrder = 2.6; fall.frustumCulled = false; group.add(fall);
    const wallArt = await J.wallArt, gateArt = await J.gateArt; if (!alive) return;
    solidMesh(g.wall, make.wallMat(u, { ...wallArt, flat: true }), front); casts(solidMesh(g.gate, make.wallMat(u, gateArt), front));
    const guard = make.guardMat(u);
    for (const s of [-1, 1]) { const o = new THREE.Mesh(g.guard, guard); o.position.set(s * 2.62, -0.035, -4.12); o.scale.set(-s * 1.4, 1.42, 1.28); front.add(o); casts(o); }
    const hall = make.passage(u); hall.rotation.y = front.rotation.y; group.add(hall);
    group.add(...make.palms(u, g.palm, await J.grove), fleet = make.boats(u, g.boat, 3), make.birds(u, low ? 26 : 44), make.beam(u), spots = make.flares(u), make.mist(u), make.smoke(u, await J.drift), make.motes(u, low ? 260 : 620));
    for (const w of crew) w?.terminate(); await pause();

    // compile in the background against the real targets, then upload and draw every object once
    if (!W) api.setSize(innerWidth, innerHeight, 1); await idle();
    const list = []; group.traverse((o) => { if (o.isMesh || o.isPoints) list.push(o); });
    group.updateMatrixWorld(true); setTime(FINALE.sun + 6);
    const seen = new Set(), jobs = [];
    for (const o of list) { if (seen.has(o.material)) continue; seen.add(o.material); jobs.push(await compile(o, post.picture)); if (!alive) return; }
    jobs.push(await compile(shadowScene, sunMap, sunCam));
    for (const m of post.materials) { post.sheet.material = m; jobs.push(await compile(post.flat, m === post.finish ? null : post.picture, post.eye)); if (!alive) return; }
    if (calm) { post.sheet.material = post.finish; jobs.push(await compile(post.flat, post.hold, post.eye)); }
    for (const wait of jobs) await wait(); await idle(); if (!alive) return; renderer.initTexture(ground.texture); await idle();
    for (const o of list) o.visible = false;
    for (const o of list) { const cull = o.frustumCulled; o.visible = true; o.frustumCulled = false; borrow(() => { renderer.setRenderTarget(post.picture); renderer.render(scene, camera); }); o.frustumCulled = cull; o.visible = false; await idle(); if (!alive) return; }
    for (const c of [...shadowScene.children]) { for (const o of shadowScene.children) o.visible = o === c; borrow(() => { renderer.setRenderTarget(sunMap); renderer.render(shadowScene, sunCam); }); await idle(); }
    for (const o of [...list, ...shadowScene.children]) o.visible = true;
    done = true;
  }
  /** Hands the shaders to the driver, which compiles them beside us; the function it gives back waits for them. */
  async function compile(what, target, cam = camera) {
    const o = what.isMaterial ? new THREE.Mesh(post.sheet.geometry, what) : what, mat = post.sheet.material;
    const run = (how) => borrow(() => { renderer.setRenderTarget(target); if (what === post.flat) post.sheet.material = mat; return renderer[how](o, cam, o === what && what !== shadowScene && what !== post.flat ? scene : null); });
    run('compile'); await idle();
    return () => run('compileAsync');
  }

  // ---------------------------------------------------------------- everything that depends on t
  let path = spline(WIDE), lean = 0.5; const mood = table(MOOD), lamp = table(LAMP), cam = new Float64Array(6), was = new Float64Array(6), at2 = [0, 0], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YXZ'), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3(-Math.cos(30 * RAD), Math.sin(30 * RAD), 0);
  let sunAz = 0, sunEl = 0; // where the sun first shows: straight behind the point, seen from where the camera is at that second
  const R = 1.27; // its radius in degrees
  function aim() {
    path(FINALE.sun, was); const dx = APEX[0] - was[0], dz = APEX[2] - was[2];
    sunAz = Math.atan2(dx, -dz) / RAD; sunEl = Math.atan2(APEX[1] - was[1], Math.hypot(dx, dz)) / RAD - R * 1.55;
  }
  const SHOTS = [7, 18.4, 60], CUTS = [[13, 15.5], [20.5, 23.5]]; // calm: three still pictures that dissolve into each other
  function eye(t, still) {
    path(still ?? t, cam); const a = still ? 0.25 : 1, k = ease(34, 62, t) * a;
    camera.position.set(cam[0] + k * (1.3 * Math.sin(t * 0.071) + 0.5 * Math.sin(t * 0.127 + 1)), cam[1] + k * 0.45 * Math.sin(t * 0.083 + 2), cam[2] + k * 0.8 * Math.sin(t * 0.059 + 4));
    if (!still) camera.position.y += 0.035 * Math.sin((t - 5) * 5.6) * ease(5.4, 6.6, t) * (1 - ease(8.5, 11, t)); // steps in the sand
    e3.set((cam[4] + k * 0.22 * Math.sin(t * 0.067 + 1)) * RAD, -(cam[3] + k * 0.5 * Math.sin(t * 0.053)) * RAD, 0); camera.quaternion.setFromEuler(e3);
    if (camera.fov !== cam[5]) { camera.fov = cam[5]; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }
  const set3 = (q, a, i) => q.value.set(a[i], a[i + 1], a[i + 2]);
  function setTime(t) {
    u.uTime.value = t;
    const m = mood(t); let i = 0; for (const k of ['uZen', 'uMid', 'uLow', 'uHor', 'uAnti', 'uGlow', 'uCloudLit', 'uCloudDim', 'uMist']) { set3(u[k], m, i); i += 3; }
    u.uStars.value = m[i]; u.uAir.value.set(m[i + 1], m[i + 2], 0, 0); u.uCloud.value.set(m[i + 3], m[i + 4]);
    const l = lamp(t); set3(u.uSunCol, l, 0); set3(u.uAmbUp, l, 3); set3(u.uAmbLow, l, 6); set3(u.uAmbGlow, l, 9); set3(u.uDoor, l, 12);
    // sun: a climb that slows down but never stops, leaning to the south; it stays below the name in the credits
    const s = t - FINALE.sun, up = s < 0 ? s * 0.26 : 5.5 * (1 - Math.exp(-s / 22)) + 2.5 * (1 - Math.exp(-s / 300)), az = (sunAz + up * lean) * RAD, el = (sunEl + up) * RAD;
    u.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); u.uAz.value.set(Math.sin(az), -Math.cos(az));
    const hot = ease(FINALE.sun - 0.6, FINALE.sun + 5, t); u.uDisc.value.set(16, mix(8.2, 12.5, hot), mix(2.6, 7.5, hot)).multiplyScalar(ease(FINALE.sun - 1.5, FINALE.sun, t));
    u.uSunCol.value.multiplyScalar(ease(FINALE.sun, FINALE.sun + 1.2, t));
    // the ray
    const run = clamp((t - FINALE.sun - 0.35) / 2.65), go = run * run * (3 - 2 * run) * 0.5 + run * 0.5, head = run < 1 ? (L + 40) * (1 - go) / (1 + 7 * go) - 14 * go : -14, wide = Math.max(0, t - FINALE.title - 0.8);
    u.uRay.value.x = head; u.uRay.value.y = 1.5 * Math.exp(Math.min(9, Math.pow(wide, 1.35) * 0.62));
    const glow = ease(FINALE.sun + 0.2, FINALE.sun + 0.9, t) * (1 - ease(FINALE.title + 1.5, FINALE.name + 3, t));
    u.uShot.value.set(head, glow, run < 1 ? 1 : 0, 0); u.uWide.value = 1 + 1.6 * ease(FINALE.title + 1, FINALE.name + 5, t);
    u.uBeam.value.set(6.4, 3.4, 1.1).multiplyScalar(glow);
    const hit = FINALE.title; // the disc over the door takes the ray, the gold of the front wakes up
    u.uCharge.value = clamp((t - hit) / 3.4); u.uGold.value = (1 + 0.08 * Math.sin(t * 1.7)) * (t < hit ? 0 : mix(1.5, 0.5, ease(hit + 3, hit + 16, t)));
    const blow = t < hit ? 0 : Math.exp(-(t - hit) * 0.9); u.uDoor.value.multiplyScalar(1 + 0.9 * blow + 0.03 * Math.sin(t * 2.1) + 0.02 * Math.sin(t * 5.3));
    const eyes = 0.55 + 0.1 * Math.sin(t * 0.9) + 2.2 * blow; u.uEye.value.set(1.3 * eyes, 0.42 * eyes, 0.06 * eyes);
    u.uCap.value = ease(FINALE.sun - 0.1, FINALE.sun + 0.5, t) * (0.35 + 2.4 * Math.exp(-Math.max(0, t - FINALE.sun - 0.5) * 0.35));
    u.uFlash.value = 0.25 * ease(29, 36, t) + 1.6 * Math.exp(-(((t - 26.3) / 0.9) ** 2)); u.uVeil.value = mix(0.30, 0.62, ease(18, 30, t)); u.uMotes.value = ease(28, 36, t);
    // stars turn round the pole
    m4.makeRotationAxis(axis, (t - 12) * -0.0042); u.uStarM.value.setFromMatrix4(m4);
    // one flock rises when the ray crosses the river; later ones pass far away
    const F = 61, b = t - 26.2, n = Math.max(0, Math.floor(b / F)), tau = b - n * F, turn = (n % 2 ? -1 : 1) * (0.6 + 0.4 * Math.sin(n * 2.4));
    if (!n) { u.uFlockA.value.set(62, WATER + 1.5, -128, tau); u.uFlockB.value.set(-8.5, -2.6, 58, 1.2); } else { u.uFlockA.value.set(n % 2 ? -330 : 260, -4, -420 - 60 * Math.sin(n * 1.7), tau); u.uFlockB.value.set(turn < 0 ? 9 : -9, -1.5 * Math.sin(n), 42 + 14 * Math.sin(n * 3.1), n); }
    if (fleet) for (let k = 0; k < 3; k++) {
      const v = [0.95, -0.7, 0.6][k], s0 = [-48, 176, 330][k], span = 1500, s1 = ((s0 + (t - 20) * v + 560 + span * 4) % span) - 560; // wraps far out of the picture
      onRiver(s1, [-8, 14, -4][k], at2); const head2 = Math.atan2(0.38, -0.925) + (v < 0 ? Math.PI : 0) + 0.1 * Math.sin(t * 0.05 + k);
      e3.set(0.03 * Math.sin(t * 0.8 + k), head2, 0.035 * Math.sin(t * 0.63 + k * 2) + 0.03, 'YXZ'); q4.setFromEuler(e3); p3.set(at2[0], WATER + 0.12 * Math.sin(t * 0.9 + k), at2[1]); s3.setScalar([1.25, 1.1, 1.3][k]);
      fleet.setMatrixAt(k, m4.compose(p3, q4, s3));
    }
    if (fleet) fleet.instanceMatrix.needsUpdate = true;
    if (spots) {
      const [a, b2, c] = spots.material.uniforms.uSpots.value, [x, y, z] = spots.material.uniforms.uLook.value;
      a.set(...APEX, 0.16 + 0.10 * blowUp(t)); x.set(1, 0.72, 0.38, 1.4 * blowUp(t));
      b2.set(...DISC, 0.20); y.set(1, 0.62, 0.22, t < hit - 0.15 ? 0 : 2.6 * Math.exp(-Math.max(0, t - hit) * 0.55) * ease(hit - 0.15, hit + 0.1, t) + 0.10);
      c.set(N[0] * 3, 3.4, N[1] * 3, 0.34); z.set(1, 0.42, 0.10, 0.26 * (1 - ease(26, 40, t)) * ease(9, 14, t));
    }
    // the sun's own camera, for the shadows on the tomb
    u.uShadowOn.value = t > FINALE.sun ? 1 : 0;
    if (t > FINALE.sun) { sunCam.position.set(2, 8, 0).addScaledVector(u.uSun.value, 95); sunCam.up.set(0, 1, 0); sunCam.lookAt(2, 8, 0); sunCam.updateMatrixWorld(); sunCam.updateProjectionMatrix(); u.uShadowM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(sunCam.projectionMatrix).multiply(sunCam.matrixWorldInverse); }
  }
  const blowUp = (t) => ease(FINALE.sun - 0.25, FINALE.sun + 0.35, t) * Math.exp(-Math.max(0, t - FINALE.sun - 0.35) * 0.5);

  function shoot(target) { // one finished frame
    if (u.uShadowOn.value) { renderer.setRenderTarget(sunMap); renderer.clear(); renderer.render(shadowScene, sunCam); }
    renderer.setRenderTarget(post.picture); renderer.clear(); renderer.render(scene, camera);
    p3.copy(camera.position).addScaledVector(u.uSun.value, 1000).project(camera); post.at.x = p3.x * 0.5 + 0.5; post.at.y = p3.y * 0.5 + 0.5;
    const seen = Math.hypot(post.at.x - 0.5, post.at.y - 0.5) < 1.1 && p3.z < 1 ? 1 : 0;
    post.uniforms.uShafts.value = seen * 0.5 * ease(FINALE.sun - 1, FINALE.sun + 3, u.uTime.value) * mix(1, 0.62, ease(36, 60, u.uTime.value));
    post.run(target);
  }

  let scale = 1, late = 0; // a slow card gets fewer pixels
  const fit = () => { held = -1; u.uPx.value = Math.round(H * scale); post.setSize(Math.round(W * scale), Math.round(H * scale)); };
  // ponytail: only ever goes down, and a screen that is held at 30 Hz also loses pixels; measure the card's own time if that ever shows
  function keepUp(dt) { late = Math.max(0, late + (dt > 1 / 44 ? 1 : -1)); if (late > 40 && scale > 0.7) { scale *= 0.85; late = 0; fit(); } }

  const api = {
    scene, group, camera,
    ready: null,
    /** Size of the picture in CSS pixels and the pixel ratio; the canvas itself is sized by its owner. */
    setSize(w, h, ratio = 1) {
      const a = Math.max(2, Math.round(w * ratio)), b = Math.max(2, Math.round(h * ratio)), k = ease(0.62, 1.35, w / h);
      if (a === W && b === H) return;
      W = a; H = b; fit();
      camera.aspect = w / h; camera.updateProjectionMatrix();
      path = spline(WIDE.map((r, i) => r.map((v, c) => mix(TALL[i][c], v, k)))); lean = 0.5 * k; aim();
    },
    render(t, dt = 0) {
      if (done) keepUp(dt);
      const w = post.uniforms.uWhite.value; w.w = done ? 1 - ease(FINALE.white + 0.2, FINALE.out + 2.2, t) : 1;
      post.uniforms.uSeed.value = calm ? 0 : (t * 24 | 0) % 97 / 97; post.uniforms.uMix.value = 0;
      borrow(() => {
        if (!done || w.w >= 1) { post.draw(post.finish, null, post.picture); return; }
        if (calm) {
          const cut = CUTS.findIndex(([a, b]) => t >= a && t < b), shot = t < CUTS[0][0] ? 0 : t < CUTS[1][0] ? 1 : 2;
          if (cut >= 0) { if (held !== cut) { setTime(CUTS[cut][0]); eye(CUTS[cut][0], SHOTS[cut]); post.uniforms.uMix.value = 0; shoot(post.hold); held = cut; } post.uniforms.uMix.value = 1 - ease(CUTS[cut][0], CUTS[cut][1], t); }
          setTime(t); eye(t, SHOTS[shot]); shoot(null); return;
        }
        setTime(t); eye(t); shoot(null);
      });
    },
    dispose() {
      alive = false; done = false; for (const w of crew) w?.terminate();
      group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); for (const o of trash) o.dispose(); caster.dispose(); sunMap.depthTexture.dispose(); sunMap.dispose(); fleet?.dispose(); post.dispose();
    },
  };
  api.ready = build().then(() => {});
  return api;
}
