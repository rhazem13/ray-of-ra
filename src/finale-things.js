// What stands, flows and flies in the ending. Each maker returns meshes with their own small shader on the shared light (finale-glsl.js).
import * as THREE from 'three';
import { AIR, HASH, LIGHT } from './finale-glsl.js';
import { rng } from './tomb-kit.js';

export const FULL = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}';
export const triangle = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
export const geometry = ({ index, attrs }) => {
  const g = new THREE.BufferGeometry();
  for (const k in attrs) g.setAttribute(k, new THREE.BufferAttribute(attrs[k][0], attrs[k][1]));
  if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
};

/** Solid thing on the shared light. vert may change q (position) and m (normal); frag gets n (world normal), P (world), and must set c. */
export function solid(u, { head = '', vert = '', vhead = '', frag, own = {}, ...o }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, ...own }, ...o,
    vertexShader: `varying vec3 vP,vN;${head}${vhead}void main(){vec3 q=position,m=normal;${vert}
vec4 w=modelMatrix*vec4(q,1.);vP=w.xyz;vN=(vec4(normalMatrix*m,0.)*viewMatrix).xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `${LIGHT}varying vec3 vP,vN;uniform sampler2D uNoise;${head}void main(){vec3 P=vP,n=normalize(vN),c;${frag}gl_FragColor=vec4(haze(c,P),1.);}`,
  });
}
const glowing = (u, { own = {}, vertexShader, fragmentShader, ...o }) => new THREE.ShaderMaterial({ uniforms: { ...u, ...own }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader, fragmentShader, ...o });
const still = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.renderOrder = order; return o; };
const COL = 'varying vec3 vC;varying float vE;', COLV = 'attribute vec3 color;attribute float aE;', COLS = 'vC=color;vE=aE;';

// ------------------------------------------------------------------ sky
export function sky(u) {
  const g = triangle();
  const m = new THREE.ShaderMaterial({ uniforms: u, depthWrite: false, vertexShader: `uniform mat4 uPI,uCW;varying vec3 vRay;void main(){vec4 v=uPI*vec4(position.xy,1.,1.);vRay=mat3(uCW)*(v.xyz/v.w);gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `${AIR}${HASH}varying vec3 vRay;uniform sampler2D uNoise;uniform mat3 uStarM;uniform float uStars;uniform vec3 uCloudLit,uCloudDim,uDisc;uniform vec2 uCloud;
const vec3 WAY=vec3(${way.toArray().map((v) => v.toFixed(5))});
void main(){
  vec3 d=normalize(vRay),c=skyBase(d);float e=max(d.y,0.);
  if(uStars>.003){ // the milky way: a band with dark lanes, brightest in its middle
    vec3 s=uStarM*d;float x=dot(s,WAY);vec3 a=normalize(cross(WAY,vec3(0.,1.,0.))),b=cross(WAY,a);float l=atan(dot(s,b),dot(s,a));
    vec4 t=texture2D(uNoise,vec2(l*.32,x*.55+.2)),t2=texture2D(uNoise,vec2(l*.95+.3,x*1.5));
    vec4 t3=texture2D(uNoise,vec2(l*2.3+.1,x*3.4+.6));float w=.20+.05*sin(l*2.+1.),band=exp(-x*x/(w*w)),core=exp(-x*x/(w*w*.17));
    float rift=x+.018+.05*(t.r-.5)+.03*(t3.g-.5),lane=smoothstep(.26,.62,t.g*.5+t2.r*.42+t3.r*.22)*exp(-rift*rift/.0026);
    float cloud=(.30+.9*t.r*t.r+.8*t2.g*t3.r),glow=band*.42*cloud+core*(.35+1.25*cloud);glow*=1.-.80*lane;
    vec3 k=mix(vec3(.24,.40,.80),mix(vec3(.82,.70,.86),vec3(1.,.80,.62),t2.b),clamp(core*.95+.2*t2.r-.1,0.,1.));k=mix(k,vec3(1.,.42,.55),smoothstep(.72,.95,t3.g)*core*.35);
    c+=k*glow*uStars*.150*smoothstep(.0,.32,e);
    vec2 g=vec2(l*760.,x*760.);float fine=h21(floor(g)),r=length(fract(g)-.5);c+=vec3(.82,.89,1.)*(.25+band*1.2+core)*step(.955,fine)*smoothstep(.5,.1,r)*(fine-.955)*22.*uStars*.22*(1.-.8*lane)*smoothstep(.02,.3,e);
  }
  // long thin clouds low over the land; the height above it that belongs to the title stays clear
  float az=atan(d.x,-d.z),el=asin(clamp(d.y,-1.,1.));
  vec2 q=vec2(az*.42+uTime*.00035,el*1.5+.02*sin(az*3.));vec4 A=texture2D(uNoise,q),B=texture2D(uNoise,q*vec2(2.7,3.1)+vec2(uTime*.0005,.37)),C=texture2D(uNoise,vec2(az*.9-el*.8+uTime*.0004,el*3.4+az*.35));
  float f=A.b*.62+B.b*.30+C.r*.16,env=smoothstep(.012,.05,el)*smoothstep(uCloud.y,uCloud.y*.35,el),near=dot(d.xz,uAz)/max(length(d.xz),1e-3);
  float k=smoothstep(.60-.13*uCloud.x,.92,f)*env;
  float side=smoothstep(.25,.85,abs(sin((az+.18)*1.15)))*smoothstep(.75,.3,el)*smoothstep(.1,.25,el),wisp=smoothstep(.5,.95,C.b*.7+B.r*.4)*side*.35;
  float mu=max(dot(d,uSun),0.),under=smoothstep(.78,.45,f); // thin edges burn, thick middles stay cool
  vec3 lit=mix(uCloudDim,uCloudLit,clamp((.25+.75*pow(near*.5+.5,3.))*(.35+.75*under)+.5*pow(mu,24.),0.,1.));
  c=mix(c,lit,k*uCloud.x);c=mix(c,mix(c,uCloudLit,.65),wisp*uCloud.x);
  // the sun: a big disc, whiter in its heart
  float a=acos(min(mu,1.)),disc=smoothstep(.02235,.02165,a);
  c=mix(c,uDisc*(1.-.35*smoothstep(0.,.0222,a)*vec3(.3,.8,1.4)*.6),disc*step(-.002,d.y));
  gl_FragColor=vec4(c,1.);}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 50; return o;
}
const dir = (yaw, el) => { const a = yaw * Math.PI / 180, b = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)); };
export const way = dir(70, 34).cross(dir(-62, 40)).normalize(); // the band crosses both night shots

export function stars(u, count) {
  const r = rng(5), p = [], s = [], v = new THREE.Vector3();
  const put = (d, size, tone) => { p.push(d.x, d.y, d.z); s.push(size, tone, r() * 60); };
  for (let i = 0; i < count; i++) { // more of them near the band
    do v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize(); if (r() < 0.45) v.addScaledVector(way, -v.dot(way) * (0.55 + 0.4 * r())).normalize();
    put(v, 0.16 + 0.84 * Math.pow(r(), 9), (r() * r() * 4.99) | 0);
  }
  // Osiris (Orion) with Sirius behind him, where the old builders looked for them
  const C = dir(52, 41), X = new THREE.Vector3(0, 1, 0).cross(C).normalize().negate(), Y = C.clone().cross(X).negate(); if (Y.y < 0) Y.negate();
  for (const [x, y, m, t] of [[-.075, .125, .95, 4], [.062, .11, .75, 0], [-.024, -.004, .72, 0], [0, .004, .76, 0], [.024, .013, .7, 0], [-.056, -.145, .68, 0], [.078, -.128, 1, 0], [.004, .175, .45, 1], [-.02, -.06, .42, 1], [-.022, -.08, .5, 0], [-.27, -.27, 1.35, 1]]) put(C.clone().addScaledVector(X, -x * 1.35).addScaledVector(Y, y * 1.35).normalize(), m, t);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 3));
  const o = new THREE.Points(g, glowing(u, { vertexShader: `attribute vec3 aS;uniform mat3 uStarM;uniform float uStars,uPx,uTime;varying vec3 vC;varying float vB;
void main(){vec3 d=position*uStarM;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*d*3000.,1.);gl_Position.z=gl_Position.w*.99999;
  float b=aS.x*aS.x,low=smoothstep(.015,.22,d.y),tw=1.+(.28+.4*(1.-low))*sin(uTime*(1.3+fract(aS.z)*3.2)+aS.z);
  float px=uPx*(.0013+.0024*pow(aS.x,1.6));gl_PointSize=max(px,1.4)*2.2;vB=(.42+5.5*b)*tw*low*uStars*min(1.,px*px/1.7);
  vC=aS.y<.5?vec3(.62,.76,1.):aS.y<1.5?vec3(.8,.88,1.):aS.y<2.5?vec3(1.,.97,.92):aS.y<3.5?vec3(1.,.82,.6):vec3(1.,.66,.42);}`,
  fragmentShader: `varying vec3 vC;varying float vB;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);gl_FragColor=vec4(vC*vB*(exp(-r*14.)*1.5+exp(-r*4.)*.22)*smoothstep(1.,.6,r),1.);}` }));
  o.frustumCulled = false; o.renderOrder = 51; return o;
}

/** One falling star while the gaze is highest. */
export function meteor(u) {
  const g = new THREE.BufferGeometry(), v3 = (d) => `vec3(${d.toArray().map((v) => v.toFixed(4))})`; g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, 0, 0], 3));
  const o = new THREE.Mesh(g, glowing(u, { side: THREE.DoubleSide, vertexShader: `uniform float uTime;varying vec2 vQ;varying float vB;void main(){float p=(uTime-12.1)/1.15;vec3 a=${v3(dir(-2, 47))},b=${v3(dir(25, 31))},d=normalize(b-a),h=mix(a,b,p*(1.6-.6*p));
  vQ=position.xy;vB=smoothstep(0.,.25,p)*smoothstep(1.,.55,p);vec3 q=h-d*position.x*.20*min(p*2.,1.)+cross(d,h)*position.y*.0021;gl_Position=vB>0.?projectionMatrix*vec4(mat3(viewMatrix)*q*3000.,1.):vec4(2.,2.,2.,1.);gl_Position.z=gl_Position.w*.9999;}`,
  fragmentShader: 'varying vec2 vQ;varying float vB;void main(){float x=abs(vQ.y)/max(1.-vQ.x,1e-3),k=(1.-vQ.x);gl_FragColor=vec4(mix(vec3(.55,.75,1.),vec3(1.,.95,.85),k*k)*k*k*(1.-x*x)*vB*3.2,1.);}' }));
  o.frustumCulled = false; o.renderOrder = 52; return o;
}

// ------------------------------------------------------------------ land and water
export function ground(u, data, group) {
  const t = new THREE.DataTexture(data.tex, data.w, data.h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  const m = solid(u, { own: { uLand: { value: t } }, head: 'varying vec2 vUv;varying float vD;uniform sampler2D uLand,uRip;', vhead: 'attribute float aD;', vert: 'vUv=uv;vD=aD;m=vec3(0.,1.,0.);', frag: `
  P=vP;vec4 g=texture2D(uLand,vUv);n=vec3(g.x,sqrt(max(1.-g.x*g.x-g.y*g.y,.05)),g.y);
  float D=length(P-cam),far=vD<-900.?1.:0.,d=far>.5?-vD-1000.:vD;
  vec2 w=vec2(dot(P.xz,vec2(.9613,.2756)),dot(P.xz,vec2(-.2756,.9613)));
  vec4 big=texture2D(uNoise,P.xz/230.),mid=texture2D(uNoise,P.xz/31.),r1=texture2D(uRip,w/5.2),r2=texture2D(uRip,w.xy/vec2(39.,52.)+.37),dst=texture2D(uNoise,P.xz/3.3);
  float green=(1.-smoothstep(28.,48.,d+22.*(mid.r-.5)+24.*(big.g-.5)))*smoothstep(2.5,8.,d+3.*(mid.g-.5)),mud=1.-smoothstep(1.,7.,d+3.*mid.r);
  float court=smoothstep(17.,6.,length(P.xz-DN.xz*6.)),sand=(1.-green)*(1.-mud);
  float k1=smoothstep(75.,10.,D)*(.42+.5*smoothstep(.35,.75,mid.g))*sand*(1.-.55*court),k2=smoothstep(520.,60.,D)*sand*.17*smoothstep(.25,.7,big.r+.2);
  vec2 q=(r1.xy*2.-1.)*k1+(r2.xy*2.-1.)*k2;q+=(vec2(dst.r,dst.g)-.5)*.10*smoothstep(60.,12.,D);
  vec2 bump=(vec2(texture2D(uNoise,P.xz/9.+.5).r,mid.g)-.5)*green*1.1;
  n=normalize(n+vec3(.9613*q.x-.2756*q.y,0.,.2756*q.x+.9613*q.y)+vec3(bump.x,0.,bump.y));
  vec3 alb=mix(vec3(.53,.300,.140),vec3(.655,.400,.205),smoothstep(.2,.85,big.r*.6+mid.r*.4));
  alb*=.90+.16*r1.z*k1+.10*(dst.a-.5)*smoothstep(40.,8.,D);
  alb=mix(alb,vec3(.115,.070,.040),mud);
  vec3 crop=mix(vec3(.045,.075,.022),vec3(.13,.135,.040),smoothstep(.35,.7,texture2D(uNoise,P.xz/vec2(90.,17.)).b))*(.65+.7*mid.a);
  alb=mix(alb,crop,green*.92);
  // sand that travels: thin snakes over the dunes, a veil that leaves the crests
  float snake=texture2D(uNoise,vec2(w.x*.010-uTime*.050,w.y*.062)+.03*mid.rg).b,snake2=texture2D(uNoise,vec2(w.x*.026-uTime*.105,w.y*.15)).b;
  float run=smoothstep(.62,.95,snake*.62+snake2*.46)*sand*smoothstep(260.,20.,D)*(.35+.65*smoothstep(-.2,.6,g.a))*(1.-.7*court);
  float tan_=uSun.y/max(length(uSun.xz),.01),vis=smoothstep(-.010,.022,tan_-g.z)*tomb(P);
  float ao=.82+.18*smoothstep(-.6,.5,g.a);
  c=lit(alb,n,P,ao,vis,.0);
  float graz=pow(1.-max(dot(n,normalize(cam-P)),0.),3.);
  c+=uSunCol*vis*reach(P).x*alb*(.10*pow(max(dot(normalize(P-cam),uSun),0.),5.)*graz+step(.985,r1.a)*.35*smoothstep(26.,5.,D)*sand*pow(max(dot(normalize(P-cam),uSun),0.),2.)); // sheen against the light, grains that flash
  c=mix(c,lit(vec3(.80,.55,.33),vec3(0.,1.,0.),P,1.,vis,0.)*1.05+uSunCol*vis*.018*reach(P).x,run*.38);` , });
  const pos = new THREE.BufferAttribute(data.pos, 3), uv = new THREE.BufferAttribute(data.uv, 2), wet = new THREE.BufferAttribute(data.wet, 1);
  for (const s of data.sectors) {
    if (!s.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('uv', uv); g.setAttribute('aD', wet); g.setAttribute('normal', pos); g.setIndex(new THREE.BufferAttribute(s, 1));
    const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < s.length; i += 31) b.expandByPoint(v.fromBufferAttribute(pos, s[i])); b.expandByScalar(4); g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); g.boundingBox = b;
    group.add(still(g, m, 2));
  }
  return { texture: t, material: m };
}

export function water(u, level, pyramids) {
  const g = new THREE.PlaneGeometry(3400, 1500).rotateX(-Math.PI / 2).translate(-300, level, -420);
  return still(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: `${LIGHT}varying vec3 vP;uniform sampler2D uNoise;uniform float uFlash;
