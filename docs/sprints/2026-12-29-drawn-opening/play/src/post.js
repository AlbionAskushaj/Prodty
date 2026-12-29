import { NOISE, SKYMAP, LIGHTS } from './common.js'
const POS = /* glsl */`uniform sampler2D uDepth;uniform mat4 uIVP;vec3 posAt(vec2 uv,float z){vec4 p=uIVP*vec4(vec3(uv,z)*2.-1.,1.);return p.xyz/p.w;}`
export const AO = NOISE + POS + /* glsl */`in vec2 vUv;out vec4 o;uniform vec3 uCam;uniform vec2 uPx;uniform float uProj;
void main(){float z=texture(uDepth,vUv).r;if(z>=1.){o=vec4(1);return;}vec3 P=posAt(vUv,z);float d=length(P-uCam);if(d>30.){o=vec4(1);return;}
 vec3 dx=dFdx(P),dy=dFdy(P),N=normalize(cross(dx,dy));if(dot(N,uCam-P)<0.)N=-N;float R=.05+d*.035,rp=R*uProj/d,a0=h12(gl_FragCoord.xy)*6.283,s=0.;
 for(int i=0;i<14;i++){float a=a0+float(i)*2.4,k=(float(i)+.5)/14.;vec2 u=vUv+vec2(cos(a)*uPx.x/uPx.y,sin(a))*k*rp;vec3 q=posAt(u,texture(uDepth,u).r)-P;float l=length(q);s+=max(0.,dot(N,q)/max(l,1e-4)-.12)*smoothstep(R*2.2,R*.4,l);}
 o=vec4(clamp(1.-s/14.*2.1,0.,1.));}`
export const FOG = NOISE + SKYMAP + LIGHTS + POS + /* glsl */`in vec2 vUv;out vec4 o;uniform float uTime,uBreath,uMist;uniform sampler2D uSky;
float hg(float c,float g){return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*c,1.5));}
float den(vec3 p){float y=max(p.y,0.);float n=fb3(vec3(p.x*.011+uTime*.012,p.y*.05,p.z*.011+uTime*.02),4);float n2=fb3(vec3(p.x*.0022-uTime*.002,1.,p.z*.0022),3);
 float bank=smoothstep(.40,.68,n*.55+n2*.5);float low=exp(-y/(5.+14.*n2))*bank*smoothstep(8.,90.,length(p.xz-uCam.xz));
 float wisp=exp(-y/.35)*smoothstep(.50,.78,fb3(vec3(p.x*.55+uTime*.05,p.y*2.,p.z*.55+uTime*.08),3))*smoothstep(1.2,-3.,p.z)*smoothstep(60.,6.,length(p.xz-uCam.xz));
 return low*uMist+wisp*.030;}
void main(){float z=texture(uDepth,vUv).r;vec3 P=posAt(vUv,min(z,.9999999));vec3 rd=P-uCam;float T=z>=1.?9000.:length(rd);rd=normalize(rd);if(rd.y<-1e-4)T=min(T,uCam.y/-rd.y);float top=90.;if(rd.y>1e-4)T=min(T,(top-uCam.y)/rd.y);T=min(T,1700.);
 float c=dot(rd,uMoonDir);vec3 am=textureLod(uEnv,skyUv(normalize(vec3(rd.x,.15,rd.z))),6.).rgb;vec3 S=uMoonCol*(hg(c,.72)*.8+.03)+am*.9;
 const int N=22;float j=ign(gl_FragCoord.xy),t0=.4,tr=1.;vec3 L=vec3(0);float pr=t0;for(int i=0;i<N;i++){float t=t0*pow(T/t0,(float(i)+j)/float(N));if(T<t0)break;float s=t0*pow(T/t0,(float(i)+1.)/float(N))-t0*pow(T/t0,float(i)/float(N));float n=den(uCam+rd*t);float a=exp(-n*s);
  vec3 q=uCam+rd*t-uLampPos;vec3 Q=S+uLampCol*uLamp*.05/(dot(q,q)+.02);L+=tr*(1.-a)*Q;tr*=a;}
 // the lamp in damp air: worked out exactly, so it has no grain
 vec3 q=uCam-uLampPos;float b=dot(rd,q),h=sqrt(max(dot(q,q)-b*b,1e-5));float li=(atan((T+b)/h)-atan(b/h))/h;L+=uLampCol*uLamp*li*(.0034+.010*uBreath)*(.7+.6*hg(-.2,.3)*4.);
 o=vec4(L,tr);}`
