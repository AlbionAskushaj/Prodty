import { NOISE, SKYMAP } from './common'
// Colours here are the colours you see. Light falls in flat washes with a wandering edge, and shade is drawn with a pen.
export const PEN = /* glsl */`
uniform vec3 uCam,uKey,uLampPos;uniform float uLamp,uTime,uClip;uniform sampler2D uMoonSh;uniform samplerCube uLampSh;uniform mat4 uMoonM;
const vec3 INK=vec3(.030,.062,.085),MISTC=vec3(.40,.60,.62),NIGHT=vec3(.055,.17,.225);
float pen(float c,float w,float brk){float f=abs(fract(c)-.5)*2.,a=fwidth(c)*2.;return smoothstep(w+a,w-a*.4,f)*brk*smoothstep(.9,.45,a);}
float hatch(vec3 q,vec3 dir,float sp,float w){float n=vn3(q/sp*.16);return pen(dot(q,dir)/sp+n*1.3,w*(.55+.9*vn3(q/sp*.33+7.)),smoothstep(.22,.42,vn3(q/sp*.21+31.)+w*.5));}
float keySh(vec3 P,vec3 N){vec4 q=uMoonM*vec4(P+N*.012,1.);vec3 s=q.xyz/q.w*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)return 1.;float o=0.;for(int i=0;i<5;i++){float a=float(i)*1.2566;o+=step(s.z-.0016,texture(uMoonSh,s.xy+vec2(cos(a),sin(a))*.0009).r);}return o/5.;}
float lampSh(vec3 P,vec3 N){vec3 d=P+N*.006-uLampPos;float l=length(d);vec3 n=d/l,t=normalize(cross(n,vec3(.31,.94,.12))),b=cross(n,t);float o=0.;for(int i=0;i<5;i++){float a=float(i)*1.2566;o+=step(l-.014-l*.012,texture(uLampSh,n+(t*cos(a)+b*sin(a))*.012).r);}return o/5.;}
vec3 paint(vec3 P,vec3 N,vec3 q,vec3 dark,vec3 base,vec3 lite,float occ,float hk){
 float d=length(P-uCam),sp=.0062*exp2(clamp(floor(log2(d/1.0)+.5),-1.,6.)),n=fb3(q*14.,3)-.5,k=dot(N,uKey)*.62+.38;k=min(k,mix(.16,1.,keySh(P,N)))*occ;
 float a=smoothstep(.30,.36,k+n*.22),b=smoothstep(.70,.76,k+n*.22);
 vec3 c=mix(dark,base,a);c=mix(c,lite,b*.85);c*=.93+.14*fb3(q*5.+3.,3);
 vec3 L=uLampPos-P;float l2=dot(L,L),w=uLamp*max(0.,dot(N,normalize(L))*.75+.25)/(l2+.03)*lampSh(P,N);float w1=smoothstep(.22,.32,w+n*.25),w2=smoothstep(.95,1.15,w+n*.5);
 vec3 warm=base*vec3(1.38,1.16,.80)+vec3(.12,.07,.0);c=mix(c,warm,w1*.8);c=mix(c,lite*vec3(1.18,1.02,.70)+vec3(.20,.13,.02),w2*.8);
 float sh=clamp(1.-k*1.45-w1*.55-w2*.4,0.,1.);float ink=hatch(q,normalize(vec3(.5,.78,.30)),sp,sh*.52)*hk;ink=max(ink,hatch(q+3.,normalize(vec3(-.62,.70,.28)),sp,max(0.,sh-.62)*.7)*hk);
 return mix(c,INK,ink*.72);}
vec3 far_(vec3 c,vec3 P){float d=length(P-uCam);float f=1.-exp(-d/4300.);return mix(c,mix(MISTC,vec3(.30,.50,.58),.4),f*.80);}
`
const VS_INST = `
#ifdef USE_INSTANCING
#define WM (modelMatrix*instanceMatrix)
#else
#define WM modelMatrix
#endif
`
const head = NOISE + SKYMAP + PEN + `in vec3 vP,vN,vO;in float vSeed,vEdge,vSize;out vec4 o;`
const v3 = (c: number[]) => `vec3(${c.map(n => n.toFixed(4)).join()})`, hex = (h: number) => v3([h >> 16 & 255, h >> 8 & 255, h & 255].map(n => n / 255))
export const wash = (dark: number, base: number, lite: number, pre = '', hk = 1) => head + `void main(){if(vP.y<uClip)discard;vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 q=vO;float occ=1.;vec3 D=${hex(dark)},B=${hex(base)},L=${hex(lite)};${pre} o=vec4(paint(vP,N,q,D,B,L,occ,${hk.toFixed(2)}),1.);}`
export const stoneFS = wash(0x123440, 0x35606a, 0x7fa9a4, `q+=vSeed*9.;float r=h11(vSeed*91.);D=mix(D,vec3(.10,.17,.21),r);B=mix(B,vec3(.30,.38,.38),r);L=mix(L,vec3(.63,.70,.62),r);
 occ=mix(.45,1.,smoothstep(-.8,.3,N.y));float m=smoothstep(.12,.20,vSize*(.7+.6*r))*smoothstep(.10,.18,N.y-.32+(fb3(q*9.,3)-.5)*1.1)*smoothstep(.02,.08,vP.y);D=mix(D,vec3(.06,.20,.17),m);B=mix(B,vec3(.20,.40,.19),m);L=mix(L,vec3(.52,.66,.27),m);`)
