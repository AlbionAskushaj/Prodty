import { NOISE, SKYMAP } from './common.js'
// The mountains: broad noise, then "erosion noise": gullies that run down whatever slope is already there, octave on octave.
export const HEIGHT = NOISE + /* glsl */`
in vec2 vUv;out vec4 o;uniform vec4 uBox;uniform float uTall;
vec3 gully(vec2 p,vec2 dir){vec2 ip=floor(p),fp=fract(p);vec3 v=vec3(0);float wt=0.;
 for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){vec2 c=vec2(i,j),q=fp+c-h22(ip-c)*.5;float w=exp(-dot(q,q)*2.);wt+=w;float m=dot(q,dir)*6.2831853;v+=vec3(cos(m),-sin(m)*dir)*w;}return v/wt;}
vec3 broad(vec2 p){float a=.5;vec3 s=vec3(0);float f=1.;mat2 m=mat2(1,0,0,1);const mat2 R=mat2(.8,-.6,.6,.8);
 for(int i=0;i<4;i++){vec3 n=vnd(m*p*f);n.x=n.x*2.-1.;n.yz*=2.;float r=1.-abs(n.x);vec2 d=-sign(n.x)*n.yz*f;d=d*m;s+=a*vec3(r*r,2.*r*d);a*=.42;f*=2.02;m=R*m;}return s;}
float peak(vec2 p,vec2 c,float r){float d=length((p-c)*vec2(1.,.8))/r;return exp(-d*d*1.1)*.55+.75*max(0.,1.-d);}
float height(vec2 w){
 vec2 warp=vec2(vnd(w/900.+3.).x,vnd(w/900.+9.).x)-.5;vec2 p=(w+warp*420.)/2300.;
 vec3 b=broad(p+vec2(3.1,7.7));
 float pk=peak(w,vec2(-900.,-4300.),1900.)*1.55+peak(w,vec2(1900.,-5200.),1700.)*.95+peak(w,vec2(-3300.,-3300.),1800.)*1.0+peak(w,vec2(3500.,-2900.),1700.)*.85;
 vec2 e=vec2(40.,0.);float pkx=(peak(w+e,vec2(-900.,-4300.),1900.)*1.55-peak(w-e,vec2(-900.,-4300.),1900.)*1.55)/80.*2300.,pkz=(peak(w+e.yx,vec2(-900.,-4300.),1900.)*1.55-peak(w-e.yx,vec2(-900.,-4300.),1900.)*1.55)/80.*2300.;
 vec2 sl=b.yz*.55+vec2(pkx,pkz)*.9;
 float amp=smoothstep(.05,.75,b.x*.5+pk*.6);
 vec3 h=vec3(0);float a=.5,f=1.;vec2 q=w/520.;
 for(int i=0;i<6;i++){vec2 d=(sl*1.15+h.yz*1.1)*vec2(1,1);d=vec2(d.y,-d.x);float dl=length(d);d*=min(1.,1.35/max(dl,1e-3));vec3 g=gully(q*f,d);h+=g*a*vec3(1.,f,f)*vec3(1.,.9,.9);a*=.46;f*=1.95;}
 float m=b.x*.42+pk*.95+h.x*.17*amp;
 // the lake, and the low ground round it
 vec2 l=(w-vec2(60.,-620.))/vec2(640.,1050.);float an=atan(l.x,l.y),d=length(l)*(1.+.10*sin(an*3.+1.)+.06*sin(an*7.))-1.;
 float in_=smoothstep(.0,1.5,d);float y=-14.+smoothstep(-.12,.10,d)*(16.+22.*b.x)+in_*in_*uTall*m+smoothstep(.02,.5,d)*60.*(b.x+h.x*.25);
 // nothing stands in front of us: that shore is modelled by hand
 y=mix(y,-14.,smoothstep(-420.,-230.,w.y)*smoothstep(1150.,500.,abs(w.x)));
 return y;}
void main(){vec2 w=mix(uBox.xy,uBox.zw,vUv);o=vec4(height(w),0,0,1);}`
export const RELIEF = NOISE + /* glsl */`
in vec2 vUv;out vec4 o;uniform vec4 uBox;uniform sampler2D uH;uniform vec3 uMoonDir;uniform float uN;
float H(vec2 w){return textureLod(uH,(w-uBox.xy)/(uBox.zw-uBox.xy),0.).r;}
void main(){vec2 w=mix(uBox.xy,uBox.zw,vUv);float s=(uBox.z-uBox.x)/uN;float h=H(w);
 vec2 g=vec2(H(w+vec2(s,0))-H(w-vec2(s,0)),H(w+vec2(0,s))-H(w-vec2(0,s)))/(2.*s);
 float sh=1.;vec3 p=vec3(w.x,h+4.,w.y);float t=14.;for(int i=0;i<90;i++){vec3 q=p+uMoonDir*t;float d=q.y-H(q.xz);sh=min(sh,.5+.5*d/(t*.022));if(sh<=0.||q.y>2400.)break;t+=max(8.,abs(d)*.35+t*.02);}
 float ao=0.;for(int i=0;i<16;i++){float a=float(i)*2.4,r=18.*pow(1.32,float(i));vec2 k=vec2(cos(a),sin(a))*r;ao+=clamp((H(w+k)-h)/r,0.,1.);}
 o=vec4(g,clamp(sh,0.,1.),1.-ao/16.*1.5);}`