export const COMP = NOISE + SKYMAP + LIGHTS + POS + /* glsl */`
in vec2 vUv;out vec4 o;uniform sampler2D uA,uRef,uSky,uC0,uC1,uWa,uWb,uGr,uAo,uFogT;uniform float uCm,uTime,uPix,uStars;uniform vec2 uGk,uRp;uniform mat4 uVP;uniform vec4 uGb;
vec3 moon(vec3 d,vec3 T){float c=dot(d,uMoonDir);if(c<.9990)return vec3(0);vec3 t=normalize(cross(vec3(0,1,0),uMoonDir)),b=cross(uMoonDir,t);vec2 p=vec2(dot(d,t),dot(d,b))/.0125;float r=length(p);if(r>1.06)return vec3(0);float z=sqrt(max(0.,1.-r*r));vec3 q=vec3(p,z);
 float m=fb3(q*2.1+4.,5),cr=fb3(q*7.+1.,4);float a=mix(.36,1.,smoothstep(.40,.60,m))*(.78+.4*cr);return T*a*smoothstep(1.03,.97,r)*(.55+.45*z)*vec3(1.,.97,.90)*17.;}
vec3 stars(vec3 d){vec3 c=vec3(0);for(int k=0;k<2;k++){float f=k==0?150.:330.;vec3 q=d*f,i=floor(q);float h=h13(i+float(k)*71.);if(h>(k==0?.996:.9955)){vec3 s=i+.5+(h33(i)-.5)*.6;float r=length(q-s)/f;float px=uPix*.85;float b=pow(h12(i.xy+i.z),6.)*3.+.12;b*=.75+.25*sin(uTime*(2.+3.*h12(i.yz))+h*900.);vec3 tint=mix(vec3(1.,.82,.62),vec3(.68,.82,1.),h12(i.xz+3.));c+=tint*b*exp(-r*r/(px*px));}}return c;}
vec4 cloud(vec3 d){vec2 u=cloudUv(d);return mix(texture(uC0,u),texture(uC1,u),uCm);}
vec3 sky(vec3 d){vec3 s=texture(uSky,skyUv(d)).rgb;vec4 c=cloud(d);float up=smoothstep(.01,.25,d.y);vec3 b=s+stars(d)*uStars*up+moon(d,vec3(1));return b*c.a+c.rgb;}
float gust(vec2 p){float a=vn3(vec3(p*.013+uTime*.03,uTime*.05)),b=vn3(vec3(p*.06-uTime*.05,2.));return mix(.45,1.25,smoothstep(.3,.75,a*.65+b*.35));}
vec4 mir(vec2 u){return texture(uRef,vec2(1.-u.x,u.y));}
float ground(vec2 p){vec2 u=(p-uGb.xy)/(uGb.zw-uGb.xy);if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))return -3.;return texture(uGr,u).r;}
float swash(vec2 p,float g){float s=max(0.,-g)/.075;return .013*sin(uTime*1.05+s*1.7+vn3(vec3(p*.7,uTime*.12))*4.)*exp(-s*.12)+.006*sin(uTime*1.9+s*3.1+p.x*1.7)*exp(-s*.2);}
void main(){vec4 a=texture(uA,vUv);float z=texture(uDepth,vUv).r;vec3 P=posAt(vUv,min(z,.9999999)),v=P-uCam;float T=z>=1.?1e9:length(v);vec3 rd=normalize(v);
 float ao=mix(1.,texture(uAo,vUv).r,.9);vec3 col=z>=1.?sky(rd)+a.rgb:a.rgb*ao;
 float t=1e9;if(rd.y<-1e-5){t=-uCam.y/rd.y;}
 float gr=-3.,lev=0.;vec3 p;
 if(t<1e8){for(int i=0;i<4;i++){p=uCam+rd*t;gr=t<40.?ground(p.xz):-3.;lev=t<40.?swash(p.xz,gr)+texture(uWa,p.xz/23.).w*.5*smoothstep(0.,.25,-gr):0.;t=(lev-uCam.y)/rd.y;}}
 if(t<T&&t<60000.){p=uCam+rd*t;float ft=t*uPix/sqrt(max(-rd.y,.004)),L0=log2(max(1.,ft*256./23.)),L1=log2(max(1.,ft*256./3.1)),L2=log2(max(1.,ft*256./170.));
  const mat2 R1=mat2(.82,.57,-.57,.82),R2=mat2(.96,-.28,.28,.96);
  vec4 w0=textureLod(uWa,p.xz/23.,L0),w1=textureLod(uWb,R1*p.xz/3.1,L1),w2=textureLod(uWa,R2*p.xz/170.,L2);float gu=gust(p.xz),sh=smoothstep(.0,.12,lev-gr)*.8+.2;
  vec2 s=(w0.xy+transpose(R1)*w1.xy*.85+transpose(R2)*w2.xy*.45)*gu*sh;float var=(max(0.,w0.z-dot(w0.xy,w0.xy))+max(0.,w1.z-dot(w1.xy,w1.xy))*.72+max(0.,w2.z-dot(w2.xy,w2.xy))*.2)*gu*gu*sh*sh;
  // the slope of the lap itself
  if(t<40.){vec2 e=vec2(.03,0);float l0=swash(p.xz,gr);s+=vec2(swash(p.xz+e,ground(p.xz+e))-l0,swash(p.xz+e.yx,ground(p.xz+e.yx))-l0)/.03*.8;}
  vec3 N=normalize(vec3(-s.x,1.,-s.y)),V=-rd;float nv=dot(N,V);if(nv<.02){N=normalize(N+V*(.03-nv));nv=max(dot(N,V),.01);}
  float al=clamp(sqrt(var*2.+.00022),.012,.6);
  float F=.02+.98*pow(1.-nv,5.)*mix(1.,.62,smoothstep(.02,.3,al));vec3 R=reflect(rd,N);R.y=abs(R.y);R.y+=al*.12;R=normalize(R);
  float lod=log2(1.+al*70.);vec3 rs=envAt(R,lod);
  vec2 off=vec2(N.x,-(N.z))*vec2(.30,.42)*(1./(1.+t*.004));off.y+=al*.05;vec4 rf=mir(vUv+off*.35);if(t>6.){for(int i=1;i<5;i++){rf+=mir(vUv+off*.35+vec2(0.,al*.05*float(i)));}rf/=5.;}
  rs=rs*(1.-clamp(rf.a,0.,1.))+rf.rgb;
  vec3 ref=rs*F;vec3 hv=normalize(V+uMoonDir);float ml=max(uMoonDir.y,.02);vec4 cm=cloud(uMoonDir);
  ref+=uMoonCol*F_(vec3(.02),max(dot(V,hv),0.))*D_(max(dot(N,hv),0.),al*1.0)*V_(max(nv,.02),max(dot(N,uMoonDir),.02),al)*ml*moonShadow(p,vec3(0,1,0))*.9;
  vec3 d=uLampPos-p;float d2=dot(d,d);vec3 l=d*inversesqrt(d2),hl=normalize(V+l);float la=max(al,.03);float sl=lampShadow(p,vec3(0,1,0));
  ref+=uLampCol*uLamp/(d2+.002)*F_(vec3(.02),max(dot(V,hl),0.))*D_(max(dot(N,hl),0.),la)*V_(max(nv,.02),max(dot(N,l),.02),la)*max(dot(N,l),0.)*sl;
  // down through it
  float th=min(T-t,60.);vec2 ru=vUv+vec2(s.x,s.y)*-.12*clamp(th*1.5,0.,1.)/(1.+t*.25);float rz=texture(uDepth,ru).r;vec3 rp=posAt(ru,min(rz,.9999999));if(rp.y>lev+.002){ru=vUv;rp=P;}
  float pl=rz>=1.?60.:length(rp-p);vec3 ab=exp(-vec3(1.9,.62,.52)*pl*1.15);vec3 bot=texture(uA,ru).rgb*(z>=1.?0.:1.);
  vec3 sc=vec3(.004,.020,.024)*(envAt(vec3(0,1,0),7.)*3.+uMoonCol*.35)+vec3(.05,.09,.06)*uLampCol*uLamp*.02/(d2+.05);
  vec3 body=bot*ab*(1.-F)+sc*(1.-exp(-pl*.9))*(1.-F);
  col=body+ref;
  // a thread of foam where it meets the stones
  float dp=lev-gr;if(t<14.){float bub=vn3(vec3(p.xz*120.,uTime*.6))*.55+vn3(vec3(p.xz*46.,uTime*.4))*.45;float e=th*max(-rd.y,.12);float ln=smoothstep(.016,.0,e)*smoothstep(.40,.66,bub)+smoothstep(.055,.02,abs(dp-.03))*smoothstep(.62,.80,bub)*.35;
   vec3 fc=vec3(.55)*(envAt(vec3(0,1,0),7.)+uMoonCol*.25*moonShadow(p,vec3(0,1,0))+uLampCol*uLamp/(d2+.03)*.22*sl);col=mix(col,fc,clamp(ln,0.,1.)*.6);}
  // far water goes into the haze
  vec3 hz=textureLod(uSky,skyUv(normalize(vec3(rd.x,.03,rd.z))),0.).rgb;col=mix(hz,col,exp(-t/16000.));
 }
 vec4 f=texture(uFogT,vUv);col=col*f.a+f.rgb;
 o=vec4(max(col,0.),1.);}`