float stone(float az,float el){float o=0.;${pyramids.map(([x, z, b, h]) => `{vec2 r=vec2(${x.toFixed(1)},${z.toFixed(1)})-cam.xz;float D=length(r);o=max(o,smoothstep(.0,.006,atan(${h.toFixed(1)}/D)*(1.-abs(az-atan(r.x,-r.y))/(${b.toFixed(1)}*1.12/D))-el));}`).join('')}return o;}
void main(){vec3 P=vP,v=P-cam;float D=length(v);v/=D;
  vec2 q=P.xz,e=mat2(.8,.6,-.6,.8)*q;vec3 a=texture2D(uNoise,q/vec2(29.,14.)+vec2(uTime*.011,-uTime*.017)).rgb,b=texture2D(uNoise,e/vec2(9.7,6.1)+vec2(-uTime*.031,uTime*.024)).rgb,s=texture2D(uNoise,q/vec2(160.,90.)+uTime*.0021).rgb;
  float calm=.35+.65*smoothstep(.35,.7,s.r); // cat's paws: smooth and rough patches
  vec2 w=((a.rg-.5)*.055+(b.rg-.5)*.050)*calm*(1.-.55*smoothstep(150.,900.,D));
  vec3 n=normalize(vec3(w.x,1.,w.y)),r=reflect(v,n);r.y=abs(r.y);
  float fr=.03+.97*pow(1.-max(-dot(v,n),0.),5.),az=atan(r.x,-r.z),el=asin(r.y);
  vec3 sky=skyBase(r);float st=stone(az,el);
  sky=mix(sky,haze(vec3(.02,.016,.018)+uAmbLow*.2,cam+normalize(vec3(r.x,0.,r.z))*1000.),st*.85);
  vec3 c=mix(vec3(.006,.012,.014)+uAmbUp*.03,sky,clamp(fr*1.08+.03,0.,1.));
  float mu=max(dot(r,uSun),0.);vec2 on=reach(P);
  c+=uSunCol*(pow(mu,1400.)*9.+pow(mu,90.)*.10)*on.x*(1.-st);
  float glint=smoothstep(.72,.9,b.r*.6+a.g*.5);c+=uSunCol*glint*uFlash*on.x*(.15+pow(mu,14.))*2.2+uBeam*on.y*(.2+glint*3.);
  gl_FragColor=vec4(haze(c,P),1.);}` }), 3);
}

// ------------------------------------------------------------------ stone
export const cliffMat = (u) => solid(u, { head: 'varying vec2 vUv;varying float vE;uniform sampler2D uRock;', vhead: 'attribute float aE;', vert: 'vUv=uv;vE=aE;', frag: `
  float D=length(P-cam),close=smoothstep(130.,14.,D);vec2 w=vUv+3.*texture2D(uNoise,vUv/93.).rg;
  vec4 r1=texture2D(uRock,w/vec2(27.,23.)),r2=texture2D(uRock,w.yx/vec2(-6.3,7.7)+.3),a=texture2D(uNoise,vUv/vec2(61.,37.)),b=texture2D(uNoise,vec2(vUv.x/120.,vUv.y/26.+a.g*.12));
  vec2 q=(r1.xy*2.-1.)*.62+(r2.yx*2.-1.)*vec2(1.,-1.)*.40*close;
  n=normalize(n+DU*q.x+vec3(0.,q.y,0.));
  vec3 alb=mix(vec3(.335,.185,.095),vec3(.535,.335,.185),smoothstep(.1,.9,b.b*.55+a.r*.45));
  alb=mix(alb,vec3(.60,.42,.27),smoothstep(.55,.8,b.b)*.35);alb*=(.62+.52*r1.b)*(1.-.30*close*(1.-smoothstep(.15,.55,r2.b)))*(.92+.16*r2.a*close);
  c=lit(alb,n,P,vE*(.55+.60*r1.b),tomb(P),0.);` });

/** The painted wall and the gate of the game, weathered; gold wakes up by its charge order when the ray has arrived. */
export const wallMat = (u, set) => solid(u, { own: { uMap: { value: set.map }, uNor: { value: set.normalMap }, uOrm: { value: set.roughnessMap }, uFlat: { value: set.flat ? 1 : 0 } }, head: 'varying vec2 vUv;varying vec3 vL,vQ;uniform sampler2D uMap,uNor,uOrm;uniform float uFlat,uGold,uCharge;', vert: 'vUv=uv;vL=normal;vQ=position;', frag: `
  vec3 alb=texture2D(uMap,vUv).rgb,orm=texture2D(uOrm,vUv).rgb,t=texture2D(uNor,vUv).xyz*2.-1.;
  vec4 a=texture2D(uNoise,vQ.xy*vec2(.12,.10)),b=texture2D(uNoise,vQ.xy*vec2(.31,.55)+.4);
  float gold=orm.b,face=smoothstep(.5,.8,vL.z);t.x*=sign(vQ.x);
  n=normalize(n+(DU*t.x+vec3(0.,t.y,0.))*1.15*face);
  float dust=smoothstep(.45,.85,a.r*.7+b.g*.45)*.42+.42*smoothstep(1.3,0.,vQ.y);alb*=.80; // blown sand has taken some of the paint
  alb=mix(alb,vec3(.50,.325,.185),clamp(dust,0.,.8)*(1.-gold*.75));
  alb*=mix(1.,.55+.45*smoothstep(0.,.5,5.5-vQ.y),uFlat);
  float ao=mix(.75+.25*face,(.55+.45*smoothstep(0.,.9,4.35-abs(vQ.x)))*(.6+.4*smoothstep(0.,.8,vQ.y)),uFlat);
  float vis=tomb(P);c=lit(alb,n,P,ao,vis,0.);
  if(gold>.02){vec3 v=normalize(P-cam),r=reflect(v,n);float mu=max(dot(r,uSun),0.);c+=alb*gold*(skyBase(vec3(r.x,abs(r.y),r.z))*.8+uSunCol*vis*reach(P).x*(pow(mu,30.)*1.2+pow(mu,5.)*.25)+uDoor*.25);}
  c+=vec3(1.25,.47,.06)*uGold*gold*gold*(.35+4.*clamp(orm.g-.3,0.,1.))*smoothstep(orm.r-.03,orm.r+.05,uCharge*1.12-.05);` });

export const plainStone = (u, side = THREE.FrontSide) => solid(u, { side, head: COL + 'uniform sampler2D uRock;', vhead: COLV, vert: COLS, frag: `
  vec4 a=texture2D(uNoise,vec2(dot(P,DU)+P.x*.3,P.y)*.13),b=texture2D(uNoise,vec2(P.x+P.z,P.y*1.7)*.41);
  vec4 r=texture2D(uRock,vec2(dot(P,DU)+dot(P,DN)*.7,P.y)/5.3);n=normalize(n+DU*(r.x-.5)*.55+vec3(0.,(r.y-.5)*.55,0.));vec3 alb=vC*(.62+.4*a.r)*(.72+.42*r.b)*(.9+.2*b.a);
  c=lit(alb,n,P,.9,tomb(P),0.);if(vE>.5){vec3 k=reflect(normalize(P-cam),n);c+=vC*(skyBase(vec3(k.x,abs(k.y),k.z))*.7+uDoor*.2);}` });

export const pyramidMat = (u) => solid(u, { head: COL + 'uniform float uCap;', vhead: COLV, vert: COLS, frag: `
  float row=texture2D(uNoise,vec2((P.x+P.z)*.004,P.y*.11)).b,m=texture2D(uNoise,vec2(P.x-P.z,P.y*2.)*.006).r,line=.5+.5*sin(P.y*1.05);
  n=normalize(n+vec3(0.,(line-.5)*.18*(1.-vE),0.));vec3 alb=vC*(.70+.35*row+.25*m)*(.95+.05*line);
  c=lit(alb,n,P,1.,1.,0.);
  vec3 r=reflect(normalize(P-cam),n);c+=vE*vec3(1.,.53,.12)*(skyBase(vec3(r.x,abs(r.y),r.z))*.7+uCap*2.8);` });

/** Black granite and gold, as in the tomb (stripes and eyes are drawn here because the mesh is too coarse for them). */
export const guardMat = (u) => solid(u, { head: 'varying vec3 vC,vR,vK;uniform vec3 uEye;uniform float uGold,uCharge;', vhead: 'attribute vec3 color;attribute vec4 aMat;', vert: 'vC=color;vR=position;vK=aMat.xzw;', frag: `
  const vec3 GOLD=vec3(.9,.56,.17),LAPIS=vec3(.03,.09,.3);float gd=smoothstep(.35,.65,vK.x);vec3 alb=vC;
  vec2 hv=vec2(.7518*vR.x+.6594*(vR.z+.18),.7518*(vR.z+.18)-.6594*vR.x-.18);
  float px=fwidth(vR.y)*.7+1e-4,shade=min(vC.g/.021,1.),wig=step(.5,vK.y),st=(sin(vR.y*52.)-.1)/52.,ws=smoothstep(-px,px,st),cr=(length(vec2(vR.x*.92,vR.y-1.68))-.06)/.084,cs=smoothstep(.25+px*12.,.25-px*12.,abs(fract(cr)-.75)),coll=step(.5,vK.z)*(1.-wig);
  float ear=(1.-wig)*smoothstep(-px,px,vR.y-2.08)*step(-.15,hv.y)*smoothstep(-px,px,.075-(vR.y-2.08)*.16-abs(abs(hv.x)-.09-(vR.y-2.05)*.12));
  vec3 enamel=mod(floor(cr),2.)<.5?LAPIS:vec3(.05,.27,.2);
  alb=mix(alb,mix(LAPIS,GOLD,ws)*shade,wig);alb=mix(alb,mix(enamel,GOLD,cs)*shade,coll);alb=mix(alb,GOLD*shade,ear);gd=max(max(gd,ear),max(wig*ws,coll*cs));
  vec2 hp=vec2(hv.y-.035,vR.y-1.965);hp.y+=hp.x*.3;float side=step(.05,abs(hv.x))*(1.-wig),al=length(vec2(hp.x,hp.y*(hp.y>0.?2.7:3.6))),aw=fwidth(al),eye=side*(1.-smoothstep(.05-aw,.05+aw,al)),lid=side*(1.-smoothstep(.066-aw,.066+aw,al));
  gd=max(gd,lid);alb=mix(alb,GOLD,lid*(1.-eye));alb*=1.-eye*.9;
  vec3 v=normalize(P-cam),r=reflect(v,n);float fr=pow(1.-max(-dot(v,n),0.),4.),vis=tomb(P),mu=max(dot(r,uSun),0.);
  c=lit(alb*(1.-.6*gd),n,P,.55+.45*shade,vis,0.);
  vec3 env=skyBase(vec3(r.x,abs(r.y),r.z))*smoothstep(-.5,.15,r.y)*(.35+.65*shade);
  c+=mix(vec3(.035+.5*fr),alb*1.1,gd)*(env+doorLight(P,n)*.5)+mix(vec3(.05+.6*fr),alb,gd)*uSunCol*vis*reach(P).x*(pow(mu,22.)*.9+pow(mu,160.)*4.);
  c+=uEye*eye*(.35+2.4*smoothstep(.05,.0,al));
  c+=vec3(1.25,.47,.06)*uGold*gd*smoothstep(1.2,1.4,vR.y)*smoothstep(0.,.25,uCharge*1.25-(vR.y-1.2)*.8)*.16;` });

/** The passage behind the door, seen from inside at the start and as a golden opening later. */
export function passage(u) {
  const w = 2.85, h = 6.1, z0 = 0.05, z1 = -16, q = [], quad = (a, b, c, d) => q.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-w, 0, z0], [-w, 0, z1], [-w, h, z1], [-w, h, z0]); quad([w, 0, z1], [w, 0, z0], [w, h, z0], [w, h, z1]); quad([-w, h, z0], [-w, h, z1], [w, h, z1], [w, h, z0]); quad([-w, 0, z1], [-w, 0, z0], [w, 0, z0], [w, 0, z1]); quad([-w, 0, z1], [w, 0, z1], [w, h, z1], [-w, h, z1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: 'varying vec3 vQ;void main(){vQ=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D uNoise;uniform vec3 uDoor;uniform float uTime;varying vec3 vQ;
void main(){float t=clamp(-vQ.z/16.,0.,1.),a=texture2D(uNoise,vec2(vQ.z,vQ.y+vQ.x)*.11).r,b=texture2D(uNoise,vec2(vQ.z*.5,vQ.y+vQ.x)*.33).g;
  float rib=.72+.28*smoothstep(-.4,.5,cos(vQ.z*1.9)),end=smoothstep(.985,1.,t);
  float k=(.20+1.15*pow(t,.8))*(.86+.24*a)*(.93+.14*b)*rib*(.55+.45*smoothstep(0.,1.4,vQ.y));k=mix(k,3.1,end);
  vec3 c=mix(vec3(.9,.27,.045),vec3(1.,.55,.16),smoothstep(.1,.9,k));c=mix(c,vec3(1.,.80,.46),smoothstep(1.,3.,k));gl_FragColor=vec4(c*k*length(uDoor)*.62,1.);}` }));
}

