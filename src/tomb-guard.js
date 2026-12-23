// The two Anubis guardians: heads that turn on their necks, burning eyes, the aura. The stone is bent in the vertex
// shader (weight aMat.y), so there is no seam at the neck. Interface: setGaze, alert, and what tomb.js passes to update().
import * as THREE from 'three';
import { FLOOR_Y, rng } from './tomb-kit.js';
import { add, NOISE } from './tomb-fx.js';

const X = 2.5, Z = -4.43, SX = 1.06, SY = 1.08, SZ = 0.88; // where they sit; the left one is the mirror image of the right one
const REST = 0.72; // yaw of the sculpted pose (tomb-geo TURN), away from the door
const IN = -0.98, OUT = 0.8; // how far a head turns: towards the door, towards the side wall
const HOLD = 1.2, WATCH = 6, BORED = 10; // seconds: gaze kept after setGaze(null), board watched after a new level, same spot stared at

export const BEND = `
vec3 bend(vec3 v,float y,float w,vec3 h){ // h = yaw, pitch (+ is down), roll on top of the sculpted pose
  const vec3 R=vec3(.7518,0.,.6594),F=vec3(-.6594,0.,.7518);
  float n=w*smoothstep(1.58,1.84,y),a=dot(v,R),b=v.y,c=dot(v,F),s=sin(h.y*n),k=cos(h.y*n),t=b;
  b=t*k-c*s;c=c*k+t*s;s=sin(h.z*n);k=cos(h.z*n);t=a;a=t*k-b*s;b=b*k+t*s;
  v=R*a+F*c;v.y=b;s=sin(h.x*w);k=cos(h.x*w);return vec3(k*v.x-s*v.z,v.y,k*v.z+s*v.x);}
const vec3 NECK=vec3(0.,1.84,-.18);
`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smoke = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }; // colour adds light, alpha takes it away