export const BLUR = NOISE + POS + /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB;uniform mat4 uPrev;uniform float uShut;
void main(){float z=texture(uDepth,vUv).r;vec3 P=posAt(vUv,min(z,.99999));vec4 q=uPrev*vec4(P,1.);vec2 v=(vUv-(q.xy/q.w*.5+.5))*uShut;float l=length(v);if(l>.045)v*=.045/l;if(l<.0004){o=texture(uB,vUv);return;}
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 c=vec3(0);for(int i=0;i<12;i++)c+=min(texture(uB,vUv+v*((float(i)+j)/12.-.5)).rgb,vec3(40.));o=vec4(c/12.,1.);}`
export const DOWN = /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB;uniform vec2 uTx;uniform float uFirst;
vec3 s(vec2 d){vec3 c=min(texture(uB,vUv+d*uTx).rgb,vec3(60.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.12):c;}
void main(){vec3 c=s(vec2(0))*.125;c+=(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125;c+=(s(vec2(0,-2))+s(vec2(0,2))+s(vec2(-2,0))+s(vec2(2,0)))*.0625;c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;o=vec4(c,1);}`
export const UP = /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB,uD;uniform vec2 uTx;uniform float uK;void main(){vec3 c=vec3(0);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uB,vUv+vec2(x,y)*uTx).rgb*float((2-abs(x))*(2-abs(y)))/16.;o=vec4(mix(texture(uD,vUv).rgb,c,uK),1);}`
export const OUT = NOISE + /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB,uBl;uniform float uExp,uTime,uFade,uBloom,uAsp;uniform vec2 uTx;
vec3 agx(vec3 v){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=m*max(v,1e-10);v=clamp(log2(v),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
 float l=dot(v,vec3(.2126,.7152,.0722));v=pow(v,vec3(1.18));v=l+1.22*(v-l);const mat3 i=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);v=i*v;return clamp(v,0.,1.);}
void main(){vec3 c=texture(uB,vUv).rgb;vec3 n=texture(uB,vUv+vec2(uTx.x,0)).rgb+texture(uB,vUv-vec2(uTx.x,0)).rgb+texture(uB,vUv+vec2(0,uTx.y)).rgb+texture(uB,vUv-vec2(0,uTx.y)).rgb;
 vec3 k=c+(c-n*.25)*.22;c=clamp(k,min(c,n*.25)*.8,max(c,n*.25)*1.25);
 c=mix(c,texture(uBl,vUv).rgb,uBloom);vec2 q=(vUv-.5)*vec2(min(uAsp,1.3),1.);c*=1.-.55*smoothstep(.25,.95,length(q));c=agx(c*uExp*uFade);
 float g=h12(gl_FragCoord.xy+fract(uTime*7.)*311.)+h12(gl_FragCoord.xy*1.3+fract(uTime*5.)*173.)-1.;c+=g*(.010+.010*(1.-c))*smoothstep(0.,.05,uFade);o=vec4(c+(h12(gl_FragCoord.yx+9.)-.5)/255.,1.);}`
