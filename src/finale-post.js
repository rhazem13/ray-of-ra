// The finish: bloom, shafts of light from the sun, the game's film curve (ACES), vignette, grain, the white at the start, dissolves.
import * as THREE from 'three';
import { HASH } from './finale-glsl.js';
import { FULL, triangle } from './finale-things.js';

const BRIGHT = `varying vec2 vUv;uniform sampler2D tMap;uniform vec2 uTexel;
vec4 tap(vec2 o){vec3 c=min(texture2D(tMap,vUv+o*uTexel).rgb,24.);if(!(c.r+c.g+c.b>=0.))c=vec3(0.);float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.,l);return vec4(c,1.)/(1.+l);}
void main(){vec4 s=tap(vec2(-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.));gl_FragColor=vec4(s.rgb/s.a,1.);}`;
const DOWN = `varying vec2 vUv;uniform sampler2D tMap;uniform vec2 uTexel;
void main(){vec3 c=texture2D(tMap,vUv).rgb*4.;c+=texture2D(tMap,vUv-uTexel).rgb+texture2D(tMap,vUv+uTexel).rgb+texture2D(tMap,vUv+uTexel*vec2(1.,-1.)).rgb+texture2D(tMap,vUv+uTexel*vec2(-1.,1.)).rgb;gl_FragColor=vec4(c/8.,1.);}`;
const UP = `varying vec2 vUv;uniform sampler2D tMap;uniform vec2 uTexel;
void main(){vec2 a=uTexel,b=uTexel*.5;vec3 c=texture2D(tMap,vUv+vec2(-a.x,0.)).rgb+texture2D(tMap,vUv+vec2(a.x,0.)).rgb+texture2D(tMap,vUv+vec2(0.,-a.y)).rgb+texture2D(tMap,vUv+vec2(0.,a.y)).rgb;
  c+=2.*(texture2D(tMap,vUv+b).rgb+texture2D(tMap,vUv-b).rgb+texture2D(tMap,vUv+vec2(b.x,-b.y)).rgb+texture2D(tMap,vUv+vec2(-b.x,b.y)).rgb);gl_FragColor=vec4(c/12.*.92,1.);}`;
/** Smears what is bright near the sun away from it; two rounds make 100+ taps out of 20. */
const SHAFT = `varying vec2 vUv;uniform sampler2D tMap;uniform vec3 uAt;uniform float uStep,uFirst;
void main(){vec2 d=(uAt.xy-vUv)*uStep;vec3 c=vec3(0.);float w=0.;for(int i=0;i<10;i++){vec2 q=vUv+d*float(i);vec3 s=min(textureLod(tMap,q,0.).rgb,9.);if(uFirst>.5){vec2 r=(q-uAt.xy)*vec2(uAt.z,1.);s*=exp(-dot(r,r)*90.);}float k=1.-float(i)*.105;k*=k;c+=s*k;w+=k;}gl_FragColor=vec4(c/w,1.);}`;
const FINISH = HASH + `varying vec2 vUv;uniform sampler2D tMap,tBloom,tShaft,tHold;uniform vec4 uWhite;uniform float uSeed,uShafts,uGrain,uMix,uAspect,uBloom;
vec3 curve(vec3 v){vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return a/b;}
vec3 film(vec3 c){const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);return clamp(O*curve(I*(c/.6)),0.,1.);}
void main(){
  vec3 c=texture2D(tMap,vUv).rgb;if(!(c.r+c.g+c.b>=0.))c=vec3(0.);
  c+=texture2D(tBloom,vUv).rgb*uBloom+texture2D(tShaft,vUv).rgb*uShafts*vec3(1.,.80,.52);
  vec2 q=vUv-.5;c*=1.-.42*smoothstep(.10,.62,dot(q,q));
  c=film(c);
  c=mix(12.92*c,1.055*pow(max(c,1e-6),vec3(.41667))-.055,step(.0031308,c));
  float l=dot(c,vec3(.2126,.7152,.0722));
  if(uMix>.001)c=mix(c,texture2D(tHold,vUv).rgb,uMix);
  if(uWhite.a>.0005){vec2 r=(vUv-vec2(.5,.52))*vec2(uAspect,1.)/max(uAspect,1.)*2.2;float k=clamp(uWhite.a*1.9-.9*exp(-dot(r,r)*1.4),0.,1.);k=k*k*(3.-2.*k);vec3 w=pow(vec3(k),vec3(.55,.95,1.9));c=1.-(1.-c*(1.-k*.6))*(1.-w*uWhite.rgb);}
  vec2 px=gl_FragCoord.xy+uSeed*61.7;float g=h21(px)-.5,r=h21(px+113.)-h21(px+271.);
  c+=g*uGrain*(1.-.6*l)+r/255.;
  gl_FragColor=vec4(c,1.);}`;

