import { NOISE, SKYMAP, LIGHTS } from './common.js'
const INST = /* glsl */`
#ifdef USE_INSTANCING
#define WM (modelMatrix*instanceMatrix)
#else
#define WM modelMatrix
#endif
`
const BUMP = /* glsl */`
vec3 bend(vec3 N,vec3 g){return normalize(N-(g-N*dot(g,N)));}
`
export const AERIAL = /* glsl */`
uniform sampler2D uSky;uniform float uHaze;
vec3 aerial(vec3 c,vec3 P){vec3 v=P-uCam;float d=length(v);v/=d;float hy=exp(-max(0.,P.y)/900.);vec3 b=(vec3(5.8,13.5,33.1)*1.05+5.)*1e-6*uHaze*(.45+.9*hy);vec3 t=exp(-b*d);
 vec3 s=textureLod(uSky,skyUv(normalize(vec3(v.x,max(.02,v.y*.6+.03),v.z))),0.).rgb;return c*t+s*(1.-t);}
`
// ---- things near enough to touch ----
export const nearVS = INST + /* glsl */`
in float aEdge;out vec3 vP,vN,vO;out float vSeed,vEdge,vSize;
void main(){mat4 m=WM;mat3 r=mat3(m);vec4 w=m*vec4(position,1.);vP=w.xyz;vN=normalize(inverse(transpose(r))*normal);vec3 s=vec3(length(r[0]),length(r[1]),length(r[2]));vO=position*s;vSize=max(s.x,s.z);vSeed=fract(sin(dot(m[3].xz,vec2(12.98,78.23)))*43758.5);vEdge=aEdge;gl_Position=projectionMatrix*viewMatrix*w;}`
const nearHead = NOISE + SKYMAP + LIGHTS + BUMP + /* glsl */`in vec3 vP,vN,vO;in float vSeed,vEdge,vSize;out vec4 o;uniform float uTime,uClip;`
export const stoneFS = nearHead + /* glsl */`
float grain(vec3 p){return fb3(p*26.,3)*.6+vn3(p*150.)*.25+vn3(p*420.)*.15;}
float chip(vec3 p){vec3 q=p*vec3(9.,15.,9.);float a=fb3(q,4);return abs(a*2.-1.);}
void main(){if(vP.y<uClip)discard;vec3 V=normalize(uCam-vP),N=normalize(vN),q=vO+vSeed*37.;float big=smoothstep(.10,.32,vSize);
 float dist=length(uCam-vP);float e=.0016+dist*.0007;float k=mix(.0036,.012,big)/(1.+dist*.12);
 float f0=grain(q)+chip(q)*big;vec3 g=vec3(grain(q+vec3(e,0,0))+chip(q+vec3(e,0,0))*big,grain(q+vec3(0,e,0))+chip(q+vec3(0,e,0))*big,grain(q+vec3(0,0,e))+chip(q+vec3(0,0,e))*big)-f0;
 float wet=smoothstep(.085,.012,vP.y+(vn3(vP*9.)-.5)*.03);
 N=bend(N,g/e*k*mix(1.,.45,wet*(1.-big)));
 float r1=h11(vSeed*91.),r2=h11(vSeed*17.3);
 vec3 alb=mix(vec3(.075,.085,.095),vec3(.21,.215,.205),r1*r1);alb=mix(alb,vec3(.17,.13,.095),step(.80,r2)*.7);alb=mix(alb,vec3(.085,.125,.105),step(r2,.18)*.8);
 float sp=vn3(q*330.);alb*=.72+.55*fb3(q*22.,3);alb=mix(alb,alb*1.9+.03,smoothstep(.70,.86,sp)*step(.45,r1));alb*=1.-.5*smoothstep(.72,.9,vn3(q*210.+4.));
 float vein=smoothstep(.035,.0,abs(fb3(q*vec3(7.,16.,7.)+5.,3)-.5))*step(.62,r2);alb=mix(alb,vec3(.42,.42,.39),vein*.75);
 float lich=smoothstep(.60,.72,fb3(q*11.+9.,4))*big*(1.-wet);alb=mix(alb,vec3(.23,.27,.21),lich*.7);
 float rough=mix(.62+.2*f0,.20+.10*f0,wet);
 float moss=big*smoothstep(.45,.9,N.y+(fb3(q*8.,4)-.5)*1.3)*smoothstep(.05,.16,vP.y);
 if(moss>0.){float m=vn3(q*260.)*.6+vn3(q*600.)*.4;alb=mix(alb,vec3(.035,.07,.022)*(.5+1.3*m),moss);rough=mix(rough,.95,moss);N=normalize(N+(vec3(vn3(q*300.),vn3(q*300.+9.),vn3(q*300.+19.))-.5)*moss*1.1);}
 alb*=mix(1.,.50,wet);
 // stones lie among stones
 float ao=mix(.35,1.,smoothstep(-.75,.7,normalize(vN).y))*mix(.75,1.,big);
 vec3 c=shade(vP,N,V,alb,0.,rough,ao);
 float fuzz=moss*pow(1.-max(dot(normalize(vN),V),0.),3.);c+=fuzz*vec3(.10,.16,.07)*envAt(N,6.)*2.;
 o=vec4(c,1.);}`