// ------------------------------------------------------------------ life
const INST = 'attribute vec4 aI;attribute float aT;';
const TURN = 'float cs=cos(aT),sn=sin(aT);';
export function palms(u, geo, list, shadows = 44) {
  const mk = () => { const q = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) q.setAttribute(k, geo.attributes[k]); return q; }, g = mk(), near = mk();
  const n = list.length / 5, a = new Float32Array(n * 4), t = new Float32Array(n); for (let i = 0; i < n; i++) { a.set(list.subarray(i * 5, i * 5 + 4), i * 4); t[i] = list[i * 5 + 4]; }
  const ai = new THREE.InstancedBufferAttribute(a, 4), at = new THREE.InstancedBufferAttribute(t, 1); for (const q of [g, near]) q.setAttribute('aI', ai).setAttribute('aT', at); g.instanceCount = n; near.instanceCount = shadows; // the list begins with the nearest
  const sway = `${TURN}float wv=aE*aE*.34*sin(uTime*1.35+aT*7.+q.x*.5)+aE*.12*sin(uTime*2.6+q.z+aT*3.);q.y+=wv;q.x+=wv*.5+q.y*q.y*.0011*sin(uTime*.6+aT);q=vec3(cs*q.x+sn*q.z,q.y,cs*q.z-sn*q.x)*aI.w;`;
  const m = solid(u, { side: THREE.DoubleSide, head: COL, vhead: COLV + INST + 'uniform float uTime;', vert: `${COLS}${sway}m=vec3(cs*m.x+sn*m.z,m.y,cs*m.z-sn*m.x);q+=aI.xyz;`, frag: `if(!gl_FrontFacing&&vE>.01)n=-n;
  float leaf=step(.01,vE);c=lit(vC,n,P,mix(.8,1.,vE),1.,leaf*.6);c+=uSunCol*reach(P).x*leaf*vec3(.10,.085,.02)*pow(max(dot(normalize(P-cam),uSun),0.),6.);` });
  const o = still(g, m, 1); o.frustumCulled = false;
  const s = still(near, shadowMat(u, INST, `${TURN}q=vec3(cs*q.x+sn*q.z,q.y,cs*q.z-sn*q.x)*aI.w;float base=aI.y+.32;q+=aI.xyz;`), 2.5); s.frustumCulled = false;
  return [o, s];
}
/** A flat copy thrown on the valley floor by the sun. */
export function shadowMat(u, vhead, vert) {
  return new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, depthFunc: THREE.LessDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    vertexShader: `uniform vec3 uSun;varying vec3 vP;varying float vH;${vhead}void main(){vec3 q=position;${vert}q=(modelMatrix*vec4(q,1.)).xyz;vH=q.y-base;float s=max(uSun.y,.045);q-=uSun/s*max(q.y-base,0.);q.y=base;vP=q;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    fragmentShader: `${LIGHT}varying vec3 vP;varying float vH;void main(){float D=length(vP-cam),k=min(1.,max(uSunCol.r,0.)*.45)*(1.-.75*smoothstep(.5,8.,vH))*reach(vP).x*exp(-max(airDepth(vP,D),0.));gl_FragColor=vec4(mix(vec3(1.),vec3(.40,.42,.56),k*.9),1.);}` });
}

export function boats(u, geo, n) {
  const m = solid(u, { side: THREE.DoubleSide, head: COL, vhead: COLV, vert: `${COLS}q=(instanceMatrix*vec4(q,1.)).xyz;m=mat3(instanceMatrix)*m;`, frag: `if(!gl_FrontFacing)n=-n;c=lit(vC,n,P,1.,1.,vE*.75);
  c+=vC*vE*uSunCol*reach(P).x*.10;` });
  const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; o.renderOrder = 1; return o;
}

export function birds(u, n) {
  const g = new THREE.InstancedBufferGeometry(), r = rng(31);
  // body and two bent wings: x across, z forward; w = 1 at the tips
  const P = [[0, 0, .55, 0], [-.12, 0, -.1, 0], [.12, 0, -.1, 0], [0, 0, -.75, 0], [-.12, 0, .22, 0], [-.12, 0, -.22, 0], [-.95, .1, .12, .55], [-.9, .1, -.24, .55], [-2, 0, -.34, 1]], F = [[0, 1, 2], [1, 3, 2], [4, 6, 5], [5, 6, 7], [6, 8, 7]], pos = [], w = [];
  for (const f of F) for (const s of [1, -1]) { if (s < 0 && f[0] < 4) continue; for (const i of f) { const p = P[i]; pos.push(p[0] * s, p[1], p[2]); w.push(p[3]); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1));
  const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([r() * 2 - 1, r() * 2 - 1, r(), r()], i * 4);
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `uniform float uTime;uniform vec4 uFlockA,uFlockB;attribute float aW;attribute vec4 aB;varying vec3 vP;varying float vL;
vec3 path(float t){float e=1.-exp(-t*.16);return uFlockA.xyz+vec3(uFlockB.x,0.,uFlockB.y)*t*(.55+.45*e)+vec3(0.,uFlockB.z*(1.-exp(-t*.13))+2.*sin(t*.23+aB.z*2.),0.)+vec3(-uFlockB.y,0.,uFlockB.x)*(.9*sin(t*.17+uFlockB.w)*e*2.);}
void main(){float t=uFlockA.w-aB.z*2.6;vec3 a=path(max(t,0.)),b=path(max(t,0.)+.3),f=normalize(b-a);vec3 s=normalize(cross(vec3(0.,1.,0.),f)),up=cross(f,s);
  float sp=1.-exp(-max(t,0.)*.10);vec3 o=vec3(aB.x*(3.+16.*sp),(aB.w-.5)*(1.5+7.*sp),aB.y*(3.+13.*sp));o.xz+=vec2(sin(t*.41+aB.w*9.),cos(t*.33+aB.z*9.))*(1.+2.*sp);
  float glide=smoothstep(.35,.8,sin(t*.33+aB.w*6.)),beat=sin(t*(9.5+aB.w*2.)+aB.z*40.)*(1.-.8*glide);
  vec3 q=position;q.y+=aW*(beat*1.05+.22)*(.55+.45*aW);q.x*=1.-.12*abs(beat)*aW;float k=smoothstep(0.,.9,t)*(1.05+.3*aB.w);
  vP=a+o+(s*q.x+up*q.y+f*q.z)*k;vL=.5+.5*beat;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
  fragmentShader: `${LIGHT}varying vec3 vP;varying float vL;void main(){vec3 c=vec3(.30,.25,.22)*(uAmbUp*.8+uAmbGlow*.35+uSunCol*reach(vP).x*(.05+.10*vL));gl_FragColor=vec4(haze(c,vP),1.);}` });
  const o = still(g, m, 1); o.frustumCulled = false; return o;
}

