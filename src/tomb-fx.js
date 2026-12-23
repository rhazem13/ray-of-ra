// Additive and animated bits: sun shaft, light pool, dust, flames, door glow. All motion lives in the shaders.
import * as THREE from 'three';
import { rng } from './tomb-kit.js';

export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15;}`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const add = (uniforms, vertexShader, fragmentShader, extra) => new THREE.ShaderMaterial({
  uniforms, vertexShader, fragmentShader: NOISE + fragmentShader.replace('/*OUT*/', OUT), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra,
});

/** Slanted light shaft: two nested soft tubes, base at the origin, along +Y. */
export function shaft(u, height) {
  const mk = (r0, r1, k) => { const g = new THREE.CylinderGeometry(r1, r0, height, 40, 1, true).translate(0, height / 2, 0); g.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; };
  const a = mk(0.4, 0.34, 1), b = mk(0.78, 0.6, 0.3), g = new THREE.BufferGeometry(), n = a.attributes.position.count;
  for (const [name, s] of [['position', 3], ['normal', 3], ['uv', 2], ['aK', 1]]) { const f = new Float32Array(2 * n * s); f.set(a.attributes[name].array); f.set(b.attributes[name].array, n * s); g.setAttribute(name, new THREE.BufferAttribute(f, s)); }
  g.setIndex([...a.index.array, ...Array.from(b.index.array, (i) => i + n)]);
  a.dispose(); b.dispose();
  return new THREE.Mesh(g, add(u, `attribute float aK;varying vec2 vUv;varying vec3 vN,vV;varying float vK;
void main(){vUv=uv;vK=aK;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`,
  `uniform float uTime,uShaft;uniform vec3 uSun;varying vec2 vUv;varying vec3 vN,vV;varying float vK;
void main(){
  float f=abs(dot(normalize(vN),normalize(vV))); f=pow(f,2.6);
  float a=vUv.x*6.2831;
  float streak=.2+1.35*pow(fbm(vec2(sin(a)*3.4+4.,cos(a)*3.4+vUv.y*.4+uTime*.025)),1.4);
  float smoke=.7+.5*fbm(vec2(sin(a)*1.5+uTime*.02,vUv.y*6.-uTime*.05));
  float v=smoothstep(0.,.02,vUv.y)*mix(.95,.32,smoothstep(.03,.75,vUv.y));
  gl_FragColor=vec4(uSun*f*streak*smoke*v*vK*uShaft*.56,1.);
  /*OUT*/}`, { side: THREE.FrontSide }));
}

export function pool(u) {
  const g = new THREE.PlaneGeometry(4.4, 4.4).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, add(u, 'varying vec2 vP;void main(){vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    `uniform float uTime,uShaft;uniform vec3 uSun;varying vec2 vP;void main(){float r=length(vP);
  float core=smoothstep(.62,.2,r)*.3+smoothstep(.52,.4,r)*.1,halo=exp(-r*r*1.7)*.16*smoothstep(2.2,1.,r);
  float n=.8+.4*fbm(vP*3.+uTime*.05);
  gl_FragColor=vec4(uSun*(core+halo)*n*uShaft,1.);/*OUT*/}`, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = 0.006; m.renderOrder = 1; return m;
}

/** Dust. shape 'shaft': in a tube along +Y (parent it to the shaft); 'room': loose in the air. */
export function dust(u, count, shape) {
  const r = rng(shape === 'shaft' ? 3 : 4), p = new Float32Array(count * 3), s = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    if (shape === 'shaft') { const a = r() * 6.283, d = Math.sqrt(r()) * 0.42; p.set([Math.cos(a) * d, r() * 6.5, Math.sin(a) * d], i * 3); }
    else p.set([(r() - 0.5) * 8.6, r() * 4.5, -4.6 + r() * 9], i * 3);
    s[i * 2] = r(); s[i * 2 + 1] = 0.5 + r() * r() * 1.6;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
  const H = shape === 'shaft' ? '6.5' : '4.5', k = shape === 'shaft' ? '1.' : '.22';
  const m = new THREE.Points(g, add(u, `attribute vec2 aS;uniform float uTime,uPx;varying float vA;
void main(){vec3 p=position;float t=uTime*(.03+aS.x*.05);p.y=mod(p.y-t*1.3,${H});
  p.x+=sin(uTime*.23+aS.x*40.)*.13;p.z+=cos(uTime*.19+aS.x*61.)*.13;
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(aS.y*uPx*.021/-mv.z,1.,9.);
  float e=min(p.y,${H}-p.y);vA=smoothstep(0.,.5,e)*(.35+.65*pow(.5+.5*sin(uTime*(.4+aS.x)+aS.x*90.),3.))*${k};}`,
  `uniform vec3 uSun;uniform float uShaft;varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(uSun*smoothstep(.5,.0,d)*vA*(.35+uShaft)*1.5,1.);/*OUT*/}`));
  m.frustumCulled = false; return m;
}

export function flames(u, spots, y) {
  const pos = [], cor = [], idx = [], seed = [];
  spots.forEach(([x, z], i) => { for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, y - 0.1, z); cor.push(a, b); seed.push(i * 7.3 + 1); } const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(cor, 2)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, add(u, `attribute vec2 aC;attribute float aSeed;varying vec2 vC;varying float vS;