export const groundFS = nearHead + /* glsl */`
vec2 cel(vec2 p){vec2 i=floor(p),f=fract(p);float d=9.,id=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 g=vec2(x,y),r=g+h22(i+g)*.8+.1-f;float l=dot(r,r);if(l<d){d=l;id=h12(i+g+5.);}}return vec2(sqrt(d),id);}
float hgt(vec2 p){vec2 a=cel(p*17.),b=cel(p*43.+3.),c=cel(p*110.+8.);return sqrt(max(0.,1.-a.x*a.x*2.))*.030*step(.35,a.y)+sqrt(max(0.,1.-b.x*b.x*2.2))*.012+sqrt(max(0.,1.-c.x*c.x*2.2))*.004;}
void main(){if(vP.y<uClip)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);float d=length(uCam-vP);vec2 p=vP.xz;float e=.0014+d*.0009;float h=hgt(p);
 vec2 g=vec2(hgt(p+vec2(e,0))-h,hgt(p+vec2(0,e))-h)/e;N=normalize(N+vec3(-g.x,0,-g.y)*.85/(1.+d*.05));
 vec2 a=cel(p*17.),b=cel(p*43.+3.);float id=a.y>.35&&a.x<.6?a.y:b.y;vec3 alb=mix(vec3(.05,.055,.06),vec3(.17,.17,.155),id*id)*(.65+.6*vn3(vP*160.));
 float wet=smoothstep(.085,.012,vP.y+(vn3(vP*9.)-.5)*.03);float land=smoothstep(.55,1.3,vP.y+(fb3(vP*1.3,3)-.5)*.9);
 float m=vn3(vP*90.)*.5+vn3(vP*260.)*.5;alb=mix(alb,vec3(.03,.055,.022)*(.4+1.5*m),land);alb*=mix(1.,.5,wet);
 float rough=mix(mix(.68,.22,wet),.95,land);float ao=mix(clamp(h*26.+.18,0.,1.),1.,land*.7);
 o=vec4(shade(vP,N,V,alb,0.,rough,ao),1.);}`
