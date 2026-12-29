// Shared shader pieces. Units are metres, y is up, the lake lies at y = 0 and we look towards -z.
export const NOISE = /* glsl */`
#define PI 3.14159265
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb3(vec3 p,int n){float a=.5,s=0.,t=0.;for(int i=0;i<n;i++){s+=a*vn3(p);t+=a;a*=.5;p=p*2.03+vec3(17.1,3.7,9.2);}return s/t;}
// value noise with its slope
vec3 vnd(vec2 x){vec2 i=floor(x),f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
 float a=h12(i),b=h12(i+vec2(1,0)),c=h12(i+vec2(0,1)),d=h12(i+vec2(1,1));
 return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*vec2(b-a+(a-b-c+d)*u.y,c-a+(a-b-c+d)*u.x));}
`
// Where things are in the maps of the sky.
export const SKYMAP = /* glsl */`
vec2 skyUv(vec3 d){float el=asin(clamp(d.y,-1.,1.));return vec2(atan(d.x,-d.z)/6.2831853+.5,sqrt(clamp(el/1.5707963,0.,1.)));}
vec3 skyDir(vec2 uv){float az=(uv.x-.5)*6.2831853,el=uv.y*uv.y*1.5707963;return vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));}
const float CAZ=1.75,CEL=1.35;
vec2 cloudUv(vec3 d){float el=asin(clamp(d.y,-1.,1.));return vec2(atan(d.x,-d.z)/(2.*CAZ)+.5,pow(clamp(el/CEL,0.,1.),.6));}
vec3 cloudDir(vec2 uv){float az=(uv.x-.5)*2.*CAZ,el=pow(uv.y,1./.6)*CEL;return vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));}
`
export const LIGHTS = /* glsl */`
uniform vec3 uMoonDir,uMoonCol,uLampPos,uLampCol;uniform float uLamp;
uniform sampler2D uEnv,uMoonSh;uniform samplerCube uLampSh;uniform mat4 uMoonM;uniform vec3 uCam;
vec3 envAt(vec3 d,float lod){float dn=smoothstep(.12,-.25,d.y);d.y=max(d.y,.004);d=normalize(d);
 vec3 c=textureLod(uEnv,skyUv(d),lod).rgb;return mix(c,vec3(.010,.022,.026),dn);}
float D_(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
float V_(float nv,float nl,float a){float a2=a*a;return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);}
vec3 F_(vec3 f0,float c){return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.);}
vec3 brdf(vec3 N,vec3 V,vec3 L,vec3 alb,vec3 f0,float r){vec3 H=normalize(V+L);float nl=max(dot(N,L),0.),nv=max(dot(N,V),1e-3),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),a=r*r;
 vec3 F=F_(f0,vh);return (alb*(1.-F)/PI+F*D_(nh,a)*V_(nv,nl,a))*nl;}
vec3 envBrdf(vec3 f0,float r,float nv){vec4 k=r*vec4(-1,-.0275,-.572,.022)+vec4(1,.0425,1.04,-.04);float a=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y;vec2 ab=vec2(-1.04,1.04)*a+k.zw;return f0*ab.x+ab.y;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float moonShadow(vec3 P,vec3 N){vec4 q=uMoonM*vec4(P+N*.006,1.);vec3 s=q.xyz/q.w*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.)return 1.;
 float r=ign(gl_FragCoord.xy)*6.283,o=0.;for(int i=0;i<9;i++){float a=r+float(i)*2.4,k=sqrt((float(i)+.5)/9.)*.0016;o+=step(s.z-.0012,texture(uMoonSh,s.xy+vec2(cos(a),sin(a))*k).r);}return o/9.;}
float lampShadow(vec3 P,vec3 N){vec3 d=P+N*.004-uLampPos;float l=length(d);vec3 n=d/l,t=normalize(cross(n,vec3(.31,.94,.12))),b=cross(n,t);
 float r=ign(gl_FragCoord.xy+7.)*6.283,o=0.,w=mix(.012,.05,smoothstep(.1,1.6,l));for(int i=0;i<10;i++){float a=r+float(i)*2.4,k=sqrt((float(i)+.5)/10.)*w;o+=step(l-.012-l*.012,texture(uLampSh,n+(t*cos(a)+b*sin(a))*k).r);}return o/10.;}
vec3 shade(vec3 P,vec3 N,vec3 V,vec3 alb,float metal,float r,float ao){
 vec3 f0=mix(vec3(.04),alb,metal),dif=alb*(1.-metal);float nv=max(dot(N,V),1e-3);
 vec3 c=dif*envAt(N,7.)*ao;vec3 R=reflect(-V,N);
 c+=envAt(R,r*7.)*envBrdf(f0,r,nv)*mix(ao,1.,.25)*smoothstep(-.5,.15,R.y+ao*.4);
 float ml=dot(N,uMoonDir);if(ml>0.)c+=brdf(N,V,uMoonDir,dif,f0,r)*uMoonCol*moonShadow(P,N);
 vec3 d=uLampPos-P;float d2=dot(d,d);if(uLamp>0.){vec3 L=d*inversesqrt(d2);
  if(dot(N,L)>0.)c+=brdf(N,V,L,dif,f0,max(r,.09))*uLampCol*uLamp/(d2+.0012)*lampShadow(P,N);
  c+=dif*uLampCol*uLamp*.035/(d2+.05)*ao;} // what the wet stones hand on to each other
 return c;}
`
