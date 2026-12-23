// Getting a renderer warm without freezing the page: shaders are compiled in parallel by the driver, nothing is
// drawn before they are linked, uploads and first draws are spread over many short slices.
import * as THREE from 'three';
import { pause } from './tomb-kit.js';

/** Run fn with every draw replaced by a compile, so all the programs that it needs start compiling at once. */
export function rehearse(renderer, fn) {
  const draw = renderer.render;
  renderer.render = (scene, camera) => { renderer.compile(scene, camera); };
  try { return fn(); } finally { renderer.render = draw; }
}

/** Resolves when the driver has linked all programs whose name passes. */
export async function linked(renderer, { only = '', onProgress } = {}) {
  for (;;) {
    const all = renderer.info.programs.filter((p) => p.name.startsWith(only)), left = all.filter((p) => !p.isReady()).length;
    onProgress?.(1 - left / Math.max(1, all.length));
    if (!left) return;
    await new Promise((r) => setTimeout(r, 8));
  }
}

let pmrem = null, users = 0;
/**
 * Equirectangular map -> prefiltered environment. The render target is there at once, so that materials can compile
 * against it; `done` resolves when it is filled. `painted` = promise that the equirect has its pixels (its size must be set).
 */
export function prefilter(renderer, equirect, painted) {
  pmrem ??= new THREE.PMREMGenerator(renderer); users++;
  const target = rehearse(renderer, () => pmrem.fromEquirectangular(equirect));
  const done = Promise.all([painted, linked(renderer, { only: 'PMREM' })]).then(pause).then(() => {
    pmrem.fromEquirectangular(equirect, target);
    if (!--users) { pmrem.dispose(); pmrem = null; }
  });
  return { target, done };
}

/** A shape with no triangles for meshes that wait for theirs. It has normals because the shader depends on that. */
export const nothing = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([], 3));

const drawn = (scene) => { const list = []; scene.traverse((o) => { if (o.isMesh || o.isPoints) list.push(o); }); return list; };

/** Start compiling everything that the scene, its shadow and the passes will ever use. */
export async function compileAll(renderer, scene, camera, composer) {
  const seen = new Set(), g = nothing(), depth = new THREE.MeshDepthMaterial({ side: THREE.BackSide });
  const one = (o) => { renderer.setRenderTarget(composer.readBuffer); renderer.compile(o, camera, scene); renderer.setRenderTarget(null); };
  for (const o of drawn(scene)) {
    if (!seen.has(o.material)) { seen.add(o.material); one(o); await pause(); }
    if (o.customDepthMaterial && !seen.has(o.customDepthMaterial)) { seen.add(o.customDepthMaterial); one(new THREE.Mesh(g, o.customDepthMaterial)); }
  }
  one(new THREE.Mesh(g, new THREE.MeshDepthMaterial({ side: THREE.BackSide, map: new THREE.Texture() }))); // the shadow pass hands the caster's map to its material: another program
  one(new THREE.InstancedMesh(g, depth, 1)); await pause();
  rehearse(renderer, () => composer.render(0));
}

let ahead = null;
/** Resolves when the GPU has at most the newest job left, or after some 40 ms: with a full queue the next upload would block the page, on a busy GPU waiting for good would keep the title away. */
async function drained(gl) {
  const sync = ahead; ahead = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  if (!sync) return;
  for (let i = 0; i < 8 && !gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise((r) => setTimeout(r, 2));
  gl.deleteSync(sync);
}

/** Upload textures and geometry and draw every object once, a little at a time. Needs linked programs and finished geometry. */
export async function drawAll(renderer, scene, camera, composer, textures, onProgress) {
  const list = drawn(scene), was = list.map((o) => [o.visible, o.frustumCulled, o.count]);
  let n = 0; const total = textures.length + list.length + renderer.info.programs.length, step = () => { onProgress(++n / total); return pause(); };
  for (const p of renderer.info.programs) { p.getUniforms(); p.getAttributes(); await step(); }
  const gl = renderer.getContext();
  for (const t of textures) { renderer.initTexture(t); await drained(gl); await step(); }
  for (const o of list) { o.visible = false; o.frustumCulled = false; if (o.isInstancedMesh) o.count = Math.max(1, o.count); }
  for (const o of list) {
    o.visible = true; renderer.setRenderTarget(composer.readBuffer); renderer.render(scene, camera); renderer.setRenderTarget(null); o.visible = false;
    await drained(gl); await step();
  }
  list.forEach((o, i) => { [o.visible, o.frustumCulled] = was[i]; if (o.isInstancedMesh) o.count = was[i][2]; });
  scene.traverse((o) => { if (o.castShadow && o.isLight) o.shadow.needsUpdate = true; });
  composer.render(0); await drained(gl); await drained(gl); gl.deleteSync(ahead); ahead = null;
}