export function createPost(renderer, { low }) {
  const LEVELS = low ? 5 : 6, HDR = { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false };
  const picture = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 2 : 4 });
  const blooms = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, HDR)), shafts = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, HDR));
  const hold = new THREE.WebGLRenderTarget(4, 4, { generateMipmaps: false, depthBuffer: false }); // a finished frame, for dissolves
  const pass = (fragmentShader, uniforms = {}, o) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms: { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const at = { value: new THREE.Vector3(0.5, 0.5, 1) };
  const bright = pass(BRIGHT), down = pass(DOWN), up = pass(UP, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), shaft = pass(SHAFT, { uAt: at, uStep: { value: 0 }, uFirst: { value: 0 } });
  const finish = pass(FINISH, { tBloom: { value: blooms[0].texture }, tShaft: { value: shafts[1].texture }, tHold: { value: hold.texture }, uWhite: { value: new THREE.Vector4(1, 0.965, 0.89, 0) }, uSeed: { value: 0 }, uShafts: { value: 0 }, uGrain: { value: 0.028 }, uMix: { value: 0 }, uAspect: { value: 1 }, uBloom: { value: 0.12 } });
  const sheet = new THREE.Mesh(triangle(), finish), flat = new THREE.Scene(), eye = new THREE.Camera(); sheet.frustumCulled = false; flat.add(sheet);
  const draw = (m, target, source) => {
    sheet.material = m; if (source) { m.uniforms.tMap.value = source.texture; m.uniforms.uTexel.value.set(1 / source.width, 1 / source.height); }
    renderer.setRenderTarget(target); renderer.render(flat, eye);
  };
  return {
    picture, at: at.value, finish, uniforms: finish.uniforms, hold, draw,
    materials: [bright, down, up, shaft, finish], sheet, flat, eye,
    setSize(w, h) {
      picture.setSize(w, h); hold.setSize(w, h); finish.uniforms.uAspect.value = at.value.z = w / h;
      let a = w, b = h; for (const t of blooms) { a = Math.max(2, Math.ceil(a / 2)); b = Math.max(2, Math.ceil(b / 2)); t.setSize(a, b); }
      for (const t of shafts) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    },
    run(target) {
      draw(bright, blooms[0], picture);
      for (let i = 1; i < LEVELS; i++) draw(down, blooms[i], blooms[i - 1]);
      if (finish.uniforms.uShafts.value > 0.002) {
        const s = shaft.uniforms; s.uFirst.value = 1; s.uStep.value = 0.1; draw(shaft, shafts[0], blooms[1]); s.uFirst.value = 0; s.uStep.value = 0.0105; draw(shaft, shafts[1], shafts[0]);
      }
      for (let i = LEVELS - 1; i > 0; i--) draw(up, blooms[i - 1], blooms[i]);
      finish.uniforms.tHold.value = target === hold ? null : hold.texture; draw(finish, target, picture); // never read what is being written
    },
    dispose() { for (const t of [picture, hold, ...blooms, ...shafts]) t.dispose(); for (const m of [bright, down, up, shaft, finish]) m.dispose(); sheet.geometry.dispose(); },
  };
}
