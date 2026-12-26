/* The pictures of light: ported from the approved sketch, as written there. */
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
export const SH={
// the painting, pushed out into real depth, with a light standing in it
sceneV:`#version 300 es
precision highp float;precision highp sampler2D;
in vec2 a;uniform sampler2D uD;uniform float uBack,uA,uT,uSway;uniform vec4 uNod;uniform float uNodA;uniform vec2 uNodP;uniform vec4 uBump,uCup;uniform float uBumpA;uniform vec2 uCupD;
out vec2 vU;out vec3 vP;${CAM}
void main(){vU=a;vec3 k=texture(uD,a).rgb;float d=uBack>.5?k.b:k.r;
vec2 x=vec2((a.x-.5)*uA,.5-a.y);
float m=smoothstep(1.,.45,length((x-uNod.xy)/uNod.zw))*smoothstep(.2,.34,d);
vec2 r=x-uNodP;float c=cos(uNodA),s=sin(uNodA);x=mix(x,mat2(c,s,-s,c)*r+uNodP,m);
float w=smoothstep(.6,1.,d)+.6*smoothstep(.12,.3,d)*smoothstep(.1,.45,x.y)*(1.-m);
x+=vec2(sin(uT*.63+x.x*4.+x.y*6.),.6*sin(uT*.81+x.x*7.))*.0032*uSway*w;
x.y+=uBumpA*smoothstep(1.,0.,length((x-uBump.xy)/uBump.zw));
x+=uCupD*smoothstep(1.,.5,length((x-uCup.xy)/uCup.zw));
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
// the camp: nothing is there but what the two flames reach
campF:`#version 300 es
precision highp float;in vec2 vU;in vec3 vP;out vec4 o;
uniform sampler2D uI;uniform float uA,uT,uHead,uFire,uPool,uWarmth,uReach,uNight,uVeil;uniform vec2 uW,uB,uRes;uniform vec4 uFl[2];
${NOISE}
void main(){vec2 u=vU,aq=vec2(vU.x*uA,vU.y);float own=0.,hot=0.;
 for(int i=0;i<2;i++){vec4 f=uFl[i];vec2 q=(vU-f.xy)/f.zw;float m=exp(-dot(q,q)*1.6);
  float up=smoothstep(.6,-1.,q.y);if(i==0)own=m;else{hot=m;u+=m*up*f.zw*vec2(vn(vec2(q.x*1.7,q.y*2.2+uT*2.2))-.5,(vn(vec2(q.x*2.+7.,q.y*1.8+uT*1.8))-.5)*.7)*.34;}}
 vec4 tx=texture(uI,u);if(tx.a<.004)discard;
 vec3 c=tx.rgb;c*=c;float n=fbm(aq*7.),n2=fbm(aq*2.3+vec2(uT*.05,-uT*.03)+5.);
 float a=length((vU-uW)*vec2(uA,1.))/uReach,b=length((vU-uB)*vec2(uA*.78,1.18))/uReach;
 float lum=dot(c,vec3(.3,.55,.15));
 // both lights thin out with distance, and the ground takes them unevenly: tips and leaves first, hollows last
 float take=.45+.55*smoothstep(.0,.16,lum)+.55*(n-.5);
 float la=uHead*.62/(1.+a*a*46.)*(.75+.5*n);
 float beat=1.+.045*sin(uT*2.3)*sin(uT*1.3)+.05*(vn(vec2(uT*2.6,1.))-.5);
 float R=(.10+.105*uPool)*beat*(.80+.42*n2);
 float lb=uFire*(.25+1.05*uPool)/(1.+pow(b/R,2.)*.62);lb*=mix(1.,take*1.05,smoothstep(.12,.42,b));lb*=1.-.5*smoothstep(.45,.85,b);
 float fl=.94+.07*sin(uT*6.1)*sin(uT*3.7)+.05*(vn(vec2(uT*4.,1.))-.5);
 float flame=smoothstep(.10,.30,c.r-c.b)*smoothstep(.16,.36,c.r);
 c*=1.-flame*smoothstep(.25,.6,hot)*(1.-smoothstep(.1,.8,uFire));
 float pane=smoothstep(.45,.75,own);c*=1.-pane*flame*(1.-uWarmth);
 // what the night alone shows: shapes, and a wet edge here and there
 vec3 night=mix(c,lum*vec3(.20,.78,1.12),.80)*.125+vec3(.0018,.0062,.0085);night*=.8+.5*n2;
 vec3 w=mix(c,lum*vec3(1.2,.97,.56),.22);
 vec3 col=night*uNight*(1.-.6*pane)+w*(la+lb*1.05*fl);
 col+=c*flame*pane*uWarmth*1.15+c*flame*smoothstep(.3,.7,hot)*smoothstep(.1,.8,uFire)*.75;
 // the far edge of the ground goes soft in the mist
 float al=tx.a*mix(1.,uNight,uVeil);
 vec2 v=gl_FragCoord.xy/uRes-.5;col*=1.-dot(v,v)*.55;
 col=sqrt(max(col,0.));col+=(hash(gl_FragCoord.xy+fract(uT)*61.)-.5)*.012;
 o=vec4(col*al,al);}`,
// the night he sits in: far air, a few stars, low land, and mist that takes the colour of whatever burns near it
nightV:`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a*2.-1.,0.,1.);}`,
nightF:`#version 300 es
precision highp float;out vec4 o;uniform vec2 uRes,uLp,uFp,uOff;uniform float uT,uAsp,uK,uLa,uFi,uFront,uHor,uSc;
${NOISE}
void main(){vec2 p=(gl_FragCoord.xy/uRes-.5)*vec2(uAsp,1.);vec2 l=uLp*vec2(uAsp,1.)*.5,f=uFp*vec2(uAsp,1.)*.5;
 vec2 q=(p-uOff*.4)/uSc;float y=p.y-uHor;
 float n=fbm(vec2(q.x*2.1-uT*.030,q.y*5.2+uT*.010)+3.),n2=fbm(vec2(q.x*4.3+uT*.045,q.y*9.+uT*.02)+n*1.4);
 float rl=length((p-l)/uSc),rf=length((p-f)*vec2(.85,1.)/uSc);
 vec3 gold=vec3(1.,.80,.46);
 float warm=uLa*.42*exp(-rl*5.5)+uFi*(.62*exp(-rf*5.2)+.16*exp(-rf*2.1));
 if(uFront<.5){
  vec3 c=mix(vec3(.052,.128,.158),vec3(.022,.060,.094),smoothstep(-.05,.62,y));
  float r1=uHor+.075*uSc+.050*uSc*(fbm(vec2(q.x*1.7+2.,1.))-.35)*2.,r2=uHor+.015*uSc+.060*uSc*(fbm(vec2(q.x*2.3+9.,4.))-.35)*2.;
  float fold=smoothstep(.022,-.030,p.y-r1);c=mix(c,vec3(.030,.082,.108),fold*.75);
  c=mix(c,vec3(.018,.056,.074),smoothstep(.016,-.024,p.y-r2)*.8);
  float m=smoothstep(.30,-.06,y/uSc)*smoothstep(.30,.80,n*.75+n2*.45);
  c+=vec3(.075,.150,.168)*m;c+=gold*warm*(.10+.62*m+.10*n2)*.62;
  vec2 g=(p-uOff*.15)*15./sqrt(uSc),id=floor(g);float h=hash(id+7.);vec2 e=fract(g)-.5-(vec2(hash(id+1.),hash(id+2.))-.5)*.7;
  float st=step(.875,h)*(exp(-dot(e,e)*1500.)+.20*exp(-dot(e,e)*260.))*smoothstep(.13,.30,y)*(.45+.55*hash(id+5.))*(.82+.18*sin(uT*(.5+h)+h*90.));
  c+=vec3(.66,.84,.90)*st*1.5;
  vec2 v=gl_FragCoord.xy/uRes-.5;c*=1.-dot(v,v)*.6;c+=(hash(gl_FragCoord.xy+fract(uT)*31.)-.5)*.010;
  o=vec4(c*uK,uK);
 }else{
  float band=exp(-pow((y+.015*uSc)/(.085*uSc),2.))*.60+smoothstep(-.10,-.62,y)*.30;
  float m=band*smoothstep(.36,.86,n*.70+n2*.52);
  float keep=1.-.80*exp(-rf*rf*9.)*uFi-.75*exp(-rl*rl*26.)*uLa;
  float al=min(m*1.25,.8)*clamp(keep,.0,1.)*uK;
  vec3 c=vec3(.062,.138,.160)+gold*warm*.95;
  o=vec4(c*al,al);
 }}`,
// ferns and leaves between you and him, out of focus; only an edge of them faces the light
leafV:`#version 300 es
in vec2 a;out vec2 vU;out vec2 vN;uniform vec4 uQ4;uniform float uRot,uFlip,uAsp;
void main(){vU=vec2(uFlip>0.?a.x:1.-a.x,a.y);vec2 q=(a-.5)*vec2(1.,-1.)*uQ4.zw;float c=cos(uRot),s=sin(uRot);vec2 p=uQ4.xy+mat2(c,s,-s,c)*q;vN=p;gl_Position=vec4(p/vec2(uAsp,1.)*2.,0.,1.);}`,
leafF:`#version 300 es
precision highp float;in vec2 vU,vN;out vec4 o;uniform sampler2D uI;uniform float uK,uLit,uFlip,uRot,uBlur;uniform vec2 uLf;
float al(vec2 u){return textureLod(uI,u,uBlur).a;}
void main(){vec2 d=uLf-vN;float r=length(d);d/=max(r,.001);float c=cos(-uRot),s=sin(-uRot);d=mat2(c,s,-s,c)*d;d*=vec2(uFlip,-1.);
 vec4 t=textureLod(uI,vU,uBlur);float a=t.a;float e=clamp(al(vU-d*.012)-al(vU+d*.016),0.,1.);
 vec3 k=vec3(.010,.032,.040)+t.rgb/max(t.a,.2)*vec3(.05,.07,.08);k+=vec3(1.,.80,.44)*e*uLit*.95/(1.+r*r*3.2)*(.4+1.2*dot(t.rgb,vec3(.4)));
 a=smoothstep(.12,.85,a)*uK;o=vec4(k*a,a);}`,
// the ground he crosses: there while the light is over it, and not after
passF:`#version 300 es
precision highp float;in vec2 vU,vN;out vec4 o;uniform sampler2D uI;uniform float uK,uT;uniform vec2 uLf;
${NOISE}
void main(){vec4 t=texture(uI,vU);vec3 c=t.rgb*t.rgb;float n=fbm(vN*9.);vec2 d=(vN-uLf)*vec2(1.,.62);float r=length(d);
 float L=uK*.30*(.35+1.3*n)*exp(-r*r*10.);float lum=dot(c,vec3(.3,.55,.15));
 vec3 k=mix(c,lum*vec3(1.65,1.12,.40),.52)*L*(.7+1.3*smoothstep(.0,.2,lum));
 float mist=smoothstep(.45,.9,fbm(vec2(vN.x*3.-uT*.04,vN.y*8.)+2.))*L*.10;k+=vec3(.95,.80,.48)*mist*t.a;
 // no edge to the strip: it thins into the dark upwards and at both ends
 float soft=0.;for(int i=1;i<=6;i++)soft+=textureLod(uI,vec2(vU.x,vU.y-.055*float(i)),4.).a/6.;
 L*=soft*soft*smoothstep(.0,.22,vU.x)*smoothstep(1.,.78,vU.x)*smoothstep(.0,.30,vU.y);k*=soft*soft*smoothstep(.0,.22,vU.x)*smoothstep(1.,.78,vU.x)*smoothstep(.0,.30,vU.y);
 o=vec4(sqrt(k)*t.a*smoothstep(.0,.02,L),0.);}`,
// one small flame, the only thing that crosses the dark
flameV:`#version 300 es
in vec2 a;out vec2 vQ;uniform vec2 uAt,uSz;uniform float uLean;void main(){vQ=vec2(a.x*2.-1.,a.y*1.5-.25);vec2 p=vec2(vQ.x*uSz.x,(vQ.y-.09)*uSz.y);gl_Position=vec4(uAt+p,0.,1.);}`,
flameF:`#version 300 es
precision highp float;in vec2 vQ;out vec4 o;uniform float uT,uOn,uLean;
${NOISE}
void main(){float y=vQ.y,h=clamp(y,0.,1.);float x=vQ.x-(uLean*h*h*.8)-(vn(vec2(h*2.2-uT*1.9,3.))-.5)*.55*h*h-(vn(vec2(h*4.-uT*3.1,9.))-.5)*.20*h;
 float tip=.90+.10*vn(vec2(uT*2.3,5.));float k=clamp(h/tip,0.,1.);
 float w=.46*pow(k,.46)*pow(1.-k,.74)*1.32;float d=abs(x)/max(w,.001);
 float body=smoothstep(1.12,.55,d)*smoothstep(0.,.03,y)*smoothstep(1.,.86,y/tip);
 float core=smoothstep(.75,.05,d)*smoothstep(.02,.11,y)*smoothstep(.80,.35,k);
 vec3 c=mix(vec3(1.,.63,.18),vec3(1.,.84,.45),smoothstep(1.,.35,d));c=mix(c,vec3(1.,.965,.80),core);
 c=mix(c,vec3(.36,.52,.78),smoothstep(.13,.0,y)*.55*(1.-core));
 float a=body*uOn*mix(.62,1.,core);o=vec4(c*a,a);}`,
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
 o=vec4(m*a+g*(.82+.36*n)+(hash(gl_FragCoord.xy+fract(uT)*37.)-.5)/200.*step(.0012,g.r),a);}`,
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