export function createGuardians({ u, mat, put, shape, smoke: hull, group, camera, calm, low }) {
  const heads = [new THREE.Vector3(), new THREE.Vector3()], eyes = [new THREE.Color(), new THREE.Color()];
  const g = { uTime: u.uTime, uPx: u.uPx, uHeads: { value: heads }, uEyes: { value: eyes }, uAura: { value: [0, 0] }, uHurt: { value: [9, 9] }, uTint: { value: new THREE.Color() }, uBreath: { value: 0 } };
  const place = (o, s) => { o.position.set(s * X, FLOOR_Y, Z); o.scale.set(-s * SX, SY, SZ); o.updateMatrix(); return o; };

  const statues = [-1, 1].map((s, i) => {
    const own = { uHead: { value: heads[i] }, uEye: { value: eyes[i] }, uTint: g.uTint, uBreath: g.uBreath, uVeil: { value: 0 } };
    const o = place(put(shape, mat(null, { rim: 1, sculpt: own }), { cast: true }), s);
    // the static shadow map needs the same bend
    const depth = o.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.BackSide });
    depth.onBeforeCompile = (p) => { p.uniforms.uHead = own.uHead; p.vertexShader = 'attribute vec4 aMat;uniform vec3 uHead;' + BEND + p.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=bend(position-NECK,position.y,aMat.y,uHead)+NECK;'); };
    depth.customProgramCacheKey = () => 'guard';
    // aura, close: the statue's own shape blown up a little: its far side, so the statue covers it
    const shell = place(put(hull, new THREE.ShaderMaterial({ ...smoke, transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { ...own, uTime: g.uTime, uSeed: { value: i * 4.7 } },
      vertexShader: 'attribute vec4 aMat;uniform vec3 uHead;uniform float uTime,uVeil,uSeed;varying vec3 vN,vV,vP;varying float vT;' + NOISE + BEND + `void main(){
  float y=position.y;vec3 n=normalize(bend(normal,y,aMat.y,uHead)),p=bend(position-NECK,y,aMat.y,uHead)+NECK;vP=p;
  float lick=fbm(vec2(p.x*4.+p.z*3.+uSeed,p.y*2.4-uTime*.55)),th=(.005+.19*lick*lick*lick)*smoothstep(.3,1.4,y)*min(uVeil,1.1);
  p+=n*th;p.y+=th*1.2*max(n.y+.35,0.);vT=smoothstep(.75,.35,lick);
  vec4 m=modelViewMatrix*vec4(p,1.);vN=normalMatrix*n;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      fragmentShader: NOISE + `uniform float uTime,uVeil,uSeed;uniform vec3 uTint;varying vec3 vN,vV,vP;varying float vT;void main(){
  float f=abs(dot(normalize(vN),normalize(vV))),n=fbm(vec2(vP.x*7.+vP.z*4.+uSeed,vP.y*4.-uTime*.8));
  float body=smoothstep(.02,.7,f)*smoothstep(.35,1.1,vP.y)*min(uVeil,1.3)*vT,edge=smoothstep(.0,.3,f)*smoothstep(.95,.25,f);
  gl_FragColor=vec4(uTint*mix(vec3(.9,.42,.6),vec3(1.),n)*(.1+2.2*n*n)*edge*body*.8,min(body*(.45+.7*n),.95));}` }), { receive: false }), s);
    shell.renderOrder = 0.6;
    return own;
  });

  // aura, far: smoke with thin burning threads that climbs the wall behind them (both in one draw)
  const quad = (list, k, d) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); q.setAttribute(k, new THREE.Float32BufferAttribute(d, 3)); return q; };
  const pos = [], q = [], idx = [];
  for (const i of [0, 1]) { for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push((i ? X : -X) + a * 1.05, 0.55 + b * 3, Z - 0.3); q.push(a, b, i); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const veil = new THREE.Mesh(quad(pos, 'aQ', q).setIndex(idx), add(g, 'attribute vec3 aQ;varying vec3 vQ;void main(){vQ=aQ;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    `uniform float uTime,uAura[2];uniform vec3 uTint;varying vec3 vQ;void main(){
  float A=vQ.z<.5?uAura[0]:uAura[1],s=vQ.z*9.;vec2 p=vec2(vQ.x*1.05,vQ.y*3.);
  p.x+=(fbm(vec2(p.x*1.6+s,p.y*1.3-uTime*.22))-.5)*.75*smoothstep(.2,2.6,p.y);
  float w=mix(.86,.3,smoothstep(.5,3.,p.y)),env=smoothstep(w,w*.25,abs(p.x))*smoothstep(0.,.7,vQ.y*3.)*smoothstep(1.,.45,vQ.y);
  float n=fbm(vec2(p.x*2.3+s,p.y*1.5-uTime*.34)),r=1.-abs(2.*fbm(vec2(p.x*3.4+s*2.,p.y*1.15-uTime*.42)+n*.7)-1.);
  float body=smoothstep(.25,.75,n)*env;r=pow(r,9.)*env;
  gl_FragColor=vec4(uTint*mix(vec3(.9,.42,.6),vec3(1.),r)*(r*1.1+body*.06)*A,min(body*A*1.15,.9));}`, smoke));
  veil.renderOrder = 0.5;

  // embers, neck dust and the light of the eyes (one draw): aP = where, aK = kind (0, 1, 2), statue, random
  const rand = rng(21), n = low ? 26 : 60, dust = low ? 14 : 30, spots = [], info = [];
  for (const i of [0, 1]) {
    for (let k = 0; k < n; k++) { spots.push((rand() - 0.5) * 1.15, 0.8 + rand() * 1.3, -0.3 + rand() * 0.45); info.push(0, i, rand()); }
    for (let k = 0; k < dust; k++) { const a = rand() * 6.283; spots.push(Math.cos(a) * 0.23, 1.5 + rand() * 0.14, -0.16 + Math.sin(a) * 0.2); info.push(1, i, rand()); }
    for (const e of [-1, 1]) { const c = Math.cos(REST), s = Math.sin(REST), x = e * 0.115, z = 0.06 + 0.18; spots.push(c * x - s * z, 1.972, c * z + s * x - 0.18); info.push(2 + e * 0.1, i, 0); }
  }
  const motes = new THREE.Points(quad(spots, 'aK', info), add(g, `attribute vec3 aK;uniform vec3 uHeads[2],uEyes[2],uTint;uniform float uTime,uPx,uAura[2],uHurt[2];varying vec4 vC;varying float vK;
${BEND}void main(){bool one=aK.y>.5;vec3 h=one?uHeads[1]:uHeads[0],p=position;float A=one?uAura[1]:uAura[0],t=one?uHurt[1]:uHurt[0],r=aK.z,size;vK=aK.x;
  if(aK.x<.5){float k=fract(uTime*(.1+.09*r)+r*17.3);p.y+=k*1.35;p.x+=sin(uTime*.7+r*40.)*.09+(p.x)*k*.25;size=.018+.018*fract(r*7.);
    vC=vec4(uTint*2.2*smoothstep(0.,.12,k)*pow(1.-k,1.5)*(.55+.45*sin(uTime*(5.+r*6.)+r*60.))*step(r,A*.85)*min(A,1.),0.);}
  else if(aK.x<1.5){float k=max(t-r*.25,0.);vec3 o=normalize(vec3(p.x,.0,p.z+.16));p+=o*(1.-exp(-k*3.))*(.1+.16*r);p.y+=.05*sin(min(k*5.,3.14))-k*k*(.22+.3*r);size=.06+.13*(1.-exp(-k*2.));
    float a=smoothstep(0.,.05,k)*exp(-k*2.4)*step(k,3.);vC=vec4(vec3(.30,.2,.13)*a*.5,a*.45);}
  else{p=bend(p-NECK,p.y,1.,h)+NECK;vec3 e=bend(vec3(sign(aK.x-2.)*.7518-.3,.15,sign(aK.x-2.)*.6594+.35),2.,1.,h);
    float s=one?-1.:1.;vec3 w=normalize(vec3(e.x*s,e.y,e.z)),c=normalize(cameraPosition-vec3(p.x*s+(one?${X}:-${X}),p.y,p.z-4.43));
    size=.5;vC=vec4((one?uEyes[1]:uEyes[0])*smoothstep(.1,.75,dot(w,c))*smoothstep(1.,5.,distance(cameraPosition,vec3(p.x*s,p.y,p.z-4.43))),0.);}
  vec4 m=viewMatrix*vec4(p.x*(one?-${SX}:${SX})+(one?${X}:-${X}),p.y*${SY}+(${FLOOR_Y}),p.z*${SZ}+(${Z}),1.);gl_Position=projectionMatrix*m;gl_PointSize=max(size*uPx*1.37/-m.z,1.5);
  if(aK.x>1.5)gl_Position.z-=.004*gl_Position.w;}`,
  `varying vec4 vC;varying float vK;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q),a;if(r>1.)discard;
  if(vK>1.5)a=exp(-r*r*70.)*.35+(exp(-r*8.)*.2+exp(-abs(q.y)*34.)*exp(-abs(q.x)*4.5)*.24)*(1.-r);else a=smoothstep(1.,vK>.5?0.:.2,r);
  gl_FragColor=vC*a;}`, smoke));
  motes.frustumCulled = false; motes.renderOrder = 2.5;
  group.add(veil, motes);

  // --- behaviour. Nothing below allocates.
  const st = heads.map(() => ({ yaw: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, ay: 0, ap: 0, ar: 0, ty: 0, tp: 0, tr: 0, lag: 0, drawnY: 0, drawnP: 0, eye: 0, red: 0 }));
  let clock = 0, levels = 0, on = false, gx = 0, gz = 0, seen = -99, left = -99, watch = -99, hurt = -99, hx = 0, hz = 0, door = -1, flash = 0, leaving = -1;
  let who = 1, glance = calm ? Infinity : 1.3, until = 0;

  /** Turn statue i towards a point in the room. */
  function face(i, x, y, z, roll) {
    const s = i ? 1 : -1, dx = x - s * X, dz = z - Z, h = st[i];
    h.ty = clamp(Math.atan2((dx * s) / SX, dz / SZ), IN, OUT) - REST;
    h.tp = clamp(Math.atan2(2.05 - y, Math.hypot(dx, dz)) - 0.2, -0.3, 0.3); h.tr = roll;
  }
  function decide(i) {
    const h = st[i]; h.ty = h.tp = h.tr = 0;
    if (calm) return;
    if (leaving >= 0) { face(i, camera.position.x, camera.position.y, camera.position.z, 0); h.ty = Math.max(IN - REST, h.ty - 0.55); h.tp += (0.3 - h.tp) * soft(0.28, 0.5, leaving); } // eyes on the one who leaves, then a farewell
    else if (door >= 0) { face(i, 0, 1.2, -5, 0); h.tp = door < 1.35 ? 0.27 : -0.26; } // bow to the opening door, then rise with the light
    else if (clock - hurt < 1.7) face(i, hx, 0.5, hz, 0);
    else if ((on && clock - seen < BORED) || (!on && clock - left < HOLD)) face(i, gx, 0.35, gz, i ? 0.05 : -0.05);
    else if (clock - watch < WATCH) face(i, 0, 0.3, 0.4, 0);
    else if (i === who && clock < until) { face(i, camera ? camera.position.x : 0, 1, camera ? camera.position.z : 7, i ? 0.1 : -0.1); h.ty += 0.36; h.tp = 0.05; } // a sidelong look from under the brow: straight into the lens a jackal is all nose
  }

  return {
    setGaze(x, z) {
      if (x == null) { if (on) left = clock; on = false; return; }
      if (!on || x !== gx || z !== gz) seen = clock;
      on = true; gx = x; gz = z;
    },
    alert(x, z) { hurt = clock; hx = x; hz = z; },
    newLevel() { if (levels++) watch = clock; hurt = left = -99; on = false; }, // the first one is loaded behind the title
    lit() { flash = 1; },
    setDoor(open) { door = open ? 0 : -1; },
    leave(k) {
      if (k == null && leaving >= 0) st.forEach((h, i) => { for (const n in h) h[n] = 0; heads[i].set(0, 0, 0); });
      leaving = k ?? -1;
    },
    /** charge 0..1, tint = colour of eyes and aura. Returns true when the shadow map has to follow. */
    update(t, dt, charge, tint) {
      clock += dt; if (door >= 0) door += dt;
      flash *= Math.exp(-dt * 1.6);
      if (clock > glance && door < 0) { if (clock > until) until = clock + 2.6; if (clock > glance + 2.5) { who = 1 - who; glance = clock + 12 + Math.random() * 13; until = 0; } }
      const sting = clock - hurt, full = soft(0.4, 2, door); let moved = false;
      g.uTint.value.copy(tint); g.uBreath.value = calm ? 0 : 0.0045 * Math.sin(t * 1.15);
      for (let i = 0; i < 2; i++) {
        const h = st[i], fast = sting < 1.7 && door < 0 && !calm;
        const py = h.ty, pp = h.tp; decide(i);
        if (h.lag <= 0 && Math.abs(h.ty - py) + Math.abs(h.tp - pp) > 0.08 && !fast) h.lag = i === who ? 0.08 : 0.34; // they never move as one
        h.lag -= dt;
        const soak = fast ? 1 - Math.exp(-dt * 30) : h.lag > 0 ? 0 : 1 - Math.exp(-dt * 3.2);
        h.ay += (h.ty - h.ay) * soak; h.ap += (h.tp - h.ap) * soak; h.ar += (h.tr - h.ar) * soak;
        const w = fast ? 13 - i * 2 : 3.4, z = fast ? 0.62 : 1, max = fast ? 7 : leaving >= 0 ? 1.7 : 1.15; // heavy spring with a speed limit
        h.vy = clamp(h.vy + (w * w * (h.ay - h.yaw) - 2 * w * z * h.vy) * dt, -max, max); h.yaw += h.vy * dt;
        h.vp = clamp(h.vp + (w * w * (h.ap - h.pitch) - 2 * w * z * h.vp) * dt, -max, max); h.pitch += h.vp * dt;
        h.vr += (w * w * (h.ar - h.roll) - 2 * w * z * h.vr) * dt; h.roll += h.vr * dt;
        heads[i].set(h.yaw + Math.sin(t * 53 + i) * 0.0022 * Math.min(1, Math.abs(h.vy) * 1.6), h.pitch, h.roll); // stone grinding on stone
        if (Math.abs(h.yaw - h.drawnY) + Math.abs(h.pitch - h.drawnP) > (low ? 0.03 : 0.012)) { h.drawnY = h.yaw; h.drawnP = h.pitch; moved = true; }

        const awake = i === who && clock < until && door < 0 && !calm ? 1 : 0, rage = calm ? soft(0, 0.3, sting) * soft(1.6, 0.6, sting) * 0.6 : soft(0, 0.07, sting) * soft(1.35, 0.55, sting);
        const ember = 0.1 + 0.035 * Math.sin(t * 1.9 + i * 2) + 0.02 * Math.sin(t * 5.3 + i * 5);
        const want = ember + 0.62 * charge + 0.5 * awake + 0.55 * flash + 0.85 * full;
        h.eye += (want - h.eye) * (1 - Math.exp(-dt * 3.2)); h.red = rage;
        const e = eyes[i]; e.copy(tint).multiplyScalar(h.eye * 1.7 * (1 - rage)); e.r += 3.4 * rage; e.g += 0.05 * rage; e.b += 0.03 * rage;
        const aura = 0.5 + 0.05 * Math.sin(t * 0.8 + i * 2.4) + 0.62 * charge + 0.18 * awake + 0.35 * flash + 0.35 * full + 0.75 * rage;
        const v = statues[i].uVeil; v.value += (aura - v.value) * (1 - Math.exp(-dt * (rage > 0.1 ? 9 : 2))); g.uAura.value[i] = v.value;
        g.uHurt.value[i] = calm ? 9 : Math.min(sting, 9);
      }
      return moved;
    },
  };
}