void main(){vC=aC;vS=aSeed;vec4 m=viewMatrix*vec4(position,1.);vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz+vec3(0.,.45,0.));m.xyz+=vec3(1,0,0)*aC.x*.42+up*aC.y*1.05;m.z+=.12;gl_Position=projectionMatrix*m;}`,
  `uniform float uTime,uFire;varying vec2 vC;varying float vS;void main(){
  vec2 p=vC;float t=uTime*1.5+vS;
  float n=fbm(vec2(p.x*2.6+vS,p.y*2.4-t*1.5))-.5;p.x+=n*.75*p.y;
  p.x+=sin(p.y*7.-t*3.)*.07*p.y;
  float w=mix(.6,.04,pow(max(p.y,0.),.6))*mix(.5,1.,smoothstep(0.,.2,p.y));
  float tongues=.72+.7*(fbm(vec2(p.x*4.5+vS*3.,p.y*2.-t*2.1))-.35);
  float f=smoothstep(w,w*.15,abs(p.x))*smoothstep(1.,.35,p.y/tongues)*smoothstep(.02,.16,vC.y);
  vec3 c=mix(vec3(1.,.13,.015),vec3(1.,.42,.07),smoothstep(.1,.7,f));c=mix(c,vec3(1.,.74,.34),smoothstep(.72,1.,f)*(1.-p.y));
  float coal=exp(-dot(vC*vec2(1.6,9.)-vec2(0.,.9),vC*vec2(1.6,9.)-vec2(0.,.9))*1.6)*smoothstep(0.,.1,vC.y);
  gl_FragColor=vec4((c*f*1.35+vec3(1.,.2,.03)*coal*1.1)*uFire,1.);/*OUT*/}`));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}

/** Light pouring from the opening door: stacked soft sheets plus the spill on the floor. */
export function doorLight(u) {
  const pos = [], uv = [], kind = [], idx = [], n = 9;
  const quad = (v, k) => { const o = pos.length / 3; v.forEach(([x, y, z, a, b]) => { pos.push(x, y, z); uv.push(a, b); kind.push(k); }); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let i = 0; i < n; i++) { const t = i / (n - 1), z = -4.95 + t * 2.6, w = 0.95 + t * 1.1, h = 2.0 - t * 0.55; quad([[-w, 0, z, -1, 0], [w, 0, z, 1, 0], [w, h, z, 1, 1], [-w, h, z, -1, 1]], 1 - t * 0.92); }
  quad([[-2.6, 0.012, -0.6, -2.6, 1], [2.6, 0.012, -0.6, 2.6, 1], [2.6, 0.012, -4.95, 2.6, 0], [-2.6, 0.012, -4.95, -2.6, 0]], -1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, add(u, 'attribute float aK;varying vec2 vUv;varying float vK;void main(){vUv=uv;vec4 m=modelViewMatrix*vec4(position,1.);vK=aK<0.?aK:aK*smoothstep(.55,2.,-m.z);gl_Position=projectionMatrix*m;}',
    `uniform float uTime,uOpen;varying vec2 vUv;varying float vK;void main(){float o=uOpen,a;vec3 gold=vec3(1.,.37,.06);
  if(vK<0.){float w=mix(.95,2.1,vUv.y)*max(o,.001);a=smoothstep(w,w*.55,abs(vUv.x))*pow(max(1.-vUv.y,0.),1.8)*.5*smoothstep(0.,.2,o);}
  else{float w=max(o,.001);a=smoothstep(w,w*.35,abs(vUv.x))*smoothstep(1.,.55,vUv.y)*(.5+.5*vK)*.03*vK;
    a*=.6+.8*fbm(vec2(vUv.x*7./max(w,.2),uTime*.12+vK*2.))*1.1;a*=smoothstep(0.,.1,o);}
  gl_FragColor=vec4(gold*a,1.);/*OUT*/}`, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.renderOrder = 3; return m;
}

/** Heavy dust thrown out by the moving slabs. uDoorT = seconds since the start, negative when idle. */
export function doorDust(u, count) {
  const r = rng(11), p = new Float32Array(count * 3), v = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const floor = r() < 0.6; p.set(floor ? [(r() - 0.5) * 2.4, 0.05 + r() * 0.1, -4.75 + r() * 0.2] : [(r() < 0.5 ? -1 : 1) * r() * 0.95, 1.95, -4.75], i * 3);
    v.set([(r() - 0.5) * 0.7, floor ? 0.12 + r() * 0.35 : -0.5 - r() * 0.4, 0.15 + r() * 0.6, r() * 1.5], i * 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aV', new THREE.BufferAttribute(v, 4));
  const m = new THREE.Points(g, add(u, `attribute vec4 aV;uniform float uDoorT,uPx;varying float vA;
