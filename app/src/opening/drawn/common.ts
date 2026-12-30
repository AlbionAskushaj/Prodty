/** Noise, and where a direction lies in the map of the clouds. Shared by every shader here.
    Units are metres, y is up, the lake lies at y = 0 and we look towards -z. */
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
export const SKYMAP = /* glsl */`
const float CAZ=1.75,CEL=1.35;
vec2 cloudUv(vec3 d){float el=asin(clamp(d.y,-1.,1.));return vec2(atan(d.x,-d.z)/(2.*CAZ)+.5,pow(clamp(el/CEL,0.,1.),.6));}
vec3 cloudDir(vec2 uv){float az=(uv.x-.5)*2.*CAZ,el=pow(uv.y,1./.6)*CEL;return vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));}
`
