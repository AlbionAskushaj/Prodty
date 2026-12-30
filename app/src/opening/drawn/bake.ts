/** Pictures the graphics card works out once: the worn mountains, their slopes, cloud stuff, the clouds; and the waves, every frame. */
import { NOISE, SKYMAP } from './common'
// The mountains: broad noise, then "erosion noise": gullies that run down whatever slope is already there, octave on octave.
export const HEIGHT = NOISE + /* glsl */`
in vec2 vUv;out vec4 o;uniform vec4 uBox;const float uTall=560.;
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
/** Slope in xy, and in w how open to the sky it is. */
export const RELIEF = NOISE + /* glsl */`
in vec2 vUv;out vec4 o;uniform vec4 uBox;uniform sampler2D uH;uniform float uN;
float H(vec2 w){return textureLod(uH,(w-uBox.xy)/(uBox.zw-uBox.xy),0.).r;}
void main(){vec2 w=mix(uBox.xy,uBox.zw,vUv);float s=(uBox.z-uBox.x)/uN;float h=H(w);
 vec2 g=vec2(H(w+vec2(s,0))-H(w-vec2(s,0)),H(w+vec2(0,s))-H(w-vec2(0,s)))/(2.*s);
 float ao=0.;for(int i=0;i<16;i++){float a=float(i)*2.4,r=18.*pow(1.32,float(i));vec2 k=vec2(cos(a),sin(a))*r;ao+=clamp((H(w+k)-h)/r,0.,1.);}
 o=vec4(g,1.,1.-ao/16.*1.5);}`
/** A block of cloud stuff: round billows at two sizes and a wisp. */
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
/** How much of the sky shows through the clouds, in every direction. */
export const CLOUD = NOISE + SKYMAP + /* glsl */`
precision highp sampler3D;
in vec2 vUv;out vec4 o;uniform sampler3D uPuff;uniform float uTime;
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
void main(){vec3 d=cloudDir(vUv),p=vec3(0,RG+3.,0);float a=sh(p,d,RG+LO),b=min(sh(p,d,RG+HI),a+16000.);
 const int N=72;float s=(b-a)/float(N),t=a+s*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),T=1.;
 for(int i=0;i<N;i++){if(T<.01)break;T*=exp(-den(p+d*t,true)*.030*s);t+=s;}
 o=vec4(T);}`
/** One square of lake: forty-eight real waves, each at the speed its length gives it, that fits edge to edge. */
export const WAVES = NOISE + /* glsl */`
in vec2 vUv;out vec4 o;uniform float uTime,uL;uniform vec2 uK;uniform float uAmp,uSeed;
void main(){vec2 g=vec2(0);float h=0.;for(int i=0;i<48;i++){float f=float(i)+uSeed;float u=(float(i)+h11(f*1.7))/48.,m=uK.x*pow(uK.y/uK.x,u);
  float a=1.15+(h11(f*3.1)-.5)*mix(1.5,3.6,u);vec2 k=floor(vec2(cos(a),sin(a))*m+.5);float n=length(k);if(n<.5)continue;
  float kk=6.2831853*n/uL,w=sqrt(9.81*kk+7.3e-5*kk*kk*kk),A=uAmp*pow(n/uK.x,-1.25)/uK.x*uL*.16;float ph=6.2831853*dot(k,vUv)-w*uTime+h11(f*7.7)*6.283;
  h+=A*cos(ph);g-=A*sin(ph)*6.2831853*k/uL;}
 o=vec4(g,dot(g,g),h);}`