void main(){float t=max(uDoorT-aV.w,0.);float e=1.-exp(-t*1.1);vec3 p=position+aV.xyz*e*1.5;p.y=max(p.y,.04);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
  gl_PointSize=(.25+e*.75)*uPx*.85/-mv.z;vA=uDoorT<0.?0.:smoothstep(0.,.25,t)*exp(-t*.9);}`,
  `uniform float uOpen;varying float vA;void main(){vec2 q=gl_PointCoord-.5;float d=length(q)+(.12*(fbm(gl_PointCoord*5.+vA)-.5));gl_FragColor=vec4(mix(vec3(.34,.2,.1),vec3(.8,.42,.14),uOpen),smoothstep(.5,.05,d)*vA*.085);/*OUT*/}`, { blending: THREE.NormalBlending }));
  m.frustumCulled = false; m.renderOrder = 5; m.visible = false; return m;
}

/** Interior mapping: the ray enters a box passage that slopes down with the camera's gaze, so one sees the light at its end. */
export function sanctumMaterial(u) {
  return new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: NOISE + `uniform float uOpen,uTime,uBlaze,uSlope;varying vec3 vP;void main(){
  const float L=11.;vec3 d=normalize(vP-cameraPosition);d/=max(-d.z,.05);d.y+=uSlope; // depth is now the ray parameter
  vec2 lo=vec2(-1.02,0.),hi=vec2(1.02,2.1),p=vP.xy;
  vec2 tx=(mix(lo,hi,step(0.,d.xy))-p)/(d.xy+1e-4*sign(d.xy+1e-6));
  float t=min(min(tx.x,tx.y),L);vec3 h=vec3(p+d.xy*t,t);
  float near=exp(-(L-t)*.33);
  float side=step(tx.x,tx.y);
  float rib=mix(1.,.72+.28*smoothstep(-.5,.6,cos(t*3.4)),side*smoothstep(0.,1.5,t)); // pilasters
  float slab=1.-.12*(1.-side)*smoothstep(.9,1.,cos(t*5.2));
  float corner=.6+.4*smoothstep(0.,.35,min(min(h.x-lo.x,hi.x-h.x),min(h.y-lo.y,hi.y-h.y)+.12+step(tx.y,tx.x)));
  float wall=(.17+.66*near)*rib*slab*corner*(.85+.3*fbm(h.xz*vec2(3.,1.2)+h.y*2.));
  vec2 q=p+d.xy*L-vec2(0.,1.05);float r=length(q)/(1.+2.5*uBlaze),a=atan(q.y,q.x); // everything seen against the sun at the far end
  float sun=1.15*smoothstep(.46,.3,r)+.5*exp(-r*r*1.1);
  float rays=pow(fbm(vec2(a*3.2+sin(a)*2.,uTime*.12)),2.)*.9*exp(-r*.5);
  float b=(wall+sun+rays*.8)*(.18+.82*uOpen)*(1.+2.*uBlaze);
  vec3 c=mix(vec3(.8,.15,.012),vec3(1.,.36,.045),smoothstep(.04,.7,b));c=mix(c,vec3(1.,.66,.26),smoothstep(.8,1.9,b));
  gl_FragColor=vec4(c*b*1.15,1.);
${OUT}}` });
}
