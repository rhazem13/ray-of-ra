// Light and air of the ending. Everything that is drawn shares these uniforms and functions, so that land, water, stone and sky agree.
export const AIR = `
#define cam cameraPosition
uniform vec3 uZen,uMid,uLow,uHor,uAnti,uGlow,uSun,uMist;uniform vec2 uAz;uniform vec4 uAir;uniform float uTime;
vec3 skyAt(vec3 d,float g){
  float e=max(d.y,0.),a=dot(d.xz,uAz)/max(length(d.xz),1e-4),w=.5+.5*a;w*=w;
  vec3 c=mix(uZen,uMid,exp(-e*3.1));
  c=mix(c,mix(uAnti,uLow,w),exp(-e*(9.-3.*w)));
  c=mix(c,mix(uAnti*1.15,uHor,w*w),exp(-e*(26.-10.*w)));
  float mu=max(dot(d,uSun),0.);
  return c+uGlow*(.05*pow(mu,7.)+.09*pow(mu,40.)+g*.46*.0010/(.0010+1.-mu));}
vec3 skyBase(vec3 d){return skyAt(d,1.);}
float layer(float a,float b,float H){a=exp(-max(a,0.)/H);b=exp(-max(b,0.)/H);return a-b;}
/* one exact integral along the ray for the wide haze and one for the mist that lies in the valley */
float airDepth(vec3 p,float D){float h=p.y-cam.y;h=abs(h)<.5?.5:h;float y=cam.y+h;return D*(uAir.x*150.*layer(cam.y,y,150.)+uAir.y*9.*layer(cam.y+13.5,y+13.5,9.))/h;}
vec3 haze(vec3 c,vec3 p){
  vec3 v=p-cam;float D=length(v);vec3 d=v/D;
  float f=1.-exp(-max(airDepth(p,D),0.));f=max(f,smoothstep(1900.,2800.,D));
  vec3 s=skyAt(normalize(vec3(d.x,max(d.y,0.)*.6+.012,d.z)),.12);
  return mix(c,mix(s,s*.55+uMist,smoothstep(-6.,-15.,p.y)*.6),f);}
`;

export const LIGHT = AIR + `
uniform vec3 uSunCol,uAmbUp,uAmbLow,uAmbGlow,uDoor,uBeam;uniform vec4 uRay;uniform vec2 uRayDir;
uniform highp sampler2DShadow uShadow;uniform mat4 uShadowM;uniform float uShadowOn;
const vec3 DN=vec3(.951057,0.,-.309017),DU=vec3(-.309017,0.,-.951057);
/* where the first light has reached: it runs in from the horizon on a line, then widens over the land. y = the line alone */
vec2 reach(vec3 p){vec2 q=p.xz-uRay.zw;float a=dot(q,uRayDir),b=abs(q.x*uRayDir.y-q.y*uRayDir.x),h=smoothstep(uRay.x-26.,uRay.x+4.,a);
  h*=smoothstep(3.+uRay.y*2.,uRay.y,p.y-15.5-a*.127); // the ray is a line, not a wall of light
  return vec2(h*smoothstep(uRay.y*1.4+.5,uRay.y*.6,b),h*exp(-b*b*.22)*smoothstep(900.,800.,a));}
float tomb(vec3 p){vec4 s=uShadowM*vec4(p,1.);vec3 r=abs(s.xyz-.5);if(uShadowOn<.5||max(r.x,max(r.y,r.z))>.495)return 1.;
  float o=0.,e=.0011;s.z-=.0016;for(int i=0;i<4;i++)o+=textureLod(uShadow,vec3(s.xy+vec2(i&1,i>>1)*2.*e-e,s.z),0.);return mix(o*.25,1.,smoothstep(.40,.49,max(r.x,r.y)));}
/* the open door: a big soft window of gold, and what the sand in front of it throws back */
vec3 doorLight(vec3 p,vec3 n){
  float X=dot(p,DU),Z=dot(p,DN),A=abs(X),z=max(Z,0.);
  float w=2.9+z*.5,m=smoothstep(w*1.25,w*.55,A)*smoothstep(-.4,.3,Z)*smoothstep(8.5,3.,p.y-z*.30);
  vec3 s=DU*clamp(X,-2.,2.)+vec3(0.,clamp(p.y,1.,4.5),0.)-DN*1.5-p;s=normalize(s);
  vec3 b=DN*6.+vec3(0.,.4,0.)-p;float bb=dot(b,b);
  return uDoor*(m*max(dot(n,s)*.75+.25,0.)*1.5/(1.+z*z*.013)+1.15*max(dot(n,b/sqrt(bb))*.62+.38,0.)/(1.+bb*.036));}
vec3 lit(vec3 alb,vec3 n,vec3 p,float ao,float sun,float thru){
  float nl=dot(n,uSun);vec2 r=reach(p);
  float g=dot(n,normalize(vec3(uAz.x,.42,uAz.y)))*.5+.5;
  float key=max(nl,0.);key=key/(key+.30)*1.12; // low sun: flat sand still catches it, walls do not burn
  vec3 c=uSunCol*(key+thru*max(-nl,0.))*sun*r.x+uBeam*r.y*(.16+max(nl,0.));
  c+=(uAmbGlow*g*g+mix(uAmbLow,uAmbUp,n.y*.5+.5))*ao;
  return alb*(c+doorLight(p,n)*ao);}
`;

