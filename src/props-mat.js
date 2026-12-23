// Materials for the board pieces and the beam.
import * as THREE from 'three';
import { BEAM_Y } from './tomb-kit.js';

const NOISE = /* glsl */`
float h13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h12(vec2 p){ vec3 q = fract(p.xyx*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float vn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fbm3(vec3 p){ return vn3(p)*.55 + vn3(p*2.13+7.)*.3 + vn3(p*4.7+3.)*.15; }
`;

/**
 * One physically based material for all pieces. Per instance iFx = (beam light, hover, lit, seed).
 * `lit` is the colour of the lit mask, `idle` how much of it shows at rest, `dull` darkens the unlit piece,
 * `shade` scales the room's direct light.
 */
export function pieceMaterial(shared, { lit, idle = 0, dull = 0, shade = 1, cobra = false }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: shared.env, envMapIntensity: 1 });
  const own = { uLit: { value: new THREE.Color(...lit) }, uIdle: { value: idle }, uDull: { value: dull }, uShade: { value: shade } };
  m.defines = { ...m.defines, FINE: shared.low ? 0 : 1, COBRA: +cobra }; // the markings double the compile time, so only the snake's program has them
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { uRelief: shared.relief, uHeat: shared.uHeat, uAmbD: shared.uAmbD, uAmbS: shared.uAmbS, uTime: shared.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aSurf; attribute float aRel; attribute vec4 iFx;
      varying vec4 vSurf; varying float vRel; varying vec4 vFx; varying vec3 vObj; varying vec3 vToC; varying vec2 vU;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSurf = aSurf; vRel = aRel; vFx = iFx; vObj = position; vU = uv;
      vToC = (viewMatrix * modelMatrix * instanceMatrix * vec4(vec3(0.,${BEAM_Y.toFixed(3)},0.) - position, 0.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${NOISE}
      uniform sampler2D uRelief; const vec3 GOLD = vec3(1.,.60,.18); uniform vec3 uLit, uHeat, uAmbD, uAmbS; uniform float uIdle, uDull, uShade, uTime;
      varying vec4 vSurf; varying float vRel; varying vec4 vFx; varying vec3 vObj; varying vec3 vToC; varying vec2 vU;
      float gCarve, gH, gN, gLit, gScale; vec4 gS;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 q = vObj + vFx.w * 13.7;
      gS = vSurf; gScale = 0.;
      #if COBRA
      if (vRel > 2.5) { // cobra: inlaid gold and red enamel on black granite
        float A = vU.x*6.28318 - 1.5708, c = cos(A), s = sin(A), ac = abs(c), t = vU.y, aw = .012, au = 0.;
        if (vRel < 3.5) {
          float hood = smoothstep(.29,.33,t)*(1.-smoothstep(.72,.76,t)), front = step(0., s);
          au = hood * smoothstep(.93,.955,ac);
          float bar = fract(t*21.); au = max(au, front*(1.-smoothstep(.70,.74,t))*(1.-smoothstep(.30,.33,ac))*smoothstep(.0,.07,bar)*(1.-smoothstep(.62,.70,bar)));
          float e = length(vec2((ac-.655)/.19, (t-.548 - (ac-.655)*.10)/.075)), ring = smoothstep(1.02,.95,e), eye = smoothstep(.66,.60,e);
          au = max(au, front*ring); gS.w = max(gS.w, front*eye);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.45,.012,.006), front*eye); au *= 1.-front*eye;
          float chev = fract(t*13. - ac*1.1); au = max(au, (1.-front)*hood*step(ac,.80)*smoothstep(.0,.05,chev)*(1.-smoothstep(.17,.22,chev)));
          gScale = (1.-au)*(1.-front*eye);
          vec2 sc = vec2(vU.x*34., t*46.); sc.x += .5*mod(floor(sc.y),2.); vec2 f = fract(sc)-vec2(.5,.35); gScale *= smoothstep(.62,.30,length(f*vec2(1.,.8)));
        } else {
          float k = fract(t*17.); au = smoothstep(.10,.12,t)*smoothstep(.0,.04,k)*(1.-smoothstep(.12,.16,k));
          vec2 sc = vec2(vU.x*13., t*150.); sc.x += .5*mod(floor(sc.y),2.); gScale = (1.-au)*smoothstep(.62,.30,length((fract(sc)-vec2(.5,.35))*vec2(1.,.8)));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb*(.55+.9*gScale), GOLD * mix(vec3(1.), vec3(1.,.22,.12), min(vFx.z,1.)), au); // struck: the gold turns red-hot
        gS.x = au; gS.y = mix(gS.y, .26, au);
      }
      #endif
      float mirrorish = gS.x * (1.-smoothstep(.13,.17,gS.y));
      float stone = 1. - gS.x, matte = stone * smoothstep(.5,.8,gS.y);
      gN = fbm3(q * 9.); float fine = FINE == 1 ? fbm3(q * 46.) : .5;
      gCarve = vRel < .5 || vRel > 2.5 ? 0. : vRel < 1.5 ? texture2D(uRelief, vec2(vU.x * 2., .75 + .25 * clamp(vU.y,.01,.99))).r : texture2D(uRelief, vU * .5).r;
      float ao = mix(.42, 1., smoothstep(0., .3, vObj.y));
      // sandstone: warm strata, pores, worn edges
      vec3 cStone = diffuseColor.rgb * mix(.62, 1.28, gN) * mix(.82, 1.12, fine) * (1. - .16 * smoothstep(.45,.75, vn3(vec3(q.xz*2., q.y*30.))));
      // granite / basalt / inlay: pinpoint crystals
      vec3 gc = q * 120., gi = floor(gc); float sp = FINE == 1 ? step(.93, h13(gi)) * smoothstep(.5,.15,length(gc-gi-.5)) : 0.;
      vec3 cHard = diffuseColor.rgb * mix(.8,1.25,gN) + vec3(.10,.075,.06) * sp * step(max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)), .09);
      // metal: hammered, with darker patina in the low places
      vec3 cMetal = diffuseColor.rgb * mix(vec3(.62,.60,.56), vec3(1.08), smoothstep(.25,.62, gN + .25*smoothstep(.1,.4,vObj.y)));
      diffuseColor.rgb = mix(mix(cHard, cStone, matte), mix(cMetal, vColor.rgb, mirrorish), gS.x) * mix(ao, 1., mirrorish);
      diffuseColor.rgb *= vRel > 1.5 && vRel < 2.5 ? 1. - .72 * gCarve : 1. - .55 * gCarve;
      diffuseColor.rgb *= mix(1., mix(.70, 1.05, vFx.z), uDull);
      gH = matte * (gN * .010 + fine * .0035) + gS.x * (1.-mirrorish) * gN * .0035 - gCarve * .0045 + gScale * .0035;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(gS.y + (gN - .5) * .32 * gS.y * (1.-mirrorish) + gCarve * .25, .05, 1.);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = gS.x;`)
      .replace('#include <normal_fragment_maps>', `{
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx);
        float det = dot(sx, R1) * faceDirection;
        vec3 gr = sign(det) * (dFdx(gH) * R1 + dFdy(gH) * R2);
        vec3 nb = abs(det) * normal - gr; if (dot(nb, nb) > 1e-14) normal = normalize(nb);
      }`)
      .replace('#include <emissivemap_fragment>', `
        float pul = .86 + .14 * sin(uTime * 3.2);
        totalEmissiveRadiance += vSurf.z * vFx.y * vec3(3.4, 1.75, .5) * pul;
        float ember = uIdle * (.72 + .28 * sin(uTime * 1.7 + vFx.w * 20.)) * (vRel > 1.5 && vRel < 2.5 ? gCarve * 3.4 + .12 : 1.); // at rest the engraving smoulders
        totalEmissiveRadiance += gS.w * uLit * (ember * (1. - min(vFx.z, 1.)) + vFx.z * mix(1., .16, gCarve)) * mix(.55, 1.12, pow(abs(dot(normalize(normal), normalize(vViewPosition))), 1.5));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse *= uShade; reflectedLight.directSpecular *= uShade;
      reflectedLight.indirectDiffuse *= uAmbD; reflectedLight.indirectSpecular *= uAmbS; // the mood of the hour
      { // the beam strikes the middle of the piece: a cheap local lamp, no real light needed
        float d2 = dot(vToC, vToC); vec3 L = vToC / sqrt(d2 + 1e-4);
        float nl = max(dot(normal, L), 0.), at = vFx.x / (.16 + d2 * 8.);
        vec3 V = normalize(vViewPosition), Hh = normalize(L + V);
        float sh = mix(70., 8., roughnessFactor), spc = pow(max(dot(normal, Hh), 0.), sh) * (sh + 8.) * .02;
        reflectedLight.directDiffuse += uHeat * at * nl * diffuseColor.rgb * (1. - metalnessFactor) * .24;
        reflectedLight.directSpecular += uHeat * at * spc * mix(vec3(.04), diffuseColor.rgb, metalnessFactor) * .20;
      }`)
      .replace('#include <opaque_fragment>', `outgoingLight = min(max(outgoingLight, 0.), vec3(12.));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ra-piece';
  m.userData.own = own;
  return m;
}