export const groundFS = wash(0x0c3334, 0x24584a, 0x5f8f45, `vec2 p=vP.xz;q=vP;float w=smoothstep(.055,.02,vP.y+(fb3(vP*5.,3)-.5)*.05);D=mix(D,vec3(.075,.20,.24),w);B=mix(B,vec3(.28,.40,.40),w);L=mix(L,vec3(.55,.64,.55),w);
 float tuft=fb3(vec3(p*7.,1.),3);occ=mix(.62+.62*tuft,1.,w*.6);`, .42)
export const metalFS = wash(0x14262d, 0x43504f, 0xb59a62, `D=vec3(.060,.110,.135);B=vec3(.200,.255,.255);L=vec3(.53,.52,.38);float v=smoothstep(.54,.60,fb3(q*24.+7.,3));B=mix(B,vec3(.25,.45,.41),v*.8);D=mix(D,vec3(.09,.22,.22),v*.7);
 occ=.9;float e=vEdge*smoothstep(.36,.5,fb3(q*15.,3));B=mix(B,vec3(.70,.58,.34),e*.75);`, .55)
export const glassFS = head + `uniform float uFog;uniform vec3 uWick;void main(){if(vP.y<uClip)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);float back=gl_FrontFacing?0.:1.;if(back>.5)N=-N;
 vec2 p=vec2(atan(vO.x,vO.z)*.075,vO.y);float rim=1.-max(dot(N,V),0.);float a=.10+.26*smoothstep(.45,.95,rim);vec3 c=vec3(.42,.66,.68);
 float w=uLamp/(dot(uWick-vP,uWick-vP)+.012);float g=smoothstep(.2,1.4,w*.32);c=mix(c,vec3(1.,.80,.42),g);a+=g*.16;
 float cl=smoothstep(.42,.50,uFog*(.65+.7*fb3(vO*17.+3.,3))*smoothstep(.02,.07,vO.y-.035)-.05)*(1.-back);c=mix(c,mix(vec3(.62,.78,.77),vec3(1.,.88,.62),g),cl);a=mix(a,.60,cl);
 if(back<.5){float s=smoothstep(.0035,.0022,abs(p.x-.030+p.y*.06-.012))*smoothstep(.085,.10,p.y)*smoothstep(.215,.20,p.y)+smoothstep(.0014,.0006,abs(p.x-.039+p.y*.06-.012))*smoothstep(.10,.11,p.y)*smoothstep(.17,.16,p.y);c=mix(c,vec3(.95,.98,.92),s);a=max(a,s*.8);
  // a few drops, each one drawn
  vec2 q=p*62.,i=floor(q);vec2 h=h22(i+3.);if(h.x<.24){vec2 r=q-i-.5-(h22(i+9.)-.5)*.4;r.y=r.y*.72+.05;float R=.16+.12*h.y,d=length(r)/R;r.x*=1.;float body=smoothstep(1.05,.92,d),ln=smoothstep(.62,.80,d)*body;c=mix(c,vec3(.72,.88,.86),body);a=max(a,body*.55);c=mix(c,INK,ln*.75);a=max(a,ln*.8);float hi=smoothstep(.34,.22,length(r/R-vec2(-.25,.3)));c=mix(c,vec3(1.),hi);a=max(a,hi);}}
 o=vec4(c*a,a);}`
