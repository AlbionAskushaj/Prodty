/** What happens to the picture afterwards: shade in the corners, mist, motion blur and glow. */
import { NOISE } from './common'
const POS = /* glsl */`uniform sampler2D uDepth;uniform mat4 uIVP;vec3 posAt(vec2 uv,float z){vec4 p=uIVP*vec4(vec3(uv,z)*2.-1.,1.);return p.xyz/p.w;}`
export const AO = NOISE + POS + /* glsl */`in vec2 vUv;out vec4 o;uniform vec3 uCam;uniform vec2 uPx;uniform float uProj;
void main(){float z=texture(uDepth,vUv).r;if(z>=1.){o=vec4(1);return;}vec3 P=posAt(vUv,z);float d=length(P-uCam);if(d>30.){o=vec4(1);return;}
 vec3 dx=dFdx(P),dy=dFdy(P),N=normalize(cross(dx,dy));if(dot(N,uCam-P)<0.)N=-N;float R=.05+d*.035,rp=R*uProj/d,a0=h12(gl_FragCoord.xy)*6.283,s=0.;
 for(int i=0;i<14;i++){float a=a0+float(i)*2.4,k=(float(i)+.5)/14.;vec2 u=vUv+vec2(cos(a)*uPx.x/uPx.y,sin(a))*k*rp;vec3 q=posAt(u,texture(uDepth,u).r)-P;float l=length(q);s+=max(0.,dot(N,q)/max(l,1e-4)-.12)*smoothstep(R*2.2,R*.4,l);}
 o=vec4(clamp(1.-s/14.*2.1,0.,1.));}`
export const FOG = NOISE + POS + /* glsl */`in vec2 vUv;out vec4 o;uniform float uTime,uMist;uniform vec3 uCam;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float den(vec3 p){float y=max(p.y,0.);float n=fb3(vec3(p.x*.011+uTime*.012,p.y*.05,p.z*.011+uTime*.02),4);float n2=fb3(vec3(p.x*.0022-uTime*.002,1.,p.z*.0022),3);
 float bank=smoothstep(.40,.68,n*.55+n2*.5);float low=exp(-y/(5.+14.*n2))*bank*smoothstep(8.,90.,length(p.xz-uCam.xz));
 float wisp=exp(-y/.35)*smoothstep(.50,.78,fb3(vec3(p.x*.55+uTime*.05,p.y*2.,p.z*.55+uTime*.08),3))*smoothstep(1.2,-3.,p.z)*smoothstep(60.,6.,length(p.xz-uCam.xz));
 return low*uMist+wisp*.030;}
void main(){float z=texture(uDepth,vUv).r;vec3 P=posAt(vUv,min(z,.9999999));vec3 rd=P-uCam;float T=z>=1.?9000.:length(rd);rd=normalize(rd);if(rd.y<-1e-4)T=min(T,uCam.y/-rd.y);float top=90.;if(rd.y>1e-4)T=min(T,(top-uCam.y)/rd.y);T=min(T,1700.);
 const int N=22;float j=ign(gl_FragCoord.xy),t0=.4,tr=1.;for(int i=0;i<N;i++){float t=t0*pow(T/t0,(float(i)+j)/float(N));if(T<t0)break;float s=t0*pow(T/t0,(float(i)+1.)/float(N))-t0*pow(T/t0,float(i)/float(N));float n=den(uCam+rd*t);tr*=exp(-n*s);}
 o=vec4(tr);}`
export const BLUR = NOISE + POS + /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB;uniform mat4 uPrev;uniform float uShut;
void main(){float z=texture(uDepth,vUv).r;vec3 P=posAt(vUv,min(z,.99999));vec4 q=uPrev*vec4(P,1.);vec2 v=(vUv-(q.xy/q.w*.5+.5))*uShut;float l=length(v);if(l>.045)v*=.045/l;if(l<.0004){o=texture(uB,vUv);return;}
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 c=vec3(0);for(int i=0;i<12;i++)c+=min(texture(uB,vUv+v*((float(i)+j)/12.-.5)).rgb,vec3(40.));o=vec4(c/12.,1.);}`
export const DOWN = /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB;uniform vec2 uTx;uniform float uFirst;
vec3 s(vec2 d){vec3 c=min(texture(uB,vUv+d*uTx).rgb,vec3(60.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.12):c;}
void main(){vec3 c=s(vec2(0))*.125;c+=(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125;c+=(s(vec2(0,-2))+s(vec2(0,2))+s(vec2(-2,0))+s(vec2(2,0)))*.0625;c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;o=vec4(c,1);}`
export const UP = /* glsl */`in vec2 vUv;out vec4 o;uniform sampler2D uB,uD;uniform vec2 uTx;uniform float uK;void main(){vec3 c=vec3(0);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uB,vUv+vec2(x,y)*uTx).rgb*float((2-abs(x))*(2-abs(y)))/16.;o=vec4(mix(texture(uD,vUv).rgb,c,uK),1);}`