export function crystalMaterial(shared) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, // drawn after the beam, so the light is seen through the stone
    uniforms: { uTime: shared.uTime, uHeat: shared.uHeat },
    vertexShader: /* glsl */`
      attribute float aFace, aPlane; attribute vec4 iFx; varying vec3 vN, vW, vObj; varying float vFace, vPlane; varying vec4 vFx;
      void main(){ mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position,1.); vW = w.xyz; vN = mat3(m) * normal; vObj = position; vFace = aFace; vPlane = aPlane; vFx = iFx;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime; uniform vec3 uHeat; varying vec3 vN, vW, vObj; varying float vFace, vPlane; varying vec4 vFx;
      vec3 sky(vec3 r){ // cheap studio: overhead sun, two torches, warm floor pool, darkness between
        vec3 c = mix(vec3(.05,.035,.03), vec3(.02,.07,.11), smoothstep(-.4,.7,r.y));
        c += vec3(3.2,2.5,1.6) * smoothstep(.90,.96, r.y) + vec3(1.9,.95,.32) * smoothstep(.84,.95, dot(r, normalize(vec3(-.85,.42,.35)))) + vec3(1.9,.9,.28) * smoothstep(.86,.95, dot(r, normalize(vec3(.85,.3,.45))));
        return c + vec3(.55,.33,.15) * smoothstep(.10,.0,abs(r.y+.55)) + vec3(.4,.8,1.) * .5 * smoothstep(.9,.97, dot(r, normalize(vec3(.1,.77,-.64)))); }
      void main(){
        float on = vFx.x;
        if (vPlane > .5) { // the silvered plane: shows the reflecting line
          vec2 e = vec2(vObj.x/.375, (vObj.y-${BEAM_Y.toFixed(2)})/.2); float r = length(e), rim = smoothstep(.80,.93,r) * (1.-smoothstep(.97,1.,r));
          float sheen = .5 + .5*sin(vObj.x*30. + vObj.y*18. + uTime*.6);
          vec3 c = vec3(.10,.42,.50)*(.16+.10*sheen) + vec3(1.,.62,.20)*rim*.55 + uHeat * on * (.03 + rim*.35 + .16*exp(-r*r*6.));
          gl_FragColor = vec4(c, .30 + .55*rim);
        } else {
          vec3 V = normalize(cameraPosition - vW), N = normalize(vN); float f = gl_FrontFacing ? 1. : -1.; N *= f;
          float nv = clamp(dot(N,V),0.,1.), fr = .05 + .95*pow(1.-nv, 4.), tw = h12(vec2(vFace, 3.));
          vec3 refl = sky(reflect(-V,N)), refr1 = sky(refract(-V,N,.62));
          vec3 body = mix(vec3(.002,.045,.075), vec3(.010,.27,.33), tw*tw) * (.4 + .6*nv);
          float core = exp(-dot((vObj-vec3(0.,${BEAM_Y.toFixed(2)},0.))*vec3(3.2,4.6,3.2),(vObj-vec3(0.,${BEAM_Y.toFixed(2)},0.))*vec3(3.2,4.6,3.2)));
          float tk = pow(.5 + .5*sin(vFace*2.4 + uTime*2.1), 6.);
          vec3 c = body + refr1*vec3(.35,.8,.85)*.35 + refl*fr*1.3;
          c += on * (uHeat*(.10*core + .35*tk*core) + vec3(.02,.24,.28)*(.12 + 1.1*tw*tw) + refr1*vec3(.2,.5,.5)*.35);
          c += vFx.y * vec3(.9,.55,.2) * .22;
          float a = gl_FrontFacing ? .34 + .5*fr + .25*tw : .55;
          gl_FragColor = vec4(c, clamp(a, 0., .95));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** Ribbon that always faces the camera round its own axis. iA = x1,z1,x2,z2  iB = start distance, length, seed, 2 = draw over the wings of a sun disc
 *  iE = normals (xz) of the mirrors at the start and at the end, zero if none */
export function beamMaterial(u) {
  return new THREE.ShaderMaterial({ ...additive, side: THREE.DoubleSide, uniforms: u,
    vertexShader: /* glsl */`
      attribute vec4 iA, iB, iE; varying vec2 vP, vClip; varying vec4 vB; const float R = .36;
      void main(){ vec3 a = vec3(iA.x,${BEAM_Y.toFixed(3)},iA.y), b = vec3(iA.z,${BEAM_Y.toFixed(3)},iA.w), d = (b-a)/max(iB.y,1e-4);
        float along = position.x < .5 ? -.12 : iB.y + .12; vec3 p = a + d*along;
        vec3 wp = (modelMatrix*vec4(p,1.)).xyz, s = normalize(cross(d, cameraPosition - wp)); wp += s*position.y*R;
        vClip = vec2(dot(iE.xy, iE.xy) > .1 ? dot(wp.xz - iA.xy, iE.xy) : 1., dot(iE.zw, iE.zw) > .1 ? dot(wp.xz - iA.zw, iE.zw) : 1.); // stay on the struck side of the mirrors
        vP = vec2(along, position.y*R); vB = iB; gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
        vec4 nz = projectionMatrix*(viewMatrix*vec4(wp,1.) + vec4(0.,0.,(iB.w-1.)*position.x*.09,0.)); gl_Position.z = nz.z/nz.w*gl_Position.w; }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime, uReveal, uPulse, uCalm; uniform vec3 uCore, uHalo; varying vec2 vP, vClip; varying vec4 vB;
      void main(){
        float over = max(max(-vP.x, vP.x - vB.y), 0.), r = length(vec2(over*1.6, vP.y)), D = vB.x + clamp(vP.x, 0., vB.y);
        float on = 1. - smoothstep(uReveal-.22, uReveal, D); on *= smoothstep(.0,.03,vClip.x)*smoothstep(.0,.03,vClip.y); if (on <= .001) discard;
        float head = exp(-pow((D-uReveal+.2)*3.,2.)) * step(uReveal, 90.);
        float pulse = exp(-pow((D-uPulse)*1.6,2.));
        // smoke drifting through the light
        float n = vn2(vec2(D*2.6 - uTime*.55, vP.y*9. + vB.z)) * .6 + vn2(vec2(D*6.5 - uTime*1.1, vP.y*22. - uTime*.35 + vB.z)) * .4;
        float edge = 1. - smoothstep(.17, .355, r), w = 1. + pulse*1.5 + head*.5;
        float core = exp(-pow(r/(.0165*w),2.)), mid = exp(-pow(r/(.05*w),2.)), halo = exp(-r/(.072*w));
        float shimmer = .92 + .08*sin(uTime*7. + D*3.);
        vec3 c = uCore*(core + mid*.12)*shimmer + uHalo*(mid*.9 + halo*(.14 + 1.1*n*n)*edge);
        // dust motes: hashed cells sliding with the light, each lit by its distance to the core
        vec2 g = vec2((vB.x+vP.x)*7. - uTime*.35, vP.y*15.), id = floor(g), f = fract(g)-.5; float h = h12(id + floor(vB.z*7.));
        vec2 o = vec2(fract(h*71.3), fract(h*37.7))*.6-.3; float mote = smoothstep(.115,.0, length((f-o)*vec2(1.,.47))) * step(.66,h) * pow(.5+.5*sin(uTime*(1.2+h*2.6)+h*40.), 3.);
        c += uCore*mote*exp(-r/.13)*edge*.62;
        c *= 1. + pulse*3.2 + head*1.2;
        gl_FragColor = vec4(c*on, 1.); ${END} }` });
}

/** Light on the floor: multiplies what is already there, so the tiles really look lit. */
export function spillMaterial(u) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */`
      attribute vec4 iA, iB; varying vec2 vP; varying vec4 vB; const float R = .95;
      void main(){ vec2 d = (iA.zw-iA.xy)/max(iB.y,1e-4), s = vec2(-d.y,d.x); float along = position.x < .5 ? -.5 : iB.y+.5; vec2 p = iA.xy + d*along + s*position.y*R;
        vP = vec2(along, position.y*R); vB = iB; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(p.x,.014,p.y,1.); }`,
    fragmentShader: /* glsl */`
      uniform float uReveal, uPulse, uSpill; uniform vec3 uHalo; varying vec2 vP; varying vec4 vB;
      void main(){ float over = max(max(-vP.x, vP.x-vB.y),0.), r = length(vec2(over*1.5, vP.y)), D = vB.x + clamp(vP.x,0.,vB.y);
        float on = 1.-smoothstep(uReveal-.3,uReveal,D), pulse = exp(-pow((D-uPulse)*1.3,2.)), e = 1.-smoothstep(.45,.93,r);
        float l = (exp(-pow(r/.13,2.))*1.0 + exp(-pow(r/.42,2.))*.62) * e;
        vec3 c = mix(uHalo/max(max(uHalo.r,uHalo.g),uHalo.b), vec3(1.,.66,.30), .5);
        gl_FragColor = vec4(c*l*on*uSpill*(1.+pulse*2.), 1.); }` });
}

/** Billboards: iP = xyz,size  iC = rgb,kind(0 hit, 1 sun corona, 2 threat, 3 source)  iN = facing normal (0 = none), seed */
export function glowMaterial(u) {
  return new THREE.ShaderMaterial({ ...additive, uniforms: u,
    vertexShader: /* glsl */`
      attribute vec4 iP, iC, iN; varying vec2 vQ; varying vec4 vC; varying float vS;
      void main(){ vec4 v = viewMatrix*modelMatrix*vec4(iP.xyz,1.); vec3 toC = normalize(cameraPosition - iP.xyz);
        float front = dot(iN.xyz,iN.xyz) < .01 ? 1. : smoothstep(-.10,.25, dot(iN.xyz, toC));
        v.xy += position.xy*iP.w; vQ = position.xy; vC = vec4(iC.rgb*front, iC.a); vS = iN.w; gl_Position = projectionMatrix*v;
        vec4 n = projectionMatrix*(v + vec4(0.,0.,.42,0.)); gl_Position.z = n.z/n.w*gl_Position.w; }`,   // sort in front of the piece it sits on
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime; varying vec2 vQ; varying vec4 vC; varying float vS;
      void main(){ float r = length(vQ), a = atan(vQ.y,vQ.x), e = pow(max(1.-r,0.),2.), l = 0.; vec3 add = vec3(0.);
        if (vC.a < .5) { // hit: hot spot, four soft spikes, faint ring
          float k = pow(abs(cos(a*2. + vS)), 60.), k2 = pow(abs(cos(a*4. + vS + .4 + uTime*.12)), 24.);
          float hot = exp(-r*r*190.); l = exp(-r*8.5)*.7 + (k*exp(-r*5.) + k2*exp(-r*9.)*.6)*.55*e; add = vec3(1.,.93,.8)*hot*dot(vC.rgb,vec3(.42)); 
        } else if (vC.a < 1.5) { // corona: long and short rays turning against each other round the disc
          float R = r*2.05, n = vn2(vec2(a*5.1+20., uTime*.35+vS)), rays = pow(.5+.5*cos(a*16.+uTime*.22),5.)*.75 + pow(.5+.5*cos(a*9.-uTime*.3+vS),9.);
          float out_ = smoothstep(.42,.56,R); l = out_*(exp(-(R-.45)*4.6)*(.62+.35*n) + rays*exp(-(R-.45)*2.1)*.75)*e*1.5;
          l += exp(-R*2.6)*.10;
        } else if (vC.a < 2.5) { float n = vn2(vQ*5. + vec2(0.,-uTime*1.6)); l = exp(-r*3.4)*(.15+.85*n*n)*e*1.5;
        } else { float k = pow(abs(cos(a*3.+uTime*.1)),40.); l = exp(-r*7.)*.7 + k*exp(-r*5.)*.2*e; }
        gl_FragColor = vec4((vC.rgb*l + add)*smoothstep(1.,.75,r), 1.); ${END} }` });
}

