import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTomb } from './tomb.js';
import { createProps, BEAM_Y } from './props.js';
import { compileAll, drawAll, linked } from './tomb-warm.js';
import { pause } from './tomb-kit.js';
import { hire, load } from './tomb-pool.js';
import { LEVELS } from './levels.js';

const FOV = 40, BLOOM = 0.38, WALK = 4.85; // WALK: seconds from frame('exit') to pure white, just inside FINALE.white
const VIEWS = {
  play: { at: [0, 0.3, -0.6], from: [0, 9.6, 7.6], half: 4.15 },
  title: { at: [0, 1.7, -4], from: [0, 4.4, 7], half: 3.4 },
  door: { at: [0, 1.5, -4.6], from: [0, 6.2, 6.2], half: 3.4 },
};

/** `level` = the one that is shown first: only its board is waited for, the others are baked behind the title. */
export async function createWorld(canvas, { quality, calm = false, level, onProgress }) {
  hire();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = import.meta.env?.DEV ?? false; // reading the logs stalls until every shader is compiled
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050302);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);

  // Workers bake while the driver compiles; see tomb-pool.js and tomb-warm.js.
  await pause();
  const tomb = createTomb(THREE, { quality, calm, renderer, camera, boards: (level ? [level] : LEVELS).map((l) => [l.w, l.h]) });
  await pause();
  const props = createProps(THREE, { quality, renderer });
  await pause();
  scene.add(tomb.group, props.group);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality === 'low' ? 2 : 4 }); // no stencil buffer: it halves the frame rate on integrated AMD chips
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM, 0.5, 1.0);
  composer.addPass(bloom);
  const out = new OutputPass(), light = out.uniforms; // the last pass also paints the white of the way out, after tone mapping, so the desert can start from the same colour
  light.uWhite = { value: 0 }; light.uDoor = { value: new THREE.Vector3(0.5, 0.5, 1) };
  out.material.fragmentShader = out.material.fragmentShader.replace('void main() {', 'uniform float uWhite;uniform vec3 uDoor;void main() {').replace(/}\s*$/, `
    float w = clamp(uWhite*2.2 - length((vUv - uDoor.xy)*vec2(uDoor.z, 1.))*1.2, 0., 1.);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1., .957, .863), w*w*(3. - 2.*w)); }`);
  composer.addPass(out);

  // Camera: each view keeps `half` world units visible either side of the centre, whatever the screen shape.
  const cur = { at: new THREE.Vector3(), from: new THREE.Vector3() };
  const goal = { at: new THREE.Vector3(), from: new THREE.Vector3() };
  const dir = new THREE.Vector3(), start = { at: new THREE.Vector3(), from: new THREE.Vector3() }, { lerp, clamp, smoothstep } = THREE.MathUtils;
  let walk = -1; // clock time at which the walk out began
  let view = 'title';
  function frame(name, snap) {
    if (name === 'exit') { view = name; walk = -1; start.at.copy(cur.at); start.from.copy(cur.from); return; }
    if (view === 'exit') { snap = true; camera.fov = FOV; camera.updateProjectionMatrix(); renderer.toneMappingExposure = 1; bloom.strength = BLOOM; light.uWhite.value = 0; tomb.leave(null); }
    view = name;
    const v = VIEWS[name];
    goal.at.fromArray(v.at);
    dir.fromArray(v.from).sub(goal.at);
    const base = dir.length();
    const need = v.half / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    goal.from.copy(goal.at).addScaledVector(dir.normalize(), Math.max(base, need));
    if (snap) { cur.at.copy(goal.at); cur.from.copy(goal.from); }
  }

  /** The way out: over the board, down to eye height, between the guardians and into the light. */
  function stroll(t, calm) {
    if (walk < 0) walk = t;
    const s = Math.min(t - walk, WALK), k = s / WALK, soft = 1.3, u = (s < soft ? s * s / (2 * soft) : s - soft / 2) / (WALK - soft / 2); // a slow first step, then an even pace
    const z = lerp(start.from.z, -4.35, u), step = calm ? 0 : smoothstep(s, 0.4, 1.6) * (1 - smoothstep(k, 0.8, 1));
    const height = lerp(1.36, 1.95, smoothstep(z, -4.4, -1.8)) + (start.from.y - 1.95) * Math.pow(clamp((z + 1.6) / (start.from.z + 1.6), 0, 1), 1.5); // clears the pieces, then stoops under the lintel
    cur.from.set(lerp(start.from.x, 0, smoothstep(u, 0, 0.5)) + Math.sin(s * 5.2) * 0.022 * step, height + Math.abs(Math.sin(s * 5.2)) * 0.026 * step, z);
    dir.set(0, 1.28, -9); cur.at.lerpVectors(start.at, dir, smoothstep(u, 0, 0.7));
    camera.fov = lerp(FOV, camera.aspect < 1 ? 72 : 58, smoothstep(u, 0, 0.8)); camera.updateProjectionMatrix();
    renderer.toneMappingExposure = 1 + 1.7 * smoothstep(k, 0.35, 0.95) ** 2; bloom.strength = BLOOM + 0.5 * smoothstep(k, 0.3, 0.95);
    light.uWhite.value = smoothstep(k, 0.7, 1);
    tomb.leave(k);
  }

  const maxRatio = Math.min(devicePixelRatio || 1, quality === 'low' ? 1.5 : 2);
  let ratio = maxRatio;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (view !== 'exit') frame(view, true);
  }

  // Adaptive resolution: if a second of frames runs slow, render fewer pixels.
  let slow = 0, frames = 0;
  function adapt(dt) {
    if (dt > 0.25) return; // tab switch
    slow += dt; frames++;
    if (slow < 1) return;
    const fps = frames / slow;
    slow = frames = 0;
    if (fps < 48 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.85); resize(); }
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3(), px = { x: 0, y: 0 };
  let lookX = 0, lookY = 0, sx = 0, sy = 0;

  resize();
  let shaders = 0, draws = 0;
  const report = () => onProgress(0.5 * (load.done / Math.max(1, load.asked)) + 0.3 * shaders + 0.2 * draws);
  load.onDone = report;
  await compileAll(renderer, scene, camera, composer);
  await Promise.all([tomb.ready, props.ready, linked(renderer, { onProgress(p) { shaders = Math.max(shaders, p); report(); } })]);
  await drawAll(renderer, scene, camera, composer, [...tomb.textures, ...props.textures], (p) => { draws = p; report(); });
  load.onDone = null;
  if (level) (async () => { // the other boards, behind the title: one upload per frame
    for (const l of LEVELS) {
      const { material, userData } = tomb.prepare(l.w, l.h); await userData.ready;
      for (const k of ['map', 'normalMap', 'roughnessMap']) { await new Promise(requestAnimationFrame); renderer.initTexture(material[k]); }
    }
  })();

  return {
    renderer, tomb, props, resize, frame,
    get ratio() { return ratio; },
    look(x, y) { lookX = x; lookY = y; },
    pick(clientX, clientY) {
      ndc.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(props.pickables, false)[0]?.object.userData.itemId ?? null;
    },
    /** Where a board cell sits on screen, in CSS pixels. */
    toScreen(level, item) {
      v3.set(item.x - (level.w - 1) / 2, BEAM_Y, item.y - (level.h - 1) / 2).project(camera);
      px.x = (v3.x + 1) / 2 * innerWidth; px.y = (1 - v3.y) / 2 * innerHeight;
      return px;
    },
    render(t, dt, calm) {
      const k = 1 - Math.exp(-dt * (view === 'door' ? 1.3 : 2.6)), still = calm || view === 'exit';
      if (view === 'exit') stroll(t, calm); else { cur.at.lerp(goal.at, k); cur.from.lerp(goal.from, k); }
      const s = 1 - Math.exp(-dt * 4);
      sx += ((still ? 0 : lookX) - sx) * s; sy += ((still ? 0 : lookY) - sy) * s;
      camera.position.copy(cur.from);
      camera.position.x += sx * 0.45; camera.position.y -= sy * 0.25;
      camera.lookAt(cur.at);
      if (view === 'exit') { camera.updateMatrixWorld(); v3.set(0, 1.15, -5).project(camera); light.uDoor.value.set((v3.x + 1) / 2, (v3.y + 1) / 2, camera.aspect); }
      tomb.update(t, dt); props.update(t, dt);
      composer.render(dt);
      adapt(dt);
    },
  };
}