export const barkFS = head + `void main(){if(vP.y<uClip)discard;vec3 N=normalize(vN);vec3 q=vP;float g=vn3(vec3(vO.x*7.,vO.y*70.,2.));float ln=smoothstep(.08,.02,abs(g-.5))*.65;vec3 c=paint(vP,N,q,vec3(.13,.15,.15),vec3(.33,.30,.23),vec3(.60,.53,.38),1.,.7);o=vec4(mix(c,INK,ln*.8),1.);}`
export const barkVS = VS_INST + `out vec3 vP,vN,vO;out float vSeed,vEdge,vSize;void main(){vec4 w=WM*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(WM)*normal);vO=vec3(uv.y,uv.x,0);vSeed=.3;vEdge=0.;vSize=1.;gl_Position=projectionMatrix*viewMatrix*w;}`
export const leafVS = VS_INST + `in float aEdge;uniform float uTime,uSway;out vec3 vP,vN,vO;out float vSeed,vEdge,vSize;
void main(){mat4 m=WM;float s=fract(sin(dot(m[3].xz,vec2(12.98,78.23)))*43758.5);vec4 w=m*vec4(position,1.);float y=uv.y;float g=sin(uTime*1.0+m[3].x*1.7+m[3].z)*.55+sin(uTime*2.1+s*20.)*.22+.2;w.xyz+=vec3(.10,-.025,.05)*g*y*y*length(m[1].xyz);vP=w.xyz;vN=normalize(mat3(m)*normal);vO=vec3(uv,s);vSeed=s;vEdge=aEdge;vSize=1.;gl_Position=projectionMatrix*viewMatrix*w;}`
export const leaf = (dark: number, base: number, lite: number, extra = '') => head + `void main(){if(vP.y<uClip)discard;vec3 N=normalize(vN);vec3 D=${hex(dark)},B=${hex(base)},L=${hex(lite)};if(dot(N,uKey)<0.)N=mix(N,-N,.75);N=normalize(N+vec3(0,.5,0));vec3 q=vP;B=mix(B,L,vSeed*vSeed*.45);${extra}vec3 c=paint(vP,N,q,D,B,L,mix(.35,1.,smoothstep(0.,.35,vO.y)),0.);
 float mid=smoothstep(.10,.03,abs(vO.x-.5))*step(.0,vO.x)*smoothstep(2.6,1.2,length(vP-uCam));c=mix(c,vec3(.93,.72,.30),smoothstep(-1.60,-1.66,vO.x)*step(-2.1,vO.x));c=mix(c,INK,mid*.40);o=vec4(c,1.);}`
export const farFS = NOISE + SKYMAP + PEN + `in vec3 vP;in vec2 vU;out vec4 o;uniform sampler2D uR;
void main(){if(vP.y<uClip)discard;vec4 r=texture(uR,vU);vec3 N=normalize(vec3(-r.x,1.,-r.y));vec3 v=normalize(vP-uCam);float d=length(uCam-vP),az=atan(v.x,-v.z),el=v.y;float n=fb3(vP/90.,4)-.5;
 float k=dot(N,normalize(vec3(.75,.42,.25)))*.75+.25;k*=mix(.45,1.,r.w);float a=smoothstep(.30,.36,k+n*.30),b=smoothstep(.60,.66,k+n*.30);
 float snow=smoothstep(.47,.52,N.y*.55+n*.55+clamp((vP.y-330.)/900.,-.6,.42));vec3 D=mix(vec3(.075,.20,.25),vec3(.33,.53,.61),snow),B=mix(vec3(.15,.33,.36),vec3(.62,.78,.79),snow),L=mix(vec3(.30,.48,.45),vec3(.90,.93,.84),snow);
 float veg=smoothstep(190.,90.,vP.y+n*120.);D=mix(D,vec3(.045,.17,.19),veg);B=mix(B,vec3(.085,.26,.25),veg);L=mix(L,vec3(.16,.36,.30),veg);
 vec3 c=mix(D,B,a);c=mix(c,L,b);
 // pen strokes run down the gullies
 float sl=clamp(r.x*1.1,-1.3,1.3);float sp=.0052;float h=pen((az+el*sl*.55)/sp+vn3(vec3(az*60.,el*60.,1.))*1.6,(1.-smoothstep(.10,.62,k+n*.2))*.55,smoothstep(.30,.5,vn3(vec3(az*150.,el*90.,5.))+.12));c=mix(c,INK,h*.55*smoothstep(15.,120.,vP.y));
 c=far_(c,vP);float mist=exp(-max(vP.y,0.)/(38.+60.*fb3(vec3(az*7.+uTime*.004,2.,0.),3)));c=mix(c,MISTC,mist*.80*smoothstep(200.,1300.,d));o=vec4(c,1.);}`