/** Stateless sparks: the CPU only writes a birth record. iS = origin, birth  iV = velocity, life  iC = colour, size */
export function sparkMaterial(u) {
  return new THREE.ShaderMaterial({ ...additive, uniforms: u,
    vertexShader: /* glsl */`
      attribute vec4 iS, iV, iC; uniform float uTime; varying vec2 vQ; varying vec3 vC;
      void main(){ float t = uTime - iS.w, k = t/iV.w; if (t < 0. || k >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
        float dr = (1.-exp(-2.2*t))/2.2; vec3 p = iS.xyz + iV.xyz*dr - vec3(0.,1.15*t*t*.5,0.); p.y = max(p.y,.03);
        vec3 vel = iV.xyz*exp(-2.2*t) - vec3(0.,1.15*t,0.); vec4 v = viewMatrix*vec4(p,1.); vec2 d = (viewMatrix*vec4(vel,0.)).xy; float sp = length(d); d = sp > .02 ? d/sp : vec2(0.,1.);
        float s = iC.w*(1.-k*k); v.xy += d*position.y*s*(1.+sp*2.6) + vec2(d.y,-d.x)*position.x*s; vQ = position.xy; vC = iC.rgb*(1.-k)*(.7+.3*sin(t*38.+iS.x*50.)); gl_Position = projectionMatrix*v; }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ); gl_FragColor = vec4(vC*(exp(-r*r*14.)*1.6 + exp(-r*4.)*.35)*smoothstep(1.,.7,r),1.); ${END} }` });
}

/** Soft contact shadow under every piece. */
export function contactMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `varying vec2 vQ; void main(){ vQ = position.xz; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vQ; void main(){ float r = length(vQ)*.78; gl_FragColor = vec4(0.,0.,0., .72*(1.-smoothstep(.36,.76,r))); }` });
}
