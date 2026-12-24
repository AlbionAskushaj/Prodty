const NOISE=`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
`;
const CAM=`
uniform vec3 uC;uniform vec2 uF,uS;uniform float uRoll,uPiv;
vec4 cam(vec3 P){vec3 p=P-uC;float w=p.z;vec2 q=p.xy+uC.xy*uPiv*w-uF*w;float c=cos(uRoll),s=sin(uRoll);q=mat2(c,s,-s,c)*q;
return vec4(q*uS,(w*8.06-.96)/7.94,w);}
`;
const SH={
// the painting, pushed out into real depth, with a light standing in it
sceneV:`#version 300 es
precision highp float;precision highp sampler2D;
in vec2 a;uniform sampler2D uD;uniform float uBack,uA,uT,uSway;uniform vec4 uNod;uniform float uNodA;uniform vec2 uNodP;
out vec2 vU;out vec3 vP;${CAM}
void main(){vU=a;vec3 k=texture(uD,a).rgb;float d=uBack>.5?k.b:k.r;
vec2 x=vec2((a.x-.5)*uA,.5-a.y);
float m=smoothstep(1.,.45,length((x-uNod.xy)/uNod.zw))*smoothstep(.2,.34,d);
vec2 r=x-uNodP;float c=cos(uNodA),s=sin(uNodA);x=mix(x,mat2(c,s,-s,c)*r+uNodP,m);
float w=smoothstep(.6,1.,d)+.6*smoothstep(.12,.3,d)*smoothstep(.1,.45,x.y)*(1.-m);
x+=vec2(sin(uT*.63+x.x*4.+x.y*6.),.6*sin(uT*.81+x.x*7.))*.0032*uSway*w;
float z=1./(.1667+.8333*d);vP=vec3(x*z,z);gl_Position=cam(vP);}`,
sceneF:`#version 300 es
precision highp float;precision highp sampler2D;
in vec2 vU;in vec3 vP;out vec4 o;
uniform sampler2D uI,uD;uniform float uBack,uA,uT,uAmb,uE,uFall,uR,uFog,uMix,uMixR,uGlass,uBr,uClear,uGold,uExp,uCz,uRim,uDof;
uniform vec3 uL;uniform vec2 uRes,uMixC;uniform vec4 uFl[2];uniform vec4 uTr[6];uniform vec2 uQ[8];uniform vec3 uFogC;
${NOISE}
float side(vec2 p,vec2 a,vec2 b){vec2 e=b-a;return (e.x*(p.y-a.y)-e.y*(p.x-a.x))/length(e);}
float quad(vec2 p,vec2 a,vec2 b,vec2 c,vec2 d){return smoothstep(-.002,.022,min(min(side(p,a,b),side(p,b,c)),min(side(p,c,d),side(p,d,a))));}
void main(){
 vec2 u=vU;vec2 aq=vec2((vU.x-.5)*uA,.5-vU.y);
 // flame: the painted fire licks upward
 float fire=0.;
 for(int i=0;i<2;i++){vec4 f=uFl[i];if(f.z>0.){vec2 q=(vU-f.xy)/f.zw;float m=exp(-dot(q,q)*1.6);fire+=m;
  float up=smoothstep(.6,-1.,q.y);
  u+=m*up*f.zw*vec2(vn(vec2(q.x*1.7,q.y*2.2+uT*2.6))-.5,(vn(vec2(q.x*2.+7.,q.y*1.8+uT*2.1))-.5)*.8)*.42;}}
 vec4 dd=texture(uD,vU);float d=uBack>.5?dd.b:dd.r;
 vec4 dd0=texture(uD,vU);float vz=vP.z-uCz,nr=uDof*(1.-smoothstep(.45,1.35,vz));
 vec3 c=texture(uI,u,nr*4.5).rgb;c*=c;c*=1.-nr*.86;if(uDof>.5&&uBack>.5)c*=mix(vec3(1.),vec3(.20,.34,.30),smoothstep(.0,.10,dd0.r-dd0.b)*smoothstep(.40,.56,vU.y));
 float al=(uBack>.5||uDof<.5)?1.:smoothstep(.3,.75,dd.g);
 al*=smoothstep(.22,.62,vP.z-uCz);
 vec2 jx=dFdx(vU)*vec2(uA,1.),jy=dFdy(vU)*vec2(uA,1.);float ja=dot(jx,jx)+dot(jy,jy),jd=abs(jx.x*jy.y-jx.y*jy.x);
 if(uBack<.5&&uDof>.5)al*=1.-smoothstep(10.,24.,ja/max(jd,1e-12));
 if(uMix<.999){vec2 s=(gl_FragCoord.xy/uRes-uMixC)*vec2(uRes.x/uRes.y,1.);float r=length(s)+(fbm(s*5.+uT*.2)-.5)*.16;al*=1.-smoothstep(uMixR-.12,uMixR,r);}
 if(al<.004)discard;
 float lum=dot(c,vec3(.3,.55,.15));
 // what the moon alone shows
 vec3 night=mix(c,lum*vec3(.17,.74,1.28),.74)*uAmb;
 // his light, falling away through the air
 float r=length((vP-uL)*vec3(1.,1.,.8));
 float n=fbm(aq*7.+uT*.03);
 float L=uE/(1.+pow(r/uFall,2.)*3.);
 L*=.78+.44*n;
 float wave=0.,rim=0.;
 if(uR>0.){float w=length(vP.xy/vP.z-uL.xy/uL.z)+abs(vP.z-uL.z)*.07+(n-.5)*.16;wave=1.-smoothstep(uR-.32,uR,w);rim=smoothstep(uR-.30,uR-.05,w)*(1.-smoothstep(uR-.05,uR+.02,w))*smoothstep(1.7,.6,uR)*uRim;}
 float tr=0.;
 for(int i=0;i<6;i++){vec4 t=uTr[i];if(t.w>0.){float q=length((vU-t.xy)*vec2(uA,1.))/t.z+(n-.5)*.3;tr=max(tr,t.w*(1.-smoothstep(.62,1.25,q/(.35+.65*t.w))));}}
 float lit=clamp(max(max(wave,tr),0.),0.,1.);
 vec3 gold=vec3(1.45,1.02,.52);
 vec3 col=mix(night,c,lit);
 col+=c*gold*L*uGold*1.9*(1.-lit*.8);
 // dew, rims and edges take the light first
 col+=gold*pow(lum,1.35)*L*1.5*uGold*(1.-lit*.8);
 col+=(c*1.6+.03)*gold*rim*.95;
 // small painted lights keep a pulse of their own
 float warm=smoothstep(.10,.34,c.r-c.b)*smoothstep(.2,.6,c.r);
 col+=c*warm*lit*.24*sin(uT*2.3+vn(vU*30.)*20.);
 col+=c*fire*lit*.20*(vn(vec2(uT*5.,3.))-.35);
 float au=smoothstep(.03,.22,c.g-max(c.r,c.b*.92))*smoothstep(.10,.0,d)*smoothstep(.5,.2,vU.y);
 col*=1.+au*.55*sin(uT*.7+vU.x*22.+sin(uT*.3+vU.x*9.)*2.);
 // breath on the cold glass
 if(uGlass>.5&&uBack<.5){
  float g=max(quad(vU,uQ[0],uQ[1],uQ[2],uQ[3]),quad(vU,uQ[4],uQ[5],uQ[6],uQ[7]));
  if(g>.001){vec2 cn=(uQ[0]+uQ[1]+uQ[2]+uQ[3])*.25;vec2 e=(vU-cn)*vec2(uA,1.);float nn=fbm(aq*11.+2.);
   float b=smoothstep(.0,.28,uBr*.62-length(e)*1.15+(nn-.5)*.24)*(.55+.45*fbm(aq*38.));
   vec2 wk=(vU-uL.xy)*1.;float rw=length(vec2(vP.xy/vP.z-uL.xy/uL.z));
   b*=smoothstep(uClear-.06,uClear+.10,rw+(nn-.5)*.10);
   float drip=smoothstep(.62,.72,vn(vec2(aq.x*70.+aq.y*14.,aq.y*3.)));b*=1.-.4*drip;
   vec3 fc=vec3(.20,.33,.36)*(.22+uAmb*.5)+vec3(.92,.78,.46)*uE*(.50*exp(-rw*7.5));
   col=mix(col,fc,g*b*.62);
   col+=g*vec3(1.,.80,.46)*uE*uE*.32*exp(-rw*7.5)*(.8+.4*nn);
  }}
 // mist that lies far off and drifts
 float mf=uFog*smoothstep(.34,.02,d)*(.25+.95*fbm(vec2(aq.x*2.2-uT*.022,aq.y*5.+uT*.008)));
 col=mix(col,uFogC*(.25+.75*max(lit,uAmb)),clamp(mf,0.,.94)*(1.-tr*.72));
 col*=uExp;
 vec2 v=gl_FragCoord.xy/uRes-.5;col*=1.-dot(v,v)*.75;if(uDof>.5)col*=1.-.72*smoothstep(.40,.72,length(v*vec2(1.,.92)));
 col=sqrt(max(col,0.));col+=(hash(gl_FragCoord.xy+fract(uT)*61.)-.5)*.020;
 o=vec4(col*al,al);}`,
spriteV:`#version 300 es
precision highp float;in vec2 a;uniform vec3 uP;uniform vec4 uB;uniform float uRot;out vec2 vU;${CAM}
void main(){vU=vec2(uB.w<0.?1.-a.x:a.x,a.y);vec2 q=(a-vec2(.5,uB.z))*vec2(1.,-1.)*uB.xy;float c=cos(uRot),s=sin(uRot);gl_Position=cam(uP+vec3(mat2(c,s,-s,c)*q,0.));}`,
spriteF:`#version 300 es
precision highp float;in vec2 vU;out vec4 o;uniform sampler2D uI;uniform vec4 uTint;uniform float uWarm;
void main(){vec4 c=texture(uI,vU);float l=dot(c.rgb,vec3(.3,.6,.1));vec3 k=mix(c.rgb,vec3(l)*vec3(1.35,1.12,.62),uWarm)*uTint.rgb;float a=c.a*uTint.a;o=vec4(k*a,a);}`,
// loose mist between you and the picture, and the halo of the lantern
airV:`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a*2.-1.,0.,1.);}`,
airF:`#version 300 es
precision highp float;out vec4 o;uniform vec2 uRes;uniform float uT,uMist,uZoom,uAsp;uniform vec4 uHalo;uniform vec4 uHaloC;uniform vec3 uMc;uniform vec4 uCur;
${NOISE}
void main(){vec2 p=(gl_FragCoord.xy/uRes-.5)*vec2(uAsp,1.);vec2 h=(uHalo.xy)*vec2(uAsp,1.)*.5;
 float n=fbm((p-h)*2.3/uZoom+vec2(uT*.045,-uT*.02)+4.);float n2=fbm((p-h)*5./uZoom+vec2(-uT*.03,uT*.05)+n);
 float cur=smoothstep(1.-uMist*1.35,1.42-uMist*1.35,n*.62+n2*.5+.12);cur=mix(cur,1.,smoothstep(.72,1.,uMist));
 float low=smoothstep(-.18,-.62,p.y+.22*(n-.5))*.16*uCur.x*(.4+n2);
 float a=clamp(cur+low,0.,1.);
 float r=length(p-h);
 vec3 g=uHaloC.rgb*uHaloC.a*(exp(-r/uHalo.z*2.6)*.75+exp(-r*r/(uHalo.z*uHalo.z)*22.)*.5);
 vec3 m=uMc*(.55+.75*n2)+vec3(1.,.78,.42)*exp(-r*3.4)*uCur.y;
 vec2 c2=(uCur.zw)*vec2(uAsp,1.)*.5;
 o=vec4(m*a+g*(.82+.36*n),a);}`,
dotV:`#version 300 es
precision highp float;in vec4 a;in vec4 b;out vec4 vB;uniform float uH;${CAM}
void main(){vB=b;vec4 p=cam(a.xyz);gl_Position=p;gl_PointSize=clamp(a.w*uH*uS.y/max(p.w,.12),1.,220.);if(p.w<.14)gl_Position=vec4(9.,9.,9.,1.);}`,
dotF:`#version 300 es
precision highp float;in vec4 vB;out vec4 o;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;float k=vB.x,al=vB.y;vec3 c;float a;
 if(k<.5){a=smoothstep(1.,.2,r)*.5;c=vec3(.72,.86,.84);}
 else if(k<1.5){float core=smoothstep(.20,.05,r);float h=pow(1.-r,2.6);c=vec3(1.,.80,.42)*h*.75+vec3(1.,.97,.82)*core;a=0.;}
 else{float s=sin(vB.z),q=cos(vB.z);p=mat2(q,s,-s,q)*p;float an=atan(p.x,-p.y+.25);float rr=length(p-vec2(0.,.25));
  float ray=smoothstep(.55,1.,cos(an*11.))*smoothstep(1.25,.9,abs(an))*smoothstep(1.02,.85,rr)*smoothstep(.05,.2,rr);
  float tip=smoothstep(.12,.0,abs(rr-.93))*smoothstep(.2,1.,cos(an*11.))*smoothstep(1.25,.95,abs(an));
  float st=smoothstep(.045,.0,abs(p.x))*step(.2,p.y)*step(p.y,.82);float sd=smoothstep(.10,.04,length((p-vec2(0.,.82))*vec2(1.6,.7)));
  a=clamp(ray*.55+tip*.8+st*.6+sd,0.,1.)*.9;c=mix(vec3(.75,.88,.86),vec3(1.,.90,.62),vB.w);}
 o=vec4(c*((k>.5&&k<1.5)?1.:a),a)*al;}`
};