export const metalFS = nearHead + /* glsl */`
uniform mat4 uInv;uniform float uHot;
float pit(vec3 p){return fb3(p*70.,4)*.7+vn3(p*420.)*.3;}
float drops(vec3 p,out vec3 g){float s=0.;g=vec3(0);for(int k=0;k<2;k++){float f=k==0?95.:190.;vec3 q=p*f,i=floor(q);for(int x=0;x<=1;x++)for(int y=0;y<=1;y++)for(int z=0;z<=1;z++){vec3 c=floor(q-.5)+vec3(x,y,z),h=h33(c);if(h.x+h.y*.3>.42)continue;vec3 r=q-(c+.5+(h-.5)*.5);float R=.20+.22*h.z,d=length(r);if(d<R){s=1.;g+=r/R;}}}return s;}
void main(){if(vP.y<uClip)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 q=vO;float d=length(uCam-vP),e=.0009+d*.0005;
 float h=pit(q);vec3 g=(vec3(pit(q+vec3(e,0,0)),pit(q+vec3(0,e,0)),pit(q+vec3(0,0,e)))-h)/e;
 vec3 Nm=bend(N,g*.0021/(1.+d*.25));
 float big=fb3(q*17.,4),run=fb3(vec3(atan(q.x,q.z)*9.,q.y*5.,1.),4);
 float wear=clamp(vEdge*1.25*smoothstep(.28,.62,big+h*.25),0.,1.);
 float rust=smoothstep(.46,.68,run*.6+big*.55)*(1.-wear);float verd=smoothstep(.55,.72,fb3(q*31.+7.,4))*(1.-wear)*.6;
 vec3 alb=mix(vec3(.13,.115,.10),vec3(.055,.05,.047),smoothstep(.35,.65,big));float metal=.92,rough=.44+.28*h;
 alb=mix(alb,vec3(.16,.082,.045),rust);metal=mix(metal,.12,rust);rough=mix(rough,.86,rust);
 alb=mix(alb,vec3(.075,.17,.145),verd);metal=mix(metal,.05,verd);rough=mix(rough,.9,verd);
 alb=mix(alb,vec3(.62,.50,.33),wear);metal=mix(metal,1.,wear);rough=mix(rough,.27,wear);
 float ao=mix(.55,1.,smoothstep(.0,.05,vP.y))*mix(.7,1.,smoothstep(.3,.6,h));
 vec3 dg;float dr=drops(q,dg)*smoothstep(-.15,.35,N.y+.25)*step(d,2.6);
 if(dr>0.){Nm=normalize(N+dg*.75);rough=.06;alb*=.7;metal*=.4;}
 vec3 c=shade(vP,Nm,V,alb,metal,rough,ao);
 if(dr>0.){vec3 T=refract(-V,Nm,.75);c+=envAt(-T*vec3(1,-1,1),4.)*.10;}
 o=vec4(c,1.);}`