export const treeFS = NOISE + SKYMAP + PEN + `in vec3 vP,vN;in vec2 vU;in float vS;out vec4 o;void main(){if(vP.y<uClip)discard;if(vU.x>=0.){float x=abs(vU.x-.5)*2.,y=vU.y;float w=(1.-y)*.95+.05,f=abs(fract(y*5.-x*1.6)*2.-1.);if(x>w*(.5+.5*f))discard;}
 float k=dot(normalize(vN),normalize(vec3(.8,.4,.2)));vec3 c=vU.x<0.?vec3(.05,.12,.14):mix(vec3(.035,.155,.17),vec3(.075,.25,.225),vS);c=mix(c,c*1.5+vec3(.05,.07,.02),smoothstep(.12,.2,k));c=far_(c,vP);float m=exp(-max(vP.y-1.,0.)/15.)*smoothstep(150.,900.,length(vP-uCam));o=vec4(mix(c,MISTC,m*.8),1.);}`
export const flameFS = NOISE + `in vec2 vUv;out vec4 o;uniform float uTime,uOn,uEmber;
void main(){vec2 p=vec2((vUv.x-.5)*.9,(vUv.y-.14)*1.25);float y=p.y;float t=floor(uTime*12.)/12.;p.x+=(vn3(vec3(0.,y*3.-t*2.4,t*.7))-.5)*.24*smoothstep(.1,1.,y);
 float w=.17*pow(clamp(y/.24+.2,0.,1.),.55)*pow(clamp(1.-y/.96,0.,1.),.9),x=abs(p.x),a=fwidth(p.x)*1.2+1e-4;float b0=smoothstep(w+a,w-a,x)*step(0.,.96-y)*step(-.05,y),b1=smoothstep(w*.72+a,w*.72-a,x+max(0.,y-.62)*.3)*step(.02,y),b2=smoothstep(w*.38+a,w*.38-a,x+max(0.,y-.42)*.4)*step(.04,y);
 vec3 c=vec3(.93,.50,.16);c=mix(c,vec3(1.,.76,.30),b1);c=mix(c,vec3(1.,.97,.80),b2);float al=b0*uOn;vec4 k=vec4(c*al,al);
 float r=length(vec2(p.x-.02,p.y)/vec2(1.,1.1));float e=uEmber*(1.-uOn);float em=smoothstep(.050,.042,r)*e,ec=smoothstep(.028,.020,r)*e,gl=(smoothstep(.17,.155,r)*.16+smoothstep(.10,.09,r)*.22)*e;
 k=mix(k,vec4(1.,.60,.24,1.)*gl,gl);k=mix(k,vec4(.98,.50,.17,1.),em);k=mix(k,vec4(1.,.90,.62,1.),ec);o=k;}`