// The air itself: light from the moon, and from a sun still under the edge of the world, scattered on its way to us.
export const SKY = NOISE + SKYMAP + /* glsl */`
in vec2 vUv;out vec4 o;uniform vec3 uMoonDir,uSunDir;uniform vec2 uPow;
const float RG=6360e3,RT=6460e3;const vec3 BR=vec3(5.802,13.558,33.1)*1e-6,BO=vec3(.650,1.881,.085)*1e-6;const float BM=3.996e-6,BME=4.4e-6;
vec2 sph(vec3 p,vec3 d,float r){float b=dot(p,d),c=dot(p,p)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(vec3 p){float h=length(p)-RG;return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 d){return BR*d.x+BME*d.y+BO*d.z;}
vec3 trans(vec3 p,vec3 l){vec2 g=sph(p,l,RG);if(g.x>0.&&g.x<1e8)return vec3(0);float T=sph(p,l,RT).y,s=T/12.;vec3 od=vec3(0);for(int i=0;i<12;i++)od+=ext(dens(p+l*s*(float(i)+.5)))*s;return exp(-od);}
float hg(float c,float g){return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*c,1.5));}
void main(){vec3 d=skyDir(vUv),p=vec3(0,RG+300.,0);float T=sph(p,d,RT).y;vec3 L=vec3(0),tr=vec3(1);float t=0.;const int N=40;
 float cm=dot(d,uMoonDir),cs=dot(d,uSunDir),rm=.0596831*(1.+cm*cm),rs=.0596831*(1.+cs*cs);
 for(int i=0;i<N;i++){float a=pow((float(i)+1.)/float(N),2.)*T,s=a-t;vec3 q=p+d*(t+s*.5);t=a;vec3 de=dens(q),e=ext(de);
  vec3 m=trans(q,uMoonDir)*uPow.x*(BR*de.x*rm+BM*de.y*hg(cm,.76)),u=trans(q,uSunDir)*uPow.y*(BR*de.x*rs+BM*de.y*hg(cs,.76));
  // light that has bounced more than once, roughly
  vec3 ms=(BR*de.x+BM*de.y)*(uPow.x*.020*vec3(.7,.9,1.)+uPow.y*.0022*vec3(.55,.85,1.));
  vec3 S=m+u+ms,st=exp(-e*s);L+=tr*(S-S*st)/max(e,vec3(1e-9));tr*=st;}
 o=vec4(L,1);}`
// A block of cloud stuff: round billows at two sizes and a wisp.
export const PUFF = NOISE + /* glsl */`
in vec2 vUv;out vec4 o;uniform float uZ;
float wor(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);float d=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+h33(mod(i+g,n)+3.)-f;d=min(d,dot(r,r));}return 1.-sqrt(d);}
float per(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
#define H(a) h13(mod(i+a,n)+11.)
 return mix(mix(mix(H(vec3(0)),H(vec3(1,0,0)),f.x),mix(H(vec3(0,1,0)),H(vec3(1,1,0)),f.x),f.y),mix(mix(H(vec3(0,0,1)),H(vec3(1,0,1)),f.x),mix(H(vec3(0,1,1)),H(vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 p=vec3(vUv,uZ);float w1=wor(p,4.),w2=wor(p,8.),w3=wor(p,16.),w4=wor(p,28.);
 float pe=per(p,4.)*.5+per(p,8.)*.27+per(p,16.)*.15+per(p,32.)*.08;float wf=w1*.625+w2*.25+w3*.125;
 float pw=clamp((pe-(1.-wf))/(wf+1e-3)*.5+.5,0.,1.);
 o=vec4(pw,wf,w2*.625+w3*.25+w4*.125,pe);}`