export const glassFS = nearHead + /* glsl */`
uniform float uFog,uEmber;uniform vec3 uWick;
float beads(vec2 p,float f,float th,out vec2 g){vec2 q=p*f,c=floor(q);vec2 h=h22(c+f);g=vec2(0);if(h.x>th)return 0.;vec2 r=q-c-.5-(h-.5)*.45;r.y*=.8;float R=.16+.24*h22(c+3.).y,d=length(r);if(d>R)return 0.;g=r/R;return 1.;}
float runs(vec2 p,out vec2 g){float c=floor(p.x*46.),h=h11(c+3.);g=vec2(0);if(h>.34)return 0.;float x=(fract(p.x*46.)-.5-(vn3(vec3(p.y*26.,c,0.))-.5)*.5);float top=h11(c+9.)*.16+.05;float w=.13*smoothstep(top+.02,top-.10,p.y);if(abs(x)>w||p.y>top+.02)return 0.;g=vec2(x/w,0);return 1.;}
void main(){if(vP.y<uClip)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);float back=gl_FrontFacing?0.:1.;if(back>.5)N=-N;vec2 p=vec2(atan(vO.x,vO.z)*.09,vO.y);
 vec2 g1,g2,g3,g4;float b1=beads(p,150.,.35,g1),b2=beads(p+.31,330.,.5,g2),b3=beads(p+.7,72.,.10,g4),rn=runs(p,g3);
 vec2 g=b3>0.?g4:rn>0.?g3:b1>0.?g1:b2>0.?g2:vec2(0);float dr=max(max(b1,b2),max(rn,b3));
 vec3 T=normalize(cross(vec3(0,1,0),N)),B=cross(N,T);vec3 Nn=dr>0.?normalize(N+(T*g.x+B*g.y)*.85):normalize(N+(vec3(vn3(vO*60.),vn3(vO*60.+7.),vn3(vO*60.+17.))-.5)*.05);
 float grime=smoothstep(.36,.75,fb3(vO*26.,4))*.35+.5*smoothstep(.05,.0,vO.y-.05)+.45*smoothstep(.19,.235,vO.y);
 float mist=clamp(uFog*(.55+.75*fb3(vO*19.+3.,3))*smoothstep(.0,.03,vO.y-.045),0.,1.)*(1.-dr)*(1.-back);
 float nv=max(dot(Nn,V),1e-3),F=.04+.96*pow(1.-nv,5.);vec3 R=reflect(-V,Nn);
 vec3 c=envAt(R,1.)*F;vec3 H=normalize(V+uMoonDir);c+=uMoonCol*D_(max(dot(Nn,H),0.),.02)*F*.12*max(dot(Nn,uMoonDir),0.);
 // what clouds the glass is lit from inside
 vec3 w=uWick-vP;float w2=dot(w,w);float cl=grime*.55+mist*.85+dr*.05;vec3 inside=uLampCol*uLamp*.016/(w2+.0035);
 c+=cl*(inside+envAt(N,7.)*.20);if(dr>0.)c+=inside*.65*pow(max(dot(refract(-V,Nn,.75),normalize(w)),0.),6.)+envAt(refract(-V,Nn,.75)*vec3(1,-1,1),3.)*.12;
 float a=clamp(cl*.75+F+dr*.10,0.,1.);o=vec4(c,a);}`
export const barkFS = nearHead + /* glsl */`
in vec2 vTube;
float bk(vec2 t){float s=fb3(vec3(t.x*5.,t.y*16.,2.),4);float f=abs(vn3(vec3(t.x*15.+s*3.,t.y*7.,4.))*2.-1.);return s*.6+f*.4;}
void main(){if(vP.y<uClip)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);float e=.01;vec2 t=vec2(cos(vTube.x*6.2832)*1.2+sin(vTube.x*6.2832)*1.9,vTube.y*9.);float h=bk(t);
 vec3 q=vP;float k=.0035,ee=.0015;vec3 g=vec3(fb3((q+vec3(ee,0,0))*60.,3),fb3((q+vec3(0,ee,0))*60.,3),fb3((q+vec3(0,0,ee))*60.,3))-fb3(q*60.,3);N=bend(N,g/ee*k);
 float wet=smoothstep(.085,.012,vP.y);vec3 alb=mix(vec3(.045,.032,.022),vec3(.20,.15,.10),h*h*1.6);alb*=mix(1.,.45,wet);
 o=vec4(shade(vP,N,V,alb,0.,mix(.72,.28,wet),mix(.4,1.,smoothstep(.2,.6,h))),1.);}`
export const barkVS = INST + /* glsl */`in float aEdge;out vec3 vP,vN,vO;out float vSeed,vEdge,vSize;out vec2 vTube;void main(){vec4 w=WM*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(WM)*normal);vO=position;vSeed=.3;vEdge=0.;vSize=1.;vTube=uv;gl_Position=projectionMatrix*viewMatrix*w;}`
export const reedVS = INST + /* glsl */`
in float aEdge;uniform float uTime;out vec3 vP,vN,vO;out float vSeed,vEdge,vSize;
void main(){mat4 m=WM;float s=fract(sin(dot(m[3].xz,vec2(12.98,78.23)))*43758.5);float y=uv.y;vec3 p=position;vec4 w=m*vec4(p,1.);float g=sin(uTime*1.1+w.x*.9+w.z*.7)*.5+sin(uTime*2.3+s*20.)*.22+.35;w.xyz+=vec3(.12,-.02,.05)*g*y*y*length(m[1].xyz);
 vP=w.xyz;vN=normalize(mat3(m)*normal);vO=vec3(uv,s);vSeed=s;vEdge=y;vSize=1.;gl_Position=projectionMatrix*viewMatrix*w;}`