export const wickFS = head + `void main(){if(vP.y<uClip)discard;o=vec4(mix(vec3(.05,.07,.08),vec3(.95,.45,.15),smoothstep(.72,.9,vEdge)),1.);}`
// what the outliner reads: which way it faces, how far it is
export const nrmFS = `in vec3 vP,vN;uniform vec3 uCam;uniform float uClip;out vec4 o;void main(){if(vP.y<uClip)discard;vec3 N=normalize(vN);o=vec4(N,length(vP-uCam));}`
export const nrmLeafFS = `in vec3 vP,vO;in float vSeed;uniform vec3 uCam;uniform float uClip;out vec4 o;void main(){if(vP.y<uClip)discard;float a=vSeed*6.28;o=vec4(normalize(vec3(cos(a),.5,sin(a))),length(vP-uCam));}`
export const nrmFarFS = `in vec3 vP;in vec2 vU;uniform sampler2D uR;uniform vec3 uCam;out vec4 o;void main(){if(vP.y<.0)discard;vec4 r=textureLod(uR,vU,2.5);o=vec4(normalize(vec3(-r.x,1.,-r.y)),length(vP-uCam));}`
export const nrmTreeFS = `in vec3 vP;in vec2 vU;in float vS;uniform vec3 uCam;out vec4 o;void main(){if(vU.x>=0.){float x=abs(vU.x-.5)*2.,y=vU.y;float w=(1.-y)*.95+.05,f=abs(fract(y*5.-x*1.6)*2.-1.);if(x>w*(.5+.5*f))discard;}float a=vS*6.28;o=vec4(cos(a),0.,sin(a),length(vP-uCam));}`
const POS = `uniform sampler2D uDepth;uniform mat4 uIVP;vec3 posAt(vec2 uv,float z){vec4 p=uIVP*vec4(vec3(uv,z)*2.-1.,1.);return p.xyz/p.w;}`
export const COMP = NOISE + SKYMAP + PEN + POS + /* glsl */`
in vec2 vUv;out vec4 o;uniform sampler2D uG,uA,uRef,uC0,uC1,uWa,uWb,uGr,uAo,uFogT;uniform float uCm,uPix,uOn;uniform vec3 uMoonDir;uniform mat4 uVP;uniform vec4 uGb;uniform float uAsp2;
vec4 cloud(vec3 d){vec2 u=cloudUv(d);return mix(texture(uC0,u),texture(uC1,u),uCm);}
vec3 sky(vec3 d,float ink){float el=asin(clamp(d.y,0.,1.)),az=atan(d.x,-d.z);float n=fb3(vec3(az*5.,el*7.,3.),4)-.5;float t=pow(clamp(el/.62,0.,1.),.75);vec3 c=mix(vec3(.47,.68,.67),vec3(.17,.42,.50),smoothstep(.0,.42,t+n*.16));c=mix(c,vec3(.055,.215,.31),smoothstep(.35,1.,t+n*.18));
 float mu=acos(clamp(dot(d,uMoonDir),-1.,1.));vec3 cream=vec3(.97,.94,.78);
 c=mix(c,vec3(.60,.76,.70),smoothstep(.30,.29,mu+n*.03)*.16);c=mix(c,vec3(.72,.82,.71),smoothstep(.185,.178,mu+n*.02)*.22);c=mix(c,vec3(.85,.88,.72),smoothstep(.105,.10,mu+n*.01)*.30);
 // stars, each a small pen cross or dot
 {vec2 g=vec2(az*cos(el),el)*26.,i=floor(g);vec2 h=h22(i+5.);if(h.x>.66&&el>.12){vec2 r=(g-i-.5-(h22(i+2.)-.5)*.7)/26./uPix;float z=(1.+2.6*pow(h.y,4.))*.0011/uPix*.62;float tw=.72+.28*sin(uTime*(1.+2.*h.y)+h.x*90.);vec2 q=abs(r)/z;float s=smoothstep(1.,.35,length(q))+(h.y>.72?smoothstep(1.,.2,q.x*2.6+q.y*.42)+smoothstep(1.,.2,q.y*2.6+q.x*.42):0.);c=mix(c,cream,clamp(s,0.,1.)*tw*smoothstep(.12,.3,el));}}
 // the moon, inked
 {float R=.046;vec3 T_=normalize(cross(vec3(0,1,0),uMoonDir)),B_=cross(uMoonDir,T_);vec2 p=vec2(dot(d,T_),dot(d,B_))/R;float r=length(p),a=uPix/R*1.2;if(r<1.2){float m=fb3(vec3(p*1.7+4.,2.),4);vec3 k=mix(cream,vec3(.80,.84,.70),smoothstep(.50,.53,m));k=mix(k,vec3(.70,.78,.68),smoothstep(.60,.63,m)*.6);float cr=0.;for(int i=0;i<6;i++){vec2 q=p-(h22(vec2(float(i),8.))-.5)*1.3;float l=length(q),R2=.07+.09*h11(float(i)+2.);cr=max(cr,smoothstep(a*1.2,0.,abs(l-R2)-.008)*step(0.,q.x*.7+q.y));}k=mix(k,vec3(.40,.52,.50),cr*.6);k=mix(k,vec3(.62,.72,.66),smoothstep(.0,.06,r-.80+.30*dot(normalize(p+1e-4),vec2(-.6,-.8))*.5-.1)*.55);c=mix(c,k,smoothstep(1.+a,1.-a,r));c=mix(c,INK,smoothstep(a*1.6,0.,abs(r-1.)-.010)*.55);}}
 // clouds in three washes, with a pen line round each
 vec4 k=cloud(d);float in_=smoothstep(1.55,1.35,abs(az)),q=(1.-k.a)*in_*smoothstep(.050,.085,mu);float lit=smoothstep(.9,.15,mu);vec3 c1=mix(vec3(.17,.37,.44),vec3(.42,.62,.62),lit),c2=mix(vec3(.23,.45,.50),vec3(.70,.82,.73),lit),c3=mix(vec3(.12,.30,.38),vec3(.28,.49,.53),lit);
 float w=.012;float e1=smoothstep(.30,.30+w,q),e2=smoothstep(.58,.58+w,q),e3=smoothstep(.86,.86+w,q);c=mix(c,c2,e1*.80);c=mix(c,c1,e2*.85);c=mix(c,c3,e3*.80);
 vec2 gq=vec2(dFdx(q),dFdy(q));float g=length(gq)+1e-5;float ln=smoothstep(1.5,.5,abs(q-.30)/g)*step(.0004,g)+smoothstep(1.2,.4,abs(q-.58)/g)*.45*step(.0004,g)*smoothstep(.4,.6,vn3(vec3(az*50.,el*50.,2.)));c=mix(c,INK,clamp(ln,0.,1.)*.55*ink);
 float hh=pen((el*.9+az*.35)/.0062+vn3(vec3(az*40.,el*40.,9.))*1.2,smoothstep(.72,1.,q)*.42,smoothstep(.35,.55,vn3(vec3(az*70.,el*110.,4.))));c=mix(c,INK,hh*.35*ink);return c;}
vec4 mir(vec2 u){return texture(uRef,vec2(1.-u.x,u.y));}
float ground(vec2 p){vec2 u=(p-uGb.xy)/(uGb.zw-uGb.xy);if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))return -3.;return texture(uGr,u).r;}
float swash(vec2 p,float g){float s=max(0.,-g)/.075;return .012*sin(uTime*1.05+s*1.7+vn3(vec3(p*.7,uTime*.12))*4.)*exp(-s*.12);}
void main(){vec4 a=texture(uA,vUv);float z=texture(uDepth,vUv).r;vec3 P=posAt(vUv,min(z,.9999999)),v=P-uCam;float T=z>=1.?1e9:length(v);vec3 rd=normalize(v);float wet=0.;
 float ao=texture(uAo,vUv).r;vec3 col=z>=1.?sky(rd,1.):mix(a.rgb,a.rgb*vec3(.42,.52,.58),(1.-smoothstep(.45,.75,ao))*.75);
 float t=1e9;if(rd.y<-1e-5)t=-uCam.y/rd.y;float gr=-3.,lev=0.;vec3 p;if(t<1e8)for(int i=0;i<4;i++){p=uCam+rd*t;gr=t<40.?ground(p.xz):-3.;lev=t<40.?swash(p.xz,gr):0.;t=(lev-uCam.y)/rd.y;}
 if(t<T&&t<60000.){wet=1.;p=uCam+rd*t;float ft=t*uPix/sqrt(max(-rd.y,.004)),L0=log2(max(1.,ft*256./23.)),L1=log2(max(1.,ft*256./3.1)),L2=log2(max(1.,ft*256./170.));const mat2 R1=mat2(.82,.57,-.57,.82),R2=mat2(.96,-.28,.28,.96);
  vec4 w0=textureLod(uWa,p.xz/23.,L0),w1=textureLod(uWb,R1*p.xz/3.1,L1),w2=textureLod(uWa,R2*p.xz/170.,L2);vec2 s=w0.xy+transpose(R1)*w1.xy*.7+transpose(R2)*w2.xy*.9;
  float am=sqrt(max(1e-6,w0.z+w1.z*.5+w2.z*.8)),q=s.y/am;
  float fr=pow(1.-clamp(-rd.y,0.,1.),4.);vec3 R=normalize(vec3(rd.x+s.x*.5,abs(rd.y)+.02+s.y*.35,rd.z));
  vec3 deep=mix(vec3(.045,.225,.275),vec3(.13,.40,.43),smoothstep(-.25,.0,gr));vec3 rs=sky(normalize(vec3(R.x,max(R.y,.01),R.z)),0.);vec4 rf=mir(vUv+vec2(s.x*.10,s.y*.22)/(1.+t*.002));rs=mix(rs,rf.rgb/max(rf.a,.01),clamp(rf.a,0.,1.));col=mix(deep,rs*vec3(.86,.95,.97),.30+.55*fr);
  float sm=smoothstep(3000.,300.,t);
  // the waves, drawn: a dark stroke under each crest and a pale one along it
  float dk=smoothstep(.95,1.10,q)*smoothstep(.30,.5,vn3(vec3(p.x*.9,p.z*.5,uTime*.2))+.1),lt=smoothstep(-1.10,-1.25,q)*smoothstep(.35,.55,vn3(vec3(p.x*.7+9.,p.z*.6,uTime*.2)));col=mix(col,INK,dk*.42*sm);col=mix(col,vec3(.70,.86,.82),lt*.50*sm);
  // the moon's road, cut out of cream paper
  float maz=atan(uMoonDir.x,-uMoonDir.z),daz=atan(rd.x,-rd.z)-maz;float road=exp(-pow(daz/(.050+.10*smoothstep(0.,.4,-rd.y)),2.));col=mix(col,vec3(.97,.94,.77),smoothstep(.05,.12,road-.62-q*.42)*.88);
  vec3 dl=uLampPos-p;float l=length(dl.xz);col=mix(col,vec3(1.,.78,.40),uLamp*smoothstep(.10,.2,exp(-l*l*1.6)*.9-q*.16-.25)*.7);
  float th=min(T-t,60.);float pl=z>=1.?60.:th;vec3 bot=a.rgb;col=mix(bot*vec3(.62,.86,.88),col,z>=1.?1.:smoothstep(.0,.42,pl*1.0));
  // the lapping edge: one line at the shore and a second one following it out
  float dp=lev-gr,n=vn3(vec3(p.xz*9.,uTime*.3))*.012;float af=fwidth(dp)*1.2+.0006;float e=smoothstep(.0055+af,.0055-af*.3,abs(dp-.006+n*.35))+smoothstep(.0028+af,.0028-af*.3,abs(dp-.034-n))*.7*smoothstep(.35,.5,vn3(vec3(p.xz*5.,uTime*.2)));if(t<14.)col=mix(col,vec3(.86,.93,.85),clamp(e,0.,1.)*.85);
  col=mix(col,MISTC*1.06,(1.-exp(-t/2600.))*.55);}
 // mist in flat sheets
 vec4 f=texture(uFogT,vUv);float m=1.-f.a;float bn=(vn3(vec3(vUv*vec2(9.,22.),uTime*.05))-.5)*.05;float ms=smoothstep(.10,.125,m+bn)*.20+smoothstep(.24,.27,m+bn)*.22+smoothstep(.42,.45,m+bn)*.22;col=mix(col,mix(MISTC,vec3(.62,.77,.74),.45),ms*(wet>.5||z<1.?1.:.7));
 vec4 gls=texture(uG,vUv);col=col*(1.-gls.a)+gls.rgb;
 // light round the flame, laid in rings
 vec4 lp=uVP*vec4(uLampPos,1.);vec2 lq=(vUv-(lp.xy/lp.w*.5+.5))*vec2(uAsp2,1.)*lp.w;float r=length(lq)+(fb3(vec3(atan(lq.y,lq.x)*1.5,uTime*.25,2.),3)-.5)*.05;float o1=uLamp*uOn;col=mix(col,vec3(1.,.83,.50),(smoothstep(.62,.59,r)*.09+smoothstep(.40,.375,r)*.11+smoothstep(.22,.20,r)*.13)*o1);
 o=vec4(col,z>=1.||wet>.5?0.:1.);}`