// ------------------------------------------------------------------ light in the air
/** The ray: a ribbon that always faces the eye, from the point of the pyramid to the disc over the door. */
export function beam(u) {
  const N = 90, p = [], idx = []; for (let i = 0; i <= N; i++) { const s = Math.pow(i / N, 2.2); p.push(s, -1, 0, s, 1, 0); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  const o = new THREE.Mesh(g, glowing(u, { side: THREE.DoubleSide, vertexShader: `uniform vec3 uFrom,uTo;uniform float uPx,uWide;varying vec3 vQ;varying float vD;void main(){float s=position.x;vec3 a=mix(uTo,uFrom,s),d=normalize(uFrom-uTo),v=a-cameraPosition;float D=length(v);
  vec3 n=normalize(cross(d,v));float w=(1.05+.0125*D)*uWide;vQ=vec3(s,position.y,w);vD=D;gl_Position=projectionMatrix*viewMatrix*vec4(a+n*position.y*w,1.);}`,
  fragmentShader: `uniform sampler2D uNoise;uniform float uTime;uniform vec4 uShot;varying vec3 vQ;varying float vD;void main(){
  float L=1080.,m=vQ.x*L,x=abs(vQ.y),h=smoothstep(uShot.x-14.,uShot.x+3.,m);
  float core=exp(-x*x*150.),mid=exp(-x*x*16.),halo=exp(-x*x*3.6)*(1.-x);
  float dust=.62+.75*texture2D(uNoise,vec2(m*.006-uTime*.018,vQ.y*.09+uTime*.006)).r*texture2D(uNoise,vec2(m*.021-uTime*.03,vQ.y*.16+.5)).g*1.8;
  float tip=exp(-pow((m-uShot.x)/26.,2.))*uShot.z;
  vec3 c=vec3(1.,.86,.60)*core*5.2+vec3(1.,.62,.24)*mid*.95*dust+vec3(1.,.46,.14)*halo*.20*dust;
  gl_FragColor=vec4(c*h*uShot.y*(1.+tip*3.)*(.55+.45*smoothstep(1100.,120.,vD)),1.);}` }));
  o.frustumCulled = false; o.renderOrder = 60; return o;
}
/** Stars of light: 0 = the golden cap, 1 = the disc over the door. */
export function flares(u) {
  const p = [], c = [], idx = []; for (let i = 0; i < 3; i++) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(i, 0, 0); c.push(a, b); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 2)); g.setIndex(idx);
  const o = new THREE.Mesh(g, glowing(u, { depthTest: false, own: { uSpots: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uLook: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] } }, vertexShader: `uniform vec4 uSpots[3],uLook[3];attribute vec2 aC;varying vec2 vC;varying vec4 vK;varying float vS;void main(){int i=int(position.x+.5);vS=i<2?1.:0.;vec4 s=uSpots[i];vK=uLook[i];vC=aC;
  vec4 v=viewMatrix*vec4(s.xyz,1.);gl_Position=projectionMatrix*v;gl_Position.xy+=aC*s.w*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*gl_Position.w;vK.w*=smoothstep(8.,18.,-v.z);if(vK.w<.002)gl_Position=vec4(2.,2.,2.,1.);}`,
  fragmentShader: `varying vec2 vC;varying vec4 vK;varying float vS;void main(){float r=length(vC),a=atan(vC.y,vC.x);float edge=smoothstep(1.,.35,r);
  float g=exp(-r*r*26.)*1.5+.10*exp(-r*r*5.),s=pow(abs(cos(a*3.+.26)),160.)*exp(-r*5.2)*.75+pow(abs(cos(a*4.+1.1)),220.)*exp(-r*8.)*.5;
  gl_FragColor=vec4(vK.rgb*vK.w*(g+s*vS)*edge,1.);}` }));
  o.frustumCulled = false; o.renderOrder = 62; return o;
}
/** Veils of mist over the river: long upright sheets, thinnest where the eye passes through them. */
export function mist(u) {
  const p = [], c = [], idx = []; let n = 0;
  for (const [x, z, w, h] of [[190, -205, 520, 13], [60, -275, 640, 15], [-90, -330, 760, 17], [-60, -430, 1100, 24], [60, -640, 1500, 32], [-200, -900, 1900, 40]]) { for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(x + a * w / 2, -14.5 + b * h, z + a * w * 0.12); c.push(a, b, n); } const i = n++ * 4; idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec3 aC;varying vec3 vC,vP;void main(){vC=aC;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `${AIR}uniform vec3 uSunCol;uniform sampler2D uNoise;uniform float uVeil;varying vec3 vC,vP;void main(){vec2 q=vec2(vP.x*.0021+vC.z*.37-uTime*.0016,vC.y*.16+vC.z*.21);
  float a=texture2D(uNoise,q).r,b=texture2D(uNoise,q*vec2(2.6,1.9)+vec2(-uTime*.0022,.1)).g,k=smoothstep(.34,.95,a*.62+b*.5)*smoothstep(1.,.25,vC.y+.35*(1.-b))*smoothstep(0.,.12,vC.y)*smoothstep(1.,.6,abs(vC.x));
  vec3 d=normalize(vP-cam);float mu=max(dot(d,uSun),0.);vec3 c=skyBase(normalize(vec3(d.x,.03,d.z)))*.62+uMist+uSunCol*(.02+.11*pow(mu,10.));
  gl_FragColor=vec4(c,k*uVeil);}` });
  const o = still(g, m, 20); o.frustumCulled = false; return o;
}
/** Sand that smokes off the crests, in gusts. */
export function smoke(u, list) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aD', new THREE.InstancedBufferAttribute(list, 4)); g.instanceCount = list.length / 4;
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 aD;uniform float uTime;uniform sampler2D uNoise;varying vec3 vP,vC;varying float vA;
void main(){float k=fract(sin(dot(aD.xz,vec2(12.9898,78.233)))*43758.5453),t=uTime*(.20+.10*k)+k*17.,f=fract(t),n=floor(t);const vec3 W=vec3(.9613,0.,.2756);
  float gust=smoothstep(.42,.80,texture2D(uNoise,aD.xz/210.-vec2(uTime*.014,uTime*.004)).r);vec3 q=aD.xyz+W*(f*9.-1.+3.*fract(n*.618+k))+vec3(0.,.25+f*(.5+1.3*k),0.);
  q+=W*position.x*(2.4+3.6*f)+vec3(0.,1.,0.)*((position.y+.45)*(.55+1.5*f)-position.x*.35*f);vP=q;vC=vec3(position.xy,n*.37+k*9.);vA=gust*smoothstep(0.,.2,f)*(1.-f)*smoothstep(.2,.7,aD.w)*smoothstep(9.,26.,length(q-cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
  fragmentShader: `${LIGHT}varying vec3 vP,vC;varying float vA;uniform sampler2D uNoise;void main(){float a=texture2D(uNoise,vec2(vC.x*.11+vC.z-uTime*.045,vC.y*.07+vC.z+vC.x*.02)).r*.65+.35*texture2D(uNoise,vec2(vC.x*.23+vC.z-uTime*.10,vC.y*.13+vC.z)).g,r=dot(vC.xy,vC.xy),m=max(dot(normalize(vP-cam),uSun),0.);
  vec3 c=vec3(.74,.50,.29)*(uAmbUp*.9+uAmbGlow*.6+doorLight(vP,vec3(0.,1.,0.))*.5)+uSunCol*reach(vP).x*vec3(.62,.44,.26)*(.30+1.1*pow(m,7.));
  gl_FragColor=vec4(haze(c,vP),vA*max(exp(-r*2.6)-.075*r,0.)*smoothstep(1.,.8,abs(vC.x))*smoothstep(1.,.8,abs(vC.y))*smoothstep(.18,.85,a)*.42);}` }));
  o.frustumCulled = false; o.renderOrder = 21; return o;
}
/** Dust and sand grains that drift past the eye, in a box that travels with the camera without ever showing it. */
export function motes(u, n) {
  const r = rng(3), p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set([r(), r(), r()], i * 3); s.set([r(), r()], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
  const o = new THREE.Points(g, glowing(u, { vertexShader: `attribute vec2 aS;uniform float uTime,uPx,uMotes;uniform vec3 uSun,uSunCol,uDoor;varying vec4 vC;void main(){vec3 B=vec3(46.,20.,46.);
  vec3 q=position*B+vec3(uTime*(1.1+aS.x*1.5),sin(uTime*.35+aS.y*50.)*.6-uTime*.10,uTime*(.35+.4*aS.y));q=mod(q-cameraPosition+B*.5,B)-B*.5;vec4 v=viewMatrix*vec4(cameraPosition+q,1.);gl_Position=projectionMatrix*v;
  float D=-v.z,px=uPx*(.0042+.006*aS.x*aS.x)*3./max(D,1.);gl_PointSize=clamp(px,1.2,uPx*.012);
  vec3 a=abs(q)/(B*.5);float e=smoothstep(1.,.7,max(a.x,max(a.y,a.z)))*smoothstep(1.2,4.,D),mu=max(dot(normalize(q),uSun),0.);
  float tw=.4+.6*pow(.5+.5*sin(uTime*(.7+aS.y)+aS.x*80.),3.);vec3 P=cameraPosition+q;float near=exp(-dot(P.xz,P.xz)*.004);
  vC=vec4(uSunCol*(.035+.5*pow(mu,9.))*uMotes+uDoor*near*.10,e*tw*min(1.,px*px/1.4)*.55);}`,
  fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC.rgb*vC.a*smoothstep(.5,.05,d),1.);}' }));
  o.frustumCulled = false; o.renderOrder = 61; return o;
}