export const HASH = `
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
`;

/** Two tiles made once on the GPU. NOISE: r, g = soft clouds, b = long streaks, a = fine grain. RIPPLES: normal x, z, height, sparkle. */
export const NOISE_TILE = HASH + `varying vec2 vUv;
float vn(vec2 p,vec2 c){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(mod(i,c)),h21(mod(i+vec2(1,0),c)),f.x),mix(h21(mod(i+vec2(0,1),c)),h21(mod(i+vec2(1,1),c)),f.x),f.y);}
float fb(vec2 u,vec2 c,float s){float a=.5,o=0.;for(int i=0;i<6;i++){o+=a*vn(u*c+s,c);c*=2.;a*=.52;s+=17.;}return o;}
void main(){vec2 u=vUv;float w=fb(u,vec2(3.),5.);
  float s=fb(u+vec2(0.,(w-.5)*.10),vec2(2.,16.),41.);
  gl_FragColor=vec4(smoothstep(.2,.8,fb(u,vec2(4.),0.)),smoothstep(.2,.8,fb(u+(w-.5)*.2,vec2(5.),90.)),smoothstep(.2,.8,s),vn(u*256.,vec2(256.)));}`;
export const RIPPLE_TILE = HASH + `varying vec2 vUv;
float vn(vec2 p,vec2 c){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(mod(i,c)),h21(mod(i+vec2(1,0),c)),f.x),mix(h21(mod(i+vec2(0,1),c)),h21(mod(i+vec2(1,1),c)),f.x),f.y);}
float H(vec2 u){float w=vn(u*vec2(4.,9.),vec2(4.,9.))*1.5+vn(u*vec2(7.,21.)+3.,vec2(7.,21.))*.7+vn(u*3.+8.,vec2(3.))*.9;
  float t=fract(u.x*18.+w),r=t<.72?t/.72:(1.-t)/.28;r=r*r*(3.-2.*r);
  return r*(.45+.55*vn(u*vec2(6.,14.)+5.,vec2(6.,14.)))+.22*vn(u*64.,vec2(64.));}
void main(){float e=1./1024.;vec2 u=vUv;float h=H(u);
  vec2 d=vec2(H(u+vec2(e,0.))-h,H(u+vec2(0.,e))-h)*vec2(9.,9.);
  gl_FragColor=vec4(clamp(-d*.5+.5,0.,1.),h,h21(floor(u*512.)));}`;
/** ROCK: relief of weathered sandstone. Normal x, y, height, grain. Broken blocks, beds that stand out, fine pitting. */
export const ROCK_TILE = HASH + `varying vec2 vUv;
float vn(vec2 p,vec2 c){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(mod(i,c)),h21(mod(i+vec2(1,0),c)),f.x),mix(h21(mod(i+vec2(0,1),c)),h21(mod(i+vec2(1,1),c)),f.x),f.y);}
float slab(vec2 u,vec2 c,float s){vec2 p=u*c,i=floor(p),f=p-i,k=vec2(0.);float a=9.,b=9.; // cells, each a tilted face
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),o=h22(mod(i+g,c)+s)*.8+.1,d=g+o-f;float m=dot(d,d);if(m<a){b=a;a=m;k=vec2(h21(mod(i+g,c)+s+3.),dot(d,h22(mod(i+g,c)+s+9.)-.5));}else if(m<b)b=m;}
  return k.x*.55+k.y*.9-.35*smoothstep(.10,.0,sqrt(b)-sqrt(a));}
float H(vec2 u){vec2 w=vec2(vn(u*5.,vec2(5.)),vn(u*5.+9.,vec2(5.)))-.5;u+=w*.05;
  float h=slab(u,vec2(5.,7.),1.)*.60+slab(u+w*.04,vec2(13.,19.),20.)*.24+slab(u,vec2(37.,53.),50.)*.075;
  float y=u.y*9.+w.x*1.2,t=fract(y);h+=(.55+.45*h21(vec2(mod(floor(y),9.),4.)))*smoothstep(0.,.25,t)*smoothstep(1.,.72,t)*.20; // beds
  float a=.10;vec2 c=vec2(16.);for(int i=0;i<5;i++){h+=a*(1.-abs(2.*vn(u*c+float(i)*7.,c)-1.));c*=2.;a*=.5;}return h;}
void main(){float e=1./1024.;vec2 u=vUv;float h=H(u);vec2 d=vec2(H(u+vec2(e,0.))-H(u-vec2(e,0.)),H(u+vec2(0.,e))-H(u-vec2(0.,e)))*14.;d/=sqrt(1.+dot(d,d));
  gl_FragColor=vec4(-d*.5+.5,clamp(h*.75,0.,1.),h21(floor(u*512.)));}`;