// pen outlines, paper, and the page itself
export const OUT = NOISE + /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB,uN,uBl,uB1;uniform float uTime,uAsp,uD,uInk,uReach,uDim,uEmber,uOn,uClose;uniform vec2 uLq;uniform vec2 uTx;
float edge(vec2 u,float w){vec2 e=uTx*w;vec4 c=texture(uN,u),a=texture(uN,u+vec2(e.x,0)),b=texture(uN,u-vec2(e.x,0)),d=texture(uN,u+vec2(0,e.y)),f=texture(uN,u-vec2(0,e.y));float z=min(c.w,min(min(a.w,b.w),min(d.w,f.w)));if(z>8e3)return 0.;
 float dz=max(abs(a.w+b.w-2.*c.w),abs(d.w+f.w-2.*c.w))/z;float dn=max(length(a.xyz-b.xyz),length(d.xyz-f.xyz));float far=smoothstep(60.,900.,z);float k=max(smoothstep(.018,.05,dz*mix(1.,.5,far)),smoothstep(mix(.55,.75,far),mix(.95,1.15,far),dn)*mix(.85,.5,far));return k*mix(1.,.42,far);}
void main(){vec2 px=vUv/uTx/uD;float bo=floor(uTime*5.);vec2 wb=(vec2(vn3(vec3(px*.035,bo)),vn3(vec3(px*.035+40.,bo)))-.5)*1.6*uD*uTx;vec2 u=vUv+wb;
 vec3 c=texture(uB,vUv+wb*1.5).rgb;vec3 bl=texture(uB1,vUv).rgb;float dl=dot(bl-c,vec3(.33));c*=1.-clamp(dl,0.,.2)*.75; // colour gathers at the edge of a wash
 float gn=fb3(vec3(px*.012,1.),4)-.5;c*=1.+gn*.16;
 c+=max(texture(uBl,vUv).rgb-.62,0.)*.16;
 float w=(.95+.75*vn3(vec3(px*.018,3.)))*uD;float ln=max(edge(u,w),edge(u+uTx*uD*.5,w*.7));ln*=.72+.28*smoothstep(.25,.5,vn3(vec3(px*.05,8.)));vec3 ink=vec3(.030,.055,.070);c=mix(c,ink,ln*.92*uInk);
 // paper: fibre, tooth and age
 float tooth=vn3(vec3(px*.75,1.))*.5+vn3(vec3(px*vec2(.16,1.1),4.))*.3+vn3(vec3(px*vec2(1.2,.2),6.))*.2-.5;float fib=smoothstep(.04,.0,abs(fb3(vec3(px*vec2(.035,.12),12.),3)-.5))*.03;vec3 pap=vec3(.905,.835,.665)*(1.+tooth*.085-fib+ (fb3(vec3(px*.006,20.),4)-.5)*.20);
 vec2 e=min(vUv,1.-vUv)/uTx/uD;float ed=min(e.x,e.y);
 c*=1.+tooth*mix(.13,.05,dot(c,vec3(.33)));c=mix(c,c*vec3(1.05,1.,.90)+vec3(.018,.012,.0),.8);
 {float m=min(uAsp,1.)*30.+16.;float n=(fb3(vec3(px*.012,30.),5)-.5)*60.+(vn3(vec3(px*.12,31.))-.5)*7.;float k=ed-m+n;
  // how far the light has painted
  vec2 q=(vUv-uLq)*vec2(uAsp,1.);float R=length(q),an=atan(q.y,q.x);float rk=(uReach-R)/uTx.y/uD+(fb3(vec3(px*.010,50.),5)-.5)*190.+(fb3(vec3(cos(an)*3.,sin(an)*3.,uReach*2.),3)-.5)*120.;
  float kk=min(k,rk);float in_=smoothstep(-1.5,1.5,kk);float rim=smoothstep(10.,0.,abs(kk-3.));vec3 pp=pap/vec3(.905,.835,.665);
  vec3 wash=(1.-(1.-c)*.95)*mix(vec3(1.),pp*vec3(1.02,1.,.95),.8)*(1.-rim*.20);
  // outside it: the bare drawing
  float gl=exp(-R*R/max(.02,uReach*uReach*1.6+.05));vec3 pc=pap*mix(vec3(1.),mix(vec3(.56,.60,.58),vec3(.95,.90,.80),gl*.85),uDim);float lum=dot(c,vec3(.3,.5,.2));float pg=smoothstep(-22.,6.,k);
  vec3 bare=pc*(1.-.12*smoothstep(26.,0.,ed));bare*=1.-pg*(.34*smoothstep(.42,.12,lum)+.10*smoothstep(.60,.40,lum));bare=mix(bare,ink,ln*.88*uInk*pg);
  vec2 eq=q+vec2(0.,.030);float er=length(eq);float em=uEmber*(1.-uOn);bare=mix(bare,vec3(1.,.80,.46),(smoothstep(.060,.054,er)*.22+smoothstep(.036,.032,er)*.35)*em*pg);bare=mix(bare,vec3(.96,.52,.18),smoothstep(.0125,.0105,er)*em);bare=mix(bare,vec3(1.,.93,.70),smoothstep(.0065,.005,er)*em);
  c=mix(bare,wash,in_);
  // the night closes in on the flame
  if(uClose>0.){float s=mix(2.1,.02,uClose),h=length((vUv-uLq)*vec2(uAsp,1.));c*=smoothstep(s,s*.35-.05,h+(fb3(vec3(px*.010,70.),4)-.5)*.16);}}
 o=vec4(c,1.);}`