export const reedFS = nearHead + /* glsl */`
void main(){if(vP.y<uClip)discard;vec3 V=normalize(uCam-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 alb=mix(vec3(.028,.052,.022),vec3(.13,.125,.06),vSeed*vSeed*.8+vEdge*.25)*(.8+.4*vn3(vec3(vO.x*30.,vO.y*3.,vSeed*9.)));
 vec3 c=shade(vP,N,V,alb,0.,.5,mix(.25,1.,vEdge));
 // light comes through a blade
 vec3 d=uLampPos-vP;float d2=dot(d,d);c+=alb*vec3(1.1,1.2,.5)*(uMoonCol*max(0.,dot(-N,uMoonDir))*.22+uLampCol*uLamp/(d2+.01)*max(0.,dot(-N,normalize(d)))*.25);o=vec4(c,1.);}`
// ---- the far land ----
export const farVS = /* glsl */`uniform sampler2D uH;uniform vec4 uBox;out vec3 vP;out vec2 vU;void main(){vec3 p=position;vU=(p.xz-uBox.xy)/(uBox.zw-uBox.xy);p.y=textureLod(uH,vU,0.).r;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
export const farFS = NOISE + SKYMAP + LIGHTS + AERIAL + /* glsl */`
in vec3 vP;in vec2 vU;out vec4 o;uniform sampler2D uR;uniform float uClip;
void main(){if(vP.y<uClip)discard;vec4 r=texture(uR,vU);float d=length(uCam-vP);
 // rock detail below what the map holds
 vec3 q=vP/34.;float dt=1./(1.+d*.00012);float a=fb3(q*vec3(1.,1.7,1.),5),b=fb3((q+vec3(.06,0,0))*vec3(1.,1.7,1.),5),c=fb3((q+vec3(0,0,.06))*vec3(1.,1.7,1.),5);
 float st=length(r.xy);vec2 g=r.xy+vec2(b-a,c-a)/.06*.34*dt*smoothstep(.2,.9,st);vec3 N=normalize(vec3(-g.x,1.,-g.y));
 float flat_=N.y;float str=vn3(vec3(vP.x*.004,vP.y*.075+a*3.,vP.z*.004));
 vec3 rock=mix(vec3(.055,.06,.068),vec3(.15,.15,.15),str*.6+a*.4);
 float snow=smoothstep(.56,.76,flat_+(a-.5)*.45+clamp((vP.y-900.)/2600.,-.3,.22))*smoothstep(260.,620.,vP.y+(a-.5)*420.);
 float veg=smoothstep(.60,.78,flat_+(a-.5)*.3)*smoothstep(520.,260.,vP.y+(a-.5)*200.);
 vec3 alb=mix(rock,vec3(.024,.036,.026)*(.5+a),veg);alb=mix(alb,vec3(.62,.68,.74),snow);
 float ml=max(dot(N,uMoonDir),0.),ao=clamp(r.w,.12,1.)*mix(.6,1.,smoothstep(.25,.6,a));
 vec3 L=uMoonCol*ml*r.z;vec3 col=alb/PI*L+alb*envAt(N,7.)*ao;
 col+=snow*uMoonCol*r.z*.05*pow(max(dot(N,normalize(uMoonDir+normalize(uCam-vP))),0.),18.);
 o=vec4(aerial(col,vP),1.);}`
export const treeVS = INST + /* glsl */`uniform float uTime;out vec3 vP,vN;out vec2 vU;out float vS;void main(){mat4 m=WM;vec4 w=m*vec4(position,1.);vS=fract(sin(dot(m[3].xz,vec2(12.98,78.23)))*43758.5);w.x+=sin(uTime*.6+vS*20.)*.012*position.y*position.y*length(m[1].xyz);vP=w.xyz;vN=normalize(mat3(m)*normal);vU=uv;gl_Position=projectionMatrix*viewMatrix*w;}`
export const treeFS = NOISE + SKYMAP + LIGHTS + AERIAL + /* glsl */`
in vec3 vP,vN;in vec2 vU;in float vS;out vec4 o;uniform float uClip;
void main(){if(vP.y<uClip)discard;
 // needles: each bough is cut to fingers
 if(vU.x>=0.){float x=abs(vU.x-.5)*2.,y=vU.y;float w=(1.-y)*.95+.05;float f=abs(fract(y*11.-x*2.2)*2.-1.);if(x>w*(.35+.65*f))discard;}
 vec3 V=normalize(uCam-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 alb=vU.x<0.?vec3(.03,.024,.02):mix(vec3(.014,.028,.020),vec3(.030,.050,.030),vS)*(.7+.6*vU.y);
 vec3 c=alb/PI*uMoonCol*(max(dot(N,uMoonDir),0.)+.35*max(dot(-N,uMoonDir),0.))+alb*envAt(N,7.)*.8;
 float rim=pow(1.-max(dot(N,V),0.),4.);c+=rim*.02*uMoonCol*max(0.,dot(-V,uMoonDir));
 o=vec4(aerial(c,vP),1.);}`
export const flameVS = /* glsl */`uniform vec3 uAt;uniform float uH;out vec2 vUv;void main(){vUv=uv;vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));vec3 p=uAt+r*(uv.x-.5)*uH*.9+vec3(0,1,0)*(uv.y-.14)*uH*1.25;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
export const flameFS = NOISE + /* glsl */`in vec2 vUv;out vec4 o;uniform float uTime,uOn,uEmber;
void main(){vec2 p=vec2((vUv.x-.5)*.9,vUv.y*1.25-.14*1.25);float y=p.y;
 float wob=(vn3(vec3(0.,y*3.-uTime*2.6,uTime*.7))-.5)*.20*smoothstep(.1,1.,y);p.x+=wob;float w=.155*pow(clamp(y/.22+.25,0.,1.),.5)*pow(clamp(1.-y/.98,0.,1.),.85);
 float d=abs(p.x)/max(w,1e-3);float body=smoothstep(1.,.35,d)*step(0.,1.-y)*smoothstep(-.03,.05,y);
 float core=smoothstep(.75,.1,d)*smoothstep(.02,.2,y)*smoothstep(.85,.35,y);vec3 c=mix(vec3(1.,.52,.16),vec3(1.,.86,.56),core)*body*(5.+22.*core);
 c+=vec3(.10,.22,.9)*smoothstep(1.,.5,d)*smoothstep(.16,.0,y)*smoothstep(-.03,.02,y)*.9;c*=uOn;
 // the ember on the wick
 float r=length(vec2((vUv.x-.5)*.9,(vUv.y-.14)*1.25)/vec2(1.,1.15));float em=uEmber*(.75+.25*vn3(vec3(vUv*40.,uTime*1.5)));c+=vec3(1.,.42,.12)*(smoothstep(.045,.02,r)*24.+exp(-r*26.)*1.4)*em*(1.-uOn*.7);
 o=vec4(c,0.);}`
export const wickFS = nearHead + /* glsl */`uniform float uEmber;void main(){if(vP.y<uClip)discard;float t=vEdge;vec3 c=vec3(.01)+vec3(1.,.36,.09)*smoothstep(.62,1.,t+vn3(vO*900.)*.2)*uEmber*26.;o=vec4(c,1.);}`
export const distFS = /* glsl */`in vec3 vP;uniform vec3 uFrom;out vec4 o;void main(){o=vec4(length(vP-uFrom),0,0,1);}`
export const zFS = /* glsl */`out vec4 o;void main(){o=vec4(gl_FragCoord.z,0,0,1);}`
