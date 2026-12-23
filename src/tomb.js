// The tomb: architecture, light and air around the board. Interface in CONTRACT.md.
import * as THREE_NS from 'three';
import * as fx from './tomb-fx.js';
import { BEND, createGuardians } from './tomb-guard.js';
import { BRAZIERS, BRAZIER_Y, FLOOR_Y } from './tomb-kit.js';
import { work } from './tomb-pool.js';
import { nothing, prefilter } from './tomb-warm.js';

const SLOPE = 0.43; // of the passage behind the door, made for the camera above the board
const BOARD_MARGIN = 0.36, DOOR_TIME = 2.6, SHAFT_H = 11;

const EMBER = 0xff8c2e;
const THEMES = {
  // key light, shaft, silhouettes, brazier, colour of the shadows (flat ambient), eyes and aura of the guardians; then strengths
  dawn: { key: 0xffc2ac, sun: 0xffa680, rim: 0xff94a0, fire: 0xff9248, amb: 0x5a3f66, eye: EMBER, keyI: 330, sunI: 1.0, rimI: 0.55, fireI: 0.7, env: 0.34 },
  noon: { key: 0xffeed4, sun: 0xffd6a0, rim: 0xffe6c0, fire: 0xff9448, amb: 0x5e5450, eye: EMBER, keyI: 430, sunI: 1.2, rimI: 0.5, fireI: 0.45, env: 0.44 },
  dusk: { key: 0xffb27c, sun: 0xff7a34, rim: 0xff6a3c, fire: 0xff9a50, amb: 0x40325a, eye: EMBER, keyI: 215, sunI: 1.25, rimI: 0.6, fireI: 0.72, env: 0.3 },
  night: { key: 0x6f94ea, sun: 0x8fb4ff, rim: 0x6f9cff, fire: 0xff9a52, amb: 0x18264c, eye: 0x6fb2ff, keyI: 170, sunI: 1.0, rimI: 0.7, fireI: 1.25, env: 0.22 },
};