export const CLOUD = NOISE + SKYMAP + /* glsl */`
precision highp sampler3D;
in vec2 vUv;out vec4 o;uniform sampler3D uPuff;uniform sampler2D uSky;uniform vec3 uMoonDir,uMoonCol,uSunGlow;uniform float uTime;
const float RG=6360e3,LO=1150.,HI=3300.;
float sh(vec3 p,vec3 d,float r){float b=dot(p,d),c=dot(p,p)-r*r;return -b+sqrt(max(b*b-c,0.));}
float rm(float v,float a,float b,float c,float d){return c+(v-a)/(b-a)*(d-c);}
float den(vec3 p,bool fine){float h=(length(p)-RG-LO)/(HI-LO);if(h<0.||h>1.)return 0.;vec3 w=vec3(p.x,p.y-RG,p.z)+vec3(uTime*9.,0,uTime*4.);
 float we=textureLod(uPuff,vec3(w.xz/21000.,.31),0.).a*.6+textureLod(uPuff,vec3(w.xz/9000.,.72),0.).b*.4;
 float ty=textureLod(uPuff,vec3(w.xz/16000.+.4,.55),0.).a;
 float cov=smoothstep(.40,.66,we);if(cov<=0.)return 0.;
 float top=mix(.35,1.,smoothstep(.35,.65,ty)),g=smoothstep(0.,.09,h)*smoothstep(top,top*.45,h);
 vec4 n=textureLod(uPuff,w/3900.,0.);float b=clamp(rm(n.r*.75+n.g*.35,1.-cov*g*.92,1.,0.,1.),0.,1.)*cov;if(b<=0.)return 0.;
 if(fine){float e=textureLod(uPuff,w/820.+vec3(0,uTime*.004,0),0.).b;e=mix(1.-e,e,clamp(h*6.,0.,1.));b=clamp(rm(b,e*.38*(1.-b*.6),1.,0.,1.),0.,1.);}
 return b;}
float hg(float c,float g){return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*c,1.5));}
void main(){vec3 d=cloudDir(vUv),p=vec3(0,RG+3.,0);float a=sh(p,d,RG+LO),b=min(sh(p,d,RG+HI),a+16000.);
 const int N=72;float s=(b-a)/float(N),t=a+s*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),T=1.,far=0.,fw=0.;vec3 L=vec3(0);float c=dot(d,uMoonDir);
 vec3 up=textureLod(uSky,skyUv(vec3(0,1,0)),0.).rgb,hz=textureLod(uSky,skyUv(normalize(vec3(d.x,.12,d.z))),0.).rgb;
 for(int i=0;i<N;i++){if(T<.01)break;vec3 q=p+d*t;float n=den(q,true);if(n>.001){
   float od=0.,ls=60.;vec3 r=q;for(int j=0;j<6;j++){r+=uMoonDir*ls;od+=den(r,j<3)*ls;ls*=1.65;}
   float h=(length(q)-RG-LO)/(HI-LO);const float K=.030;vec3 S=vec3(0);float am=1.,ab=1.,ag=1.;
   for(int m=0;m<3;m++){float ph=mix(hg(c,.82*ag),hg(c,-.18*ag),.38);S+=uMoonCol*am*ph*exp(-od*K*ab);am*=.52;ab*=.36;ag*=.55;}
   S*=1.-.55*exp(-n*14.);
   S+=mix(hz,up,.4)*(.30+.45*h)*.9+uSunGlow*(1.-h)*max(0.,.35+.65*dot(normalize(d.xz),vec2(0,-1)));
   float e=n*K,tr=exp(-e*s);L+=T*S*(1.-tr);far+=T*(1.-tr)*t;fw+=T*(1.-tr);T*=tr;}
  t+=s;}
 if(fw>0.){float f=1.-exp(-far/fw/15000.);vec3 sk=textureLod(uSky,skyUv(d),0.).rgb;L=mix(L,sk*(1.-T),f);}
 o=vec4(L,T);}`
export const ENV = NOISE + SKYMAP + /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uSky,uCloud;void main(){vec3 d=skyDir(vUv);vec3 c=texture(uSky,vUv).rgb;vec2 u=cloudUv(d);float in_=smoothstep(0.,.06,u.x)*smoothstep(1.,.94,u.x);vec4 k=mix(vec4(0,0,0,1),texture(uCloud,u),in_);o=vec4(c*k.a+k.rgb,1);}`
// One square of lake: forty-eight real waves, each at the speed its length gives it, that fits edge to edge.
export const WAVES = NOISE + /* glsl */`
in vec2 vUv;out vec4 o;uniform float uTime,uL;uniform vec2 uK;uniform float uAmp,uSeed;
void main(){vec2 g=vec2(0);float h=0.;for(int i=0;i<48;i++){float f=float(i)+uSeed;float u=(float(i)+h11(f*1.7))/48.,m=uK.x*pow(uK.y/uK.x,u);
  float a=1.15+(h11(f*3.1)-.5)*mix(1.5,3.6,u);vec2 k=floor(vec2(cos(a),sin(a))*m+.5);float n=length(k);if(n<.5)continue;
  float kk=6.2831853*n/uL,w=sqrt(9.81*kk+7.3e-5*kk*kk*kk),A=uAmp*pow(n/uK.x,-1.25)/uK.x*uL*.16;float ph=6.2831853*dot(k,vUv)-w*uTime+h11(f*7.7)*6.283;
  h+=A*cos(ph);g-=A*sin(ph)*6.2831853*k/uL;}
 o=vec4(g,dot(g,g),h);}`