/** Small painted sky-box for metal and polished stone: dark room, light from above, fire on both sides. */
function envTexture(THREE) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'), v = g.createLinearGradient(0, 0, 0, 128);
  v.addColorStop(0, '#7d7266'); v.addColorStop(0.3, '#39405a'); v.addColorStop(0.55, '#20283c'); v.addColorStop(1, '#141419');
  g.fillStyle = v; g.fillRect(0, 0, 256, 128);
  const spot = (x, y, rx, ry, col) => { g.save(); g.translate(x, y); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  g.globalCompositeOperation = 'lighter';
  for (const x of [0, 256]) spot(x, 26, 60, 26, '#ffe2b4');
  spot(128, 20, 70, 20, '#ffd9a0'); spot(64, 40, 12, 34, '#ffce90'); spot(192, 40, 12, 34, '#ffce90');
  spot(30, 74, 22, 16, '#c8702c'); spot(226, 74, 22, 16, '#c8702c');
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/**
 * Returns at once; the walls, paintings and statues are baked in workers and are all in place when `ready` resolves.
 * `boards` lists the board sizes [w, h] that `ready` waits for. prepare(w, h) starts another one early; a size that
 * was never prepared is made when a level first asks for it.
 */
export function createTomb(THREE = THREE_NS, { quality = 'high', calm = false, renderer, camera, boards: sizes = [] } = {}) {
  const low = quality === 'low', px = low ? 512 : 1024;
  const group = new THREE.Group(); group.name = 'tomb';
  const trash = [], keep = (o) => (trash.push(o), o);
  const u = {
    uTime: { value: 0 }, uSun: { value: new THREE.Color() }, uShaft: { value: 1 }, uFire: { value: 1 }, uOpen: { value: 0 }, uDoorT: { value: -1 }, uBlaze: { value: 0 }, uSlope: { value: SLOPE }, uPx: { value: 900 },
    uCharge: { value: 0 }, uGlow: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  };
  const env = keep(envTexture(THREE)), lit = [], textures = [], pending = [];
  const wait = (p) => (pending.push(p), p);
  const sky = renderer && prefilter(renderer, env); if (sky) { keep(sky.target); wait(sky.done); } // without a renderer three converts it on first use
  /** Three empty maps, filled when the worker has painted them. */
  function paint(name, metal, ...args) {
    const set = { metal };
    for (const k of ['map', 'normalMap', 'roughnessMap']) {
      const t = set[k] = keep(new THREE.DataTexture());
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = k === 'roughnessMap' ? 4 : 8;
      if (k === 'map') t.colorSpace = THREE.SRGBColorSpace;
    }
    if (name !== 'boardTexture') textures.push(set.map, set.normalMap, set.roughnessMap);
    set.done = wait(work('art', name, ...args).then((r) => { for (const k of ['map', 'normalMap', 'roughnessMap']) { const t = set[k]; t.image = { data: r[k], width: r.W, height: r.H }; t.wrapS = t.wrapT = r.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true; } }));
    return set;
  }

  /** Standard material; glow = gold lights up by charge order, rim = light on silhouettes, sculpt = a guardian's uniforms (tomb-guard.js). */
  function mat(set, { glow, rim, sculpt, ...o } = {}) {
    const m = keep(new THREE.MeshStandardMaterial({ vertexColors: true, envMap: sky ? sky.target.texture : env, envMapIntensity: 0.3, roughness: 1, metalness: set?.metal ?? 0, ...(set && { map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, metalnessMap: set.roughnessMap }), ...o }));
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uCharge: u.uCharge, uGlow: u.uGlow, uRim: u.uRim, uAmb: u.uAmb, uEdge: { value: rim || 0 } });
      let f = 'float upA=(vec4(normal,0.)*viewMatrix).y;totalEmissiveRadiance+=diffuseColor.rgb*uAmb*(.65+.35*upA);\n', head = 'uniform float uCharge,uEdge;uniform vec3 uGlow,uRim,uAmb;\n';
      if (glow) f += 'vec4 orm=texture2D(roughnessMap,vRoughnessMapUv);totalEmissiveRadiance+=uGlow*orm.b*orm.b*(.35+4.*saturate(orm.g-.3))*smoothstep(orm.r-.03,orm.r+.05,uCharge*1.12-.05);\n';
      if (rim) f += 'float rimF=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);totalEmissiveRadiance+=uRim*rimF*(.25+.75*saturate(upA*.6+.5))*' + (sculpt ? 'mix(1.,.12,smoothstep(.03,.08,vColor.r)*(1.-gd))*.8' : 'uEdge*smoothstep(0.,.22,max(vColor.r,vColor.b))') + ';\n';
      if (sculpt) {
        Object.assign(s.uniforms, sculpt);
        head += 'uniform vec3 uEye,uTint;uniform float uVeil;varying vec3 vRest;varying float vGold;varying vec2 vMask;\n';
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat;varying vec3 vRest;varying float vGold;varying vec2 vMask;uniform vec3 uHead;uniform float uBreath;' + BEND)
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=bend(normal,position.y,aMat.y,uHead);')
          .replace('#include <begin_vertex>', 'vRest=position;vGold=aMat.x;vMask=aMat.zw;float br=(position.y-1.42)/.2;vec3 transformed=bend(position-NECK,position.y,aMat.y,uHead)+NECK+normal*uBreath*exp(-br*br)*step(-.42,position.z);');
        s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nfloat gd=smoothstep(.35,.65,vGold);
  vec2 hv=vec2(.7518*vRest.x+.6594*(vRest.z+.18),.7518*(vRest.z+.18)-.6594*vRest.x-.18); // across and along the head
  float px=fwidth(vRest.y)*.7+1e-4;const vec3 GOLD=vec3(.9,.56,.17),LAPIS=vec3(.03,.09,.3);float shade=min(vColor.g/.021,1.); // the bake left its occlusion in the granite
  float wig=step(.5,vMask.x),st=(sin(vRest.y*52.)-.1)/52.,ws=smoothstep(-px,px,st),
    cr=(length(vec2(vRest.x*.92,vRest.y-1.68))-.06)/.084,cs=smoothstep(.25+px*12.,.25-px*12.,abs(fract(cr)-.75)),coll=step(.5,vMask.y)*(1.-wig);
  float ear=(1.-wig)*smoothstep(-px,px,vRest.y-2.08)*step(-.15,hv.y)*smoothstep(-px,px,.075-(vRest.y-2.08)*.16-abs(abs(hv.x)-.09-(vRest.y-2.05)*.12));
  vec3 enamel=mod(floor(cr),2.)<.5?LAPIS:vec3(.05,.27,.2);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(LAPIS,GOLD,ws)*shade,wig);diffuseColor.rgb=mix(diffuseColor.rgb,mix(enamel,GOLD,cs)*shade,coll);
  diffuseColor.rgb=mix(diffuseColor.rgb,GOLD*shade,ear);gd=max(max(gd,ear),max(wig*ws,coll*cs));
  vec2 hp=vec2(hv.y-.035,vRest.y-1.965);hp.y+=hp.x*.3; // eye: an almond in the plane of the head, gold lid, kohl line running back
  float side=step(.05,abs(hv.x))*(1.-wig),al=length(vec2(hp.x,hp.y*(hp.y>0.?2.7:3.6))),aw=fwidth(al),eye=side*(1.-smoothstep(.05-aw,.05+aw,al)),lid=side*max(1.-smoothstep(.066-aw,.066+aw,al),smoothstep(.007,.004,abs(hp.y+.004))*step(hp.x,-.03)*step(-.13,hp.x));
  gd=max(gd,lid);diffuseColor.rgb=mix(diffuseColor.rgb,GOLD,lid*(1.-eye));diffuseColor.rgb*=1.-eye*.9;
  metalnessFactor=gd*.85;roughnessFactor=mix(.34,.3,gd);`);
        f += 'totalEmissiveRadiance+=uEye*eye*(.35+2.4*smoothstep(.05,.0,al))+uTint*rimF*(1.-.75*saturate(upA))*uVeil*.5;'; // eyes, and the aura's light on the edges
        f += 'totalEmissiveRadiance+=uGlow*gd*smoothstep(1.2,1.4,vRest.y)*smoothstep(.0,.25,uCharge*1.25-(vRest.y-1.2)*.8)*.2;\n'; // collar and headdress wake up from below
      }
      s.fragmentShader = head + s.fragmentShader.replace('#include <emissivemap_fragment>', f);
    };
    m.customProgramCacheKey = () => `tomb${+!!glow}${+!!rim}${+!!sculpt}`;
    lit.push(m); return m;
  }
  const sculpt = (...args) => work('geo', ...args).then((r) => { const g = keep(new THREE.BufferGeometry()); if (r.index) g.setIndex(r.index.length ? new THREE.BufferAttribute(r.index, 1) : null); for (const k in r.attrs) g.setAttribute(k, new THREE.BufferAttribute(...r.attrs[k])); return g; });
  const empty = keep(nothing());
  const put = (shape, m, { cast = false, receive = true } = {}) => { const o = new THREE.Mesh(empty, m); wait(shape.then((g) => { o.geometry = g; })); o.castShadow = cast; o.receiveShadow = receive; o.matrixAutoUpdate = false; group.add(o); return o; };

  // longest jobs first, so that the workers finish together
  const guards = createGuardians({ u, mat, put, group, camera, calm, low, shape: sculpt('guardian', low ? 0.036 : 0.027), smoke: sculpt('guardian', 0.055, 0.03) });
  const gateMat = mat(paint('gateTexture', 0.85, px), { glow: true });
  put(sculpt('backWall'), mat(paint('backTexture', 0.85, px), { glow: true }));
  put(sculpt('sideWalls'), mat(paint('sideTexture', 0, px)));
  const slabMat = mat(paint('floorTexture', 0, px)); put(sculpt('floor'), slabMat); put(sculpt('upperWall'), slabMat);
  const boards = new Map();
  function makeBoard(w, h) {
    const set = paint('boardTexture', 0.8, w, h, BOARD_MARGIN, px), shape = sculpt('boardSlab', w, h, BOARD_MARGIN), b = put(shape, mat(set));
    b.visible = false; b.userData.ready = Promise.all([shape, set.done]).then(() => { b.userData.made = true; });
    boards.set(`${w}x${h}`, b); return b;
  }
  const prepare = (w, h) => boards.get(`${w}x${h}`) ?? makeBoard(w, h);
  for (const [w, h] of sizes) prepare(w, h);
  put(sculpt('looseProps'), mat(paint('plainTexture', 0, low ? 256 : 512), { rim: 0.2 }), { cast: true });
  put(sculpt('columns'), mat(paint('columnTexture', 0, px), { rim: 0.35 }), { cast: true });
  put(sculpt('gate'), gateMat, { cast: true });
  const leaves = [-1, 1].map((s) => { const l = put(sculpt('leaf', s), gateMat); l.matrixAutoUpdate = true; return l; });
  const sanctum = put(sculpt('sanctum'), keep(fx.sanctumMaterial(u)), { receive: false }); sanctum.visible = false;
  const ready = Promise.all(pending).then(() => {});

  // --- light: one shadowed key raking the back wall, the shaft, two fires
  const key = new THREE.SpotLight(0xffffff, 300, 0, 0.98, 1, 2);
  key.position.set(-1.7, 10.8, 1.8); key.target.position.set(0.25, 0.6, -4.2);
  key.castShadow = true; key.shadow.mapSize.setScalar(1024); key.shadow.camera.near = 3; key.shadow.camera.far = 18; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.04; key.shadow.radius = 1.4; // three's PCF dithers per pixel: a wide radius shows as a checker
  key.shadow.autoUpdate = false; key.shadow.needsUpdate = true;
  const sunSpot = new THREE.SpotLight(0xffffff, 60, 0, 0.2, 1, 2);
  const fires = BRAZIERS.map(([x, z]) => { const l = new THREE.PointLight(0xffffff, 5, 6, 1.8); l.userData.home = new THREE.Vector3(x * 0.97, 1.45, z + 0.5); l.position.copy(l.userData.home); return l; });
  group.add(key, key.target, sunSpot, sunSpot.target, ...fires);

  // --- air
  const beam = new THREE.Group(); group.add(beam);
  const tube = fx.shaft(u, SHAFT_H); tube.renderOrder = 2; beam.add(tube, fx.dust(u, low ? 110 : 260, 'shaft'));
  const spill = fx.pool(u); group.add(spill);
  const flame = fx.flames(u, BRAZIERS, BRAZIER_Y + FLOOR_Y);
  const glow = fx.doorLight(u); glow.visible = false;
  const puff = fx.doorDust(u, low ? 40 : 90);
  group.add(flame, glow, puff, fx.dust(u, low ? 90 : 220, 'room'));
  group.traverse((o) => { if (o.material?.isShaderMaterial) { keep(o.geometry); keep(o.material); } });

  // --- state
  let board = null, charge = 0, chargeTo = 0, fireI = 1, door = 0, doorTo = 0, resolveDoor = null, last = 0;
  const up = new THREE.Vector3(0, 1, 0), lean = new THREE.Vector3(), at = new THREE.Vector3(), warm = new THREE.Color(0xffb45a), front = new THREE.Vector3();
  const mk = (t) => ({ key: new THREE.Color(t.key), sun: new THREE.Color(t.sun), rim: new THREE.Color(t.rim), amb: new THREE.Color(t.amb), fire: new THREE.Color(t.fire), eye: new THREE.Color(t.eye), n: [t.keyI, t.sunI, t.rimI, t.fireI, t.env] });
  const themes = Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, mk(t)])), now = mk(THEMES.dawn);
  let goal = themes.dawn;
  // The shaft pool lights the board from the source; everything here is written every frame, nothing is allocated.
  function applyTheme() {
    key.color.copy(now.key); key.intensity = now.n[0];
    sunSpot.color.copy(now.sun); u.uSun.value.copy(now.sun); u.uShaft.value = now.n[1];
    u.uAmb.value.copy(now.amb); u.uRim.value.copy(now.rim).multiplyScalar(now.n[2]);
    fireI = now.n[3]; for (const f of fires) f.color.copy(now.fire).lerp(warm, door);
    for (const m of lit) m.envMapIntensity = now.n[4];
  }
  applyTheme();
  const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

  const api = {
    group, envMap: env, shadowLight: key, ready, textures, prepare,
    /** Re-render the static shadow map (after moving shadow casters). */
    refreshShadows() { key.shadow.needsUpdate = true; },
    setLevel(level) {
      const { w, h } = level, next = prepare(w, h);
      if (next !== board) {
        if (board) board.visible = false;
        board = next; board.visible = !!board.userData.made;
        if (!board.visible) board.userData.ready.then(() => { if (board === next) next.visible = true; });
      }
      const src = level.items?.find((i) => i.type === 'source') ?? { x: 0, y: 0 };
      at.set(src.x - (w - 1) / 2, 0, src.y - (h - 1) / 2);
      lean.set(at.x > 0.1 ? 0.2 : -0.2, 1, -0.16).normalize();
      beam.position.copy(at); beam.quaternion.setFromUnitVectors(up, lean);
      spill.position.set(at.x, 0.006, at.z);
      sunSpot.target.position.copy(at); sunSpot.position.copy(at).addScaledVector(lean, 7);
      key.shadow.needsUpdate = true; guards.newLevel();
    },
    /** Both guardians turn to a point on the board (world units); null = back to rest. Cheap enough for every frame. */
    setGaze: guards.setGaze,
    /** The beam has hit a cobra at x, z. */
    alert: guards.alert,
    setTheme(name) { goal = themes[name] ?? themes.dawn; },
    setCharge(v) { v = Math.min(1, Math.max(0, v)); if (v > chargeTo) guards.lit(); chargeTo = v; },
    openDoor() {
      if (doorTo === 1) return door >= 1 ? Promise.resolve() : new Promise((r) => { const p = resolveDoor; resolveDoor = () => { p?.(); r(); }; });
      doorTo = 1; guards.setDoor(true); u.uDoorT.value = 0; sanctum.visible = glow.visible = puff.visible = true;
      return new Promise((r) => { resolveDoor = r; });
    },
    /** The walk out of the door (world view 'exit'): k = 0..1 every frame, null = back to normal at once. */
    leave(k) {
      guards.leave(k); u.uBlaze.value = k == null ? 0 : ease((k - 0.25) / 0.75);
      const s = k == null || !camera ? 0 : ease(k / 0.35); u.uSlope.value = s ? SLOPE + ((camera.position.y - 1.05) / (camera.position.z + 5.13) - SLOPE) * s : SLOPE;
    },
    closeDoor() { doorTo = 0; guards.setDoor(false); resolveDoor?.(); resolveDoor = null; },
    update(t, dt) {
      dt = Math.min(dt ?? t - last, 0.1); last = t; u.uTime.value = t; u.uPx.value = innerHeight * Math.min(devicePixelRatio || 1, 2);
      const k = 1 - Math.exp(-dt * 3.6);
      for (const c of ['key', 'sun', 'rim', 'fire', 'amb', 'eye']) now[c].lerp(goal[c], k);
      for (let i = 0; i < 5; i++) now.n[i] += (goal.n[i] - now.n[i]) * k;
      charge += (chargeTo - charge) * (1 - Math.exp(-dt * 2.6)); u.uCharge.value = charge;
      // door
      if (door !== doorTo) {
        door = doorTo ? Math.min(1, door + dt / DOOR_TIME) : Math.max(0, door - dt / 0.8);
        if (door === 1) { resolveDoor?.(); resolveDoor = null; }
        if (door === 0) { sanctum.visible = glow.visible = puff.visible = false; u.uDoorT.value = -1; }
      }
      if (u.uDoorT.value >= 0) u.uDoorT.value += dt;
      if (u.uDoorT.value > 7) puff.visible = false;
      const crack = ease(door / 0.18) * 0.035, slide = Math.pow(ease((door - 0.2) / 0.8), 1.35), open = crack + slide * (1 - crack);
      const shake = doorTo && door < 1 && door > 0 ? Math.sin(t * 71) * 0.004 * (1 - slide * 0.6) : 0;
      leaves[0].position.set(-open * 0.94, shake, 0); leaves[1].position.set(open * 0.94, -shake, 0);
      u.uOpen.value = open;
      applyTheme();
      if (guards.update(t, dt, charge, now.eye)) key.shadow.needsUpdate = true;
      const pulse = 1 + 0.08 * Math.sin(t * 1.7);
      u.uGlow.value.setRGB(1.25, 0.47, 0.06).multiplyScalar(pulse);
      u.uShaft.value *= 1 + 0.05 * Math.sin(t * 0.6); sunSpot.intensity = 230 * u.uShaft.value;
      u.uFire.value = 0.75 + 0.25 * fireI;
      for (let i = 0; i < 2; i++) { // the fires lean towards the threshold once the door is open and become its light
        const f = fires[i], n = 0.82 + 0.1 * Math.sin(t * 11.3 + i * 2.1) + 0.07 * Math.sin(t * 17.9 + i * 4.7) + 0.05 * Math.sin(t * 5.1 + i);
        front.set((i ? 1 : -1) * 0.7, 1.1, -3.9); f.position.copy(f.userData.home).lerp(front, open); f.position.z += Math.sin(open * Math.PI) * 1.3; f.position.y += Math.sin(open * Math.PI) * 0.6;
        f.intensity = 6.5 * fireI * n * (1 - open) + 5 * open;
      }
    },
    dispose() {
      for (const o of trash) o.dispose(); key.dispose(); sunSpot.dispose(); for (const f of fires) f.dispose(); group.removeFromParent();
    },
  };
  return api;
}
