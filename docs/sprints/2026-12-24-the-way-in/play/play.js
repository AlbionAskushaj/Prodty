(()=>{
'use strict';
const $=i=>document.getElementById(i),stage=$('stage');
const say=$('say'),hint=$('hint'),shade=$('shade');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---- where things are in each painting (parts of its width and height) ---- */
const ART={
 wide:{A:2048/1158,sub:[2.1,1.03],
  glass:{wick:[.5475,.502],mid:[.545,.40],q:[[0.5448,0.2210],[0.6385,0.2532],[0.5823,0.5820],[0.4760,0.5341],[0.4938,0.2376],[0.5146,0.2302],[0.4521,0.5267],[0.4198,0.4880]]},
  wake:{wick:[.4055,.358],fl:[.428,.300,.055,.10],nod:[.42,.21,.155,.27],neck:[.405,.44],hand:[.665,.50],name:[.775,.335],into:[.79,.42],ratio:1.55},
  path:{him:[.49,.45,.57,.64],head:[.5345,.485],feet:.632,z:3.85,g:[[2.2,-.606],[2.68,-.592],[3.13,-.565],[3.57,-.535],[3.85,-.508],[4.6,-.47]]},
  camp:{wick:[.306,.584],fire:[.487,.788],fl1:[.311,.580,.022,.026],fl2:[.487,.782,.028,.042],trees:[[.375,.235,.30],[.17,.20,.36],[.565,.32,.27],[.735,.46,.28],[.87,.24,.29],[.625,.105,.22]],from:[.42,.27]}},
 tall:{A:1158/2048,sub:[2.05,1.02],
  glass:{wick:[.561,.531],mid:[.56,.46],q:[[.552,.354],[.703,.376],[.622,.598],[.425,.562],[.455,.342],[.503,.344],[.408,.557],[.330,.532]]},
  wake:{wick:[.478,.366],fl:[.515,.325,.13,.062],nod:[.50,.235,.27,.17],neck:[.475,.42],hand:[.80,.56],name:[.5,.70],into:[.74,.30],ratio:1.23},
  path:{him:[.40,.41,.585,.54],head:[.505,.437],feet:.532,z:4.1,g:[[2.2,-.327],[2.75,-.276],[3.27,-.230],[3.7,-.186],[4.1,-.133],[4.8,-.11]]},
  camp:{wick:[.295,.674],fire:[.585,.776],fl1:[.305,.672,.055,.015],fl2:[.585,.774,.06,.022],trees:[[.25,.39,.17],[.27,.205,.19],[.68,.42,.16],[.55,.535,.14],[.80,.275,.17],[.50,.075,.16]],from:[.45,.30]}}};
let set='wide',art=ART.wide,W=1,H=1,asp=1;

/* ---- what is happening ---- */
const S={at:'load',t:0,T:0,E:.0,floor:.10,hold:false,near:0,breaths:0,p:0,v:0,steps:0,lead:0,name:'',mist:0,nodV:0,nod:0,idle:0,pressed:false};
window.__intro=S;
const go=(at)=>{S.at=at;S.t=0;S.idle=0;due.length=0};
const due=[];const later=(t,f)=>due.push([t,f]);
let words=[],wordAt=0,wordT=0;
function speak(s){say.className=S.asking&&set==='wide'?'by':'';say.textContent='';words=s.split(' ').map((w,i)=>{const e=document.createElement('span');e.textContent=(i?' ':'')+w;say.append(e);return e});wordAt=0;wordT=0;shade.classList.toggle('on',!(S.asking&&set==='wide'));S.nodV+=.5}
function hushed(){say.className='off';shade.classList.remove('on')}
function whisper(s){if(!s){hint.classList.remove('on');return}if(hint.textContent!==s)hint.textContent=s;hint.classList.add('on')}
function talk(dt){if(wordAt>=words.length)return;wordT-=dt;if(wordT<=0){const e=words[wordAt++];e.classList.add('on');wordT=/[.?]$/.test(e.textContent)?.62:/,$/.test(e.textContent)?.3:.13}}
const quick=()=>{while(wordAt<words.length)words[wordAt++].classList.add('on')};

/* ---- pictures ---- */
const cache={};
const img=u=>cache[u]||(cache[u]=new Promise((ok,no)=>{const i=new Image();i.decoding='async';i.onload=()=>ok(i);i.onerror=no;i.src='art/'+u+'.webp'}));
const suf=()=>set==='wide'?'wide':'phone';

/* ---- WebGL ---- */
let gl=null,R=null;
function build(){
  if(reduced||/nogl/.test(location.search))return null;
  const c=$('gl'),g=c.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});if(!g)return null;
  const prog=(v,f)=>{const p=g.createProgram();for(const[t,s]of[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){const h=g.createShader(t);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(h));g.attachShader(p,h)}
    g.bindAttribLocation(p,0,'a');g.bindAttribLocation(p,1,'b');g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
    const u={},n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=g.getActiveUniform(p,i),k=a.name.replace('[0]','');u[k]=[g.getUniformLocation(p,a.name),a.type,a.size]}return{p,u}};
  const P={scene:prog(SH.sceneV,SH.sceneF),sprite:prog(SH.spriteV,SH.spriteF),air:prog(SH.airV,SH.airF),dot:prog(SH.dotV,SH.dotF)};
  const grid=(nx,ny)=>{const v=new Float32Array((nx+1)*(ny+1)*2),ix=new Uint32Array(nx*ny*6);let k=0;for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){v[k++]=x/nx;v[k++]=y/ny}k=0;for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=y*(nx+1)+x;ix[k++]=i;ix[k++]=i+1;ix[k++]=i+nx+1;ix[k++]=i+1;ix[k++]=i+nx+2;ix[k++]=i+nx+1}
    const o=g.createVertexArray();g.bindVertexArray(o);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,v,g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,ix,g.STATIC_DRAW);g.bindVertexArray(null);return{o,n:ix.length}};
  const G={wide:[grid(384,217),grid(110,62)],tall:[grid(217,384),grid(62,110)],one:grid(1,1)};
  const dv=g.createVertexArray(),db=g.createBuffer(),da=new Float32Array(320*8);g.bindVertexArray(dv);g.bindBuffer(g.ARRAY_BUFFER,db);g.bufferData(g.ARRAY_BUFFER,da.byteLength,g.DYNAMIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,4,g.FLOAT,false,32,0);g.enableVertexAttribArray(1);g.vertexAttribPointer(1,4,g.FLOAT,false,32,16);g.bindVertexArray(null);
  const tex={};
  function load(u,mip){if(tex[u])return tex[u].done;const t={};tex[u]=t;return t.done=img(u).then(i=>{t.t=g.createTexture();t.w=i.naturalWidth;t.h=i.naturalHeight;g.bindTexture(g.TEXTURE_2D,t.t);g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL,g.NONE);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,i);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);if(mip){g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)}else g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);t.ok=true})}
  const use=(p,vals)=>{g.useProgram(p.p);let unit=0;for(const k in p.u){const[l,t,n]=p.u[k];let v=vals[k];
    if(t===g.SAMPLER_2D){g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,v);g.uniform1i(l,unit++);continue}
    if(t===g.FLOAT)g.uniform1f(l,v||0);else if(t===g.FLOAT_VEC2)g.uniform2fv(l,v||new Float32Array(2*n));else if(t===g.FLOAT_VEC3)g.uniform3fv(l,v||new Float32Array(3*n));else if(t===g.FLOAT_VEC4)g.uniform4fv(l,v||new Float32Array(4*n))}};
  const mesh=(o,mode)=>{g.bindVertexArray(o.o);g.drawElements(mode||g.TRIANGLES,o.n,g.UNSIGNED_INT,0)};
  c.addEventListener('webglcontextlost',e=>{e.preventDefault();toStill()});
  return{g,c,P,G,tex,load,use,mesh,dv,db,da};
}
const glNeed=s=>{const n=s+'-'+suf();return[R.load(n,1),R.load(n+'-b'),R.load(n+'-d')]};
const ready=s=>{if(!R)return true;const n=s+'-'+suf();return[n,n+'-b',n+'-d'].every(k=>R.tex[k]&&R.tex[k].ok)};
function want(){if(R){Promise.all(glNeed('glass')).then(()=>{glNeed('wake');R.load('him-'+suf(),1);for(const l of['near-a','near-b','near-c'])R.load(l,1);return Promise.all(glNeed('path'))}).then(()=>glNeed('camp')).catch(toStill)}else['glass','wake','path','camp'].forEach(s=>img(s+'-'+suf()))}

/* ---- camera ---- */
const cam={C:[0,0,0],F:[0,0],Z:1,roll:0,piv:.42,S:[1,1]};
const uv=(p)=>[(p[0]-.5)*art.A,.5-p[1]];
const cover=()=>Math.max(1,asp/art.A);
function lens(){const s=cover()*cam.Z*1.045,mx=Math.max(0,art.A/2-asp/2/s-.012),my=Math.max(0,.5-.5/s-.012);cam.F[0]=clamp(cam.F[0],-mx,mx);cam.F[1]=clamp(cam.F[1],-my,my);cam.S=[2*s/asp,2*s]}
const toNdc=P=>{const w=P[2]-cam.C[2],x=(P[0]-cam.C[0])/w+cam.C[0]*cam.piv-cam.F[0],y=(P[1]-cam.C[1])/w+cam.C[1]*cam.piv-cam.F[1],c=Math.cos(cam.roll),s=Math.sin(cam.roll);return[(c*x-s*y)*cam.S[0],(s*x+c*y)*cam.S[1]]};
const toWorld=(n,z)=>{const w=z-cam.C[2],x=n[0]/cam.S[0],y=n[1]/cam.S[1],c=Math.cos(cam.roll),s=Math.sin(cam.roll);return[((c*x+s*y)+cam.F[0]-cam.C[0]*cam.piv)*w+cam.C[0],((-s*x+c*y)+cam.F[1]-cam.C[1]*cam.piv)*w+cam.C[1],z]};
const px=n=>[(n[0]*.5+.5)*W,(.5-n[1]*.5)*H];
const zOf={glass:1.72,wake:1.62,path:3.3,camp:2.1};
const pt=(s,p,z=zOf[s])=>{const q=uv(p);return[q[0]*z,q[1]*z,z]};

/* ---- small living things ---- */
const bits=[];const ptr={x:0,y:0,sx:0,sy:0,on:false,a:0,touch:false};
function bit(o){if(bits.length>300)bits.shift();bits.push(Object.assign({k:0,x:0,y:0,z:2,vx:0,vy:0,vz:0,s:.01,l:6,age:0,a:1,ph:rnd(9)},o))}
function drift(scene,n,k,z0,z1){for(let i=0;i<n;i++){const z=rnd(z0,z1)+cam.C[2],w=toWorld([rnd(-1.1,1.1),rnd(-1.1,1.1)],z);bit({k,x:w[0],y:w[1],z,s:k==1?rnd(.018,.05):k==2?rnd(.022,.045):rnd(.004,.012),l:rnd(5,13),age:rnd(4),a:k==1?rnd(.35,.9):k==2?.75:rnd(.15,.45),vx:rnd(-.015,.02),vy:rnd(-.008,.016),stay:1,scene})}}
function burst(P){for(let i=0;i<95;i++){const a=rnd(6.283),v=Math.pow(Math.random(),1.6)*1.5+.08;bit({k:1,x:P[0],y:P[1],z:P[2]-.05,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.8+.28,vz:rnd(-.35,.35),s:rnd(.014,.05),l:rnd(1.4,4.8),drag:1.5,a:1})}
  for(let i=0;i<30;i++){const a=rnd(6.283),v=rnd(.15,.9);bit({k:2,x:P[0]+Math.cos(a)*.15,y:P[1]+Math.sin(a)*.15,z:P[2]-rnd(-.2,.35),vx:Math.cos(a)*v+.1,vy:Math.sin(a)*v*.6+.12,s:rnd(.03,.06),l:rnd(6,13),drag:1.1,a:.85,w:1})}}
function live(dt){for(let i=bits.length-1;i>=0;i--){const b=bits[i];b.age+=dt;if(b.age>b.l){bits.splice(i,1);continue}
  if(b.to){const t=ss(0,1,b.age/b.l);b.x=mix(b.from[0],b.to[0],t)+Math.sin(t*3.1)*b.vx;b.y=mix(b.from[1],b.to[1],t)+Math.sin(t*3.1)*b.vy;b.z=mix(b.from[2],b.to[2],t);continue}
  const d=Math.exp(-(b.drag||0)*dt);b.vx=b.vx*d+Math.sin(S.T*.7+b.ph)*.012*dt*(b.k==2?3:1);b.vy=b.vy*d+(Math.cos(S.T*.9+b.ph*2)*.01-(b.k==2?.004:-.002))*dt;b.vz*=d;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt}}

/* ---- loose leaves by the path ---- */
const near=[];
function plant(){near.length=0;const f=suf()==='phone'?.62:1;const add=(k,x,y,z,s,flip,rot)=>near.push({k,x:x*f,y,z,s,flip,rot,ph:rnd(9)});
  add('near-a',-1.02,.18,1.35,1.0,1,0);add('near-c',1.12,.62,1.55,1.15,1,0);add('near-b',1.10,-.38,1.75,.85,1,0);add('near-a',-1.18,-.10,2.1,.95,1,.25);add('near-c',1.32,.42,2.35,1.2,1,.1);add('near-a',-1.28,.55,2.55,1.2,1,-.1);add('near-b',1.36,-.35,2.8,.9,1,.1);add('near-a',-.86,-.52,1.95,.75,1,.5);add('near-b',.96,-.60,2.1,.85,1,-.1);add('near-c',1.0,.58,2.2,.9,1,.15);add('near-a',-1.0,.62,2.3,.9,1,-.25)}

/* ---- the shot ---- */
let L={};
function shot(dt){
  const t=S.t,a=S.at,T=S.T;let sc='glass';
  L={rim:1,amb:0,E:0,fall:.5,R:0,fog:0,exp:1,gold:1,mist:0,mz:1,mc:[.045,.180,.255],mw:0,halo:0,hr:.4,low:1,tr:new Float32Array(24)};
  const breathe=.5+.5*Math.sin(T*.9),fl=.9+.1*Math.sin(T*7.3)*Math.sin(T*4.1)+.06*Math.sin(T*13);
  ptr.sx+=(ptr.x-ptr.sx)*(1-Math.exp(-dt*2.2));ptr.sy+=(ptr.y-ptr.sy)*(1-Math.exp(-dt*2.2));
  const swayX=ptr.touch||!ptr.on?Math.sin(T*.21)*.7:ptr.sx,swayY=ptr.touch||!ptr.on?Math.sin(T*.17+1)*.5:ptr.sy;
  cam.C=[swayX*.040,swayY*.022,0];cam.F=[0,0];cam.Z=1;cam.roll=Math.sin(T*.13)*.003;cam.piv=.52;
  if(a==='load'||a==='glass'||(a==='catch'&&t<.62)){
    sc='glass';const e=S.E,k=ease(clamp(e)),q=uv(art.glass.mid),w=uv(art.glass.wick);
    const eyes=ss(1.2,8.5,S.seen||0);
    let hush=a==='catch'?ss(0,.22,t):0;
    cam.Z=1.02+.02*eyes+.36*k;cam.F=[mix(q[0]*.35,w[0],k*.8),mix(q[1]*.35,w[1]+.05,k*.8)];cam.C[2]=.16*k;
    const em=ss(.4,3.2,S.seen||0);
    L.amb=(.03+.40*eyes)*(1-.55*k)*(1-hush*.85);L.E=(em*(.10+.07*breathe+.22*S.near)+1.75*e*e+.35*e)*fl*(1-hush*.93);L.fall=.26+.62*e;L.fog=.35;L.halo=(.13*em+.10*S.near+.62*e)*fl*(1-hush*.9);L.hr=.13+.34*e;L.exp=1.05;
    L.low=.5*eyes;L.wick=pt('glass',art.glass.wick);
  }
  else if(a==='catch'||a==='wake'||a==='name'||a==='reply'||(a==='toPath'&&t<2.35)){
    sc='wake';const g=art.glass,w=art.wake,tt=a==='catch'?t-.62:99;
    const k=ease(clamp(tt/4.6)),z1=1.38*w.ratio;const wk=uv(w.wick),gw=uv(g.wick);
    // the lantern stays exactly where it was on the glass; then the picture opens around it
    const zg=1.40;const gf=[mix(uv(g.mid)[0]*.35,gw[0],.8),mix(uv(g.mid)[1]*.35,gw[1]+.05,.8)];
    const off=[(gw[0]-gf[0])*zg,(gw[1]-gf[1])*zg];
    cam.Z=Math.exp(mix(Math.log(z1),Math.log(1.02),k));
    const F1=[0,set==='tall'?-.01:0];const o2=[(wk[0]-F1[0])*1.02,(wk[1]-F1[1])*1.02];
    cam.F=[wk[0]-mix(off[0],o2[0],k)/cam.Z,wk[1]-mix(off[1],o2[1],k)/cam.Z];
    cam.roll+=(1-k)*.045;
    S.lift=(1-ease(clamp((tt-1.1)/3)))*-.075;
    L.R=tt<99?Math.pow(clamp(tt/3.6),1.25)*2.3+.12:2.6;L.amb=.17;L.E=tt<99?.45*(1-ss(.8,3.5,tt))+.12*fl:.12*fl;L.fall=.7;L.fog=.22;L.exp=1+(tt<99?.4*Math.exp(-tt*2.2):0);L.halo=(.30+(tt<99?1.5*Math.exp(-tt*1.7):0))*fl;L.hr=.42;
    if(a==='name')L.exp=mix(1,.86,ss(0,2,t));if(a==='reply')L.exp=.86+.14*ss(0,1.5,t)+.3*Math.exp(-Math.pow((t-1.0)*3,2)),L.halo+=.5*Math.exp(-Math.pow((t-1.0)*3,2));
    if(a==='toPath'){const m=ss(0,2.6,t),i=uv(w.into);const m2=m*m;cam.F=[mix(cam.F[0],i[0],m),mix(cam.F[1],i[1],m)];cam.Z=mix(cam.Z,1.75,m2);cam.C[2]=1.35*m2;L.mist=ss(.7,2.25,t);L.mz=1+m2*1.6;L.mw=.10}
    L.wick=pt('wake',w.wick);
  }
  else if(a==='toPath'||a==='path'||(a==='toCamp'&&t<2.3)){
    sc='path';const h=art.path,q=uv(h.head);
    const inn=a==='toPath'?ss(2.35,5,t):1;
    const out=a==='toCamp'?ss(0,2.6,t):0;
    const wz=1.08*S.p+out*.55-(1-inn)*.12;const bob=Math.sin(S.walk*Math.PI*2);
    cam.C[0]=cam.C[0]*.8+wz*q[0]+Math.sin(S.walk*Math.PI)*.010*S.gait;cam.C[1]=cam.C[1]*.8+wz*(q[1]*.8)+Math.abs(bob)*.014*S.gait;cam.C[2]=wz;cam.roll+=Math.sin(S.walk*Math.PI)*.005*S.gait;cam.Z=1.02;cam.piv=.36;
    const hz=mix(2.35,h.z,S.lead)+out*.7;S.hz=hz;S.hx=q[0]*hz;let gi=0;while(gi<h.g.length-2&&hz>h.g[gi+1][0])gi++;const g0=h.g[gi],g1=h.g[gi+1];S.hy=mix(g0[1],g1[1],clamp((hz-g0[0])/(g1[0]-g0[0])));
    const hh=(h.feet-h.head[1])*h.z;
    L.wick=[S.hx,S.hy+hh,hz-.12];L.amb=.50+.12*S.p;L.E=.50*fl;L.fall=.95;L.R=.80+.02*fl;L.rim=0;L.dof=1;L.gold=.7;L.fog=.24;L.exp=1.12;L.halo=.38*fl;L.hr=.24*3.3/(hz-wz);
    L.mist=Math.max(1-ss(2.35,4.6,a==='toPath'?t:9),ss(.8,2.2,a==='toCamp'?t:0));L.mz=1+(1-inn)*-.3+out*1.4;L.mw=.24+.4*out;
  }
  else{
    sc='camp';const c=art.camp,tt=a==='toCamp'?t-2.3:99,k=ease(clamp(tt/8.6));const f=uv(c.from);
    cam.Z=mix(set==='wide'?1.62:1.42,1.02,k);cam.F=[mix(f[0],0,k),mix(f[1],0,k)];cam.C[2]=.34*(1-k);
    L.amb=.26+.16*ss(0,8,tt);L.fog=mix(1.15,.16,ss(2,9,tt));L.exp=1.03;L.fogc=[.026,.135,.225];
    c.trees.forEach((r,i)=>{L.tr.set([r[0],r[1],r[2],ss(0,2.1,tt-.9-i*1.0)],i*4)});
    L.wick=pt('camp',c.wick);L.R=ss(4.2,9.4,tt)*2.7;L.E=.10*fl;L.fall=.5;L.mist=1-ss(0,2.1,tt);L.rim=.3;cam.F[0]+=swayX*.035*k;L.mz=1.5+tt*.12*(tt<99?1:0);L.mw=.30*(1-ss(0,3,tt));
    L.halo=.24*fl*ss(4.2,7,tt);L.hr=.14;
    L.exp*=a==='write'||a==='end'?1:1;
  }
  L.sc=sc;lens();
  if(sc!==S.scene){bits.length=0;S.scene=sc;S.fresh=true}
}
const FLZ=new Float32Array(8);
function sceneU(sc,over){
  const n=sc+'-'+suf(),A=art[sc],w=L.wick;const fl=new Float32Array(8);if(sc==='wake')fl.set(A.fl,0);if(sc==='camp'){fl.set(A.fl1,0);fl.set(A.fl2,4)}
  const nod=A.nod?[...uv(A.nod),A.nod[2]*art.A,A.nod[3]]:[9,9,.01,.01];
  return Object.assign({uC:cam.C,uF:cam.F,uS:cam.S,uRoll:cam.roll,uPiv:cam.piv,uD:R.tex[n+'-d'].t,uA:art.A,uT:S.T,uSway:1,uNod:nod,uNodA:sc==='wake'?S.nod+(S.lift||0):0,uNodP:A.neck?uv(A.neck):[0,0],
   uAmb:L.amb,uE:L.E,uFall:L.fall,uR:L.R,uFog:L.fog,uMix:1,uMixR:0,uGlass:sc==='glass'?1:0,uBr:S.fogged||0,uClear:S.clear||0,uGold:L.gold,uRim:L.rim,uDof:L.dof||0,uExp:L.exp,uCz:cam.C[2],uL:w,uRes:[R.c.width,R.c.height],uMixC:[.5,.5],uFl:fl,uTr:L.tr,uQ:art.glass.q.flat(),uFogC:L.fogc||[.075,.165,.20]},over)}
function drawScene(sc){const g=R.g,n=sc+'-'+suf(),q=R.G[set];
  g.enable(g.DEPTH_TEST);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
  R.use(R.P.scene,sceneU(sc,{uBack:1,uI:R.tex[n+'-b'].t}));R.mesh(q[1]);
  g.clear(g.DEPTH_BUFFER_BIT);
  R.use(R.P.scene,sceneU(sc,{uBack:0,uI:R.tex[n].t}));R.mesh(q[0])}
function sprite(u,P,w,h,oy,tint,o={}){const t=R.tex[u];if(!t||!t.ok)return;R.use(R.P.sprite,{uC:cam.C,uF:cam.F,uS:cam.S,uRoll:cam.roll,uPiv:cam.piv,uP:P,uB:[w,h,oy,o.flip||1],uRot:o.rot||0,uI:t.t,uTint:tint,uWarm:o.warm||0});R.mesh(R.G.one)}
function paint(){
  const g=R.g,sc=L.sc;g.viewport(0,0,R.c.width,R.c.height);g.clearColor(0,0,0,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  if(!ready(sc))return;
  drawScene(sc);
  g.disable(g.DEPTH_TEST);
  const pathy=sc==='path';
  if(pathy){const b=art.path.him,zz=art.path.z,h=(b[3]-b[1])*zz,w=(b[2]-b[0])*art.A*zz,cx=((b[0]+b[2])/2-art.path.head[0])*art.A*zz;
    const st=S.himGait,by=Math.abs(Math.sin(S.himWalk*Math.PI*2))*.014*st;
    sprite('him-'+suf(),[S.hx+cx,S.hy+by-.004,S.hz],w,h,1-(b[3]-art.path.feet)/(b[3]-b[1]),[1,1,1,1],{rot:Math.sin(S.himWalk*Math.PI*2)*.022*st})}
  const hn=toNdc(L.wick),as=W/H;
  R.use(R.P.air,{uRes:[R.c.width,R.c.height],uT:S.T,uMist:L.mist,uZoom:L.mz,uAsp:as,uHalo:[hn[0],hn[1],L.hr*cam.Z*cover(),0],uHaloC:[1,sc==='glass'?.70:.74,sc==='glass'?.22:.36,L.halo*.62],uMc:L.mc,uCur:[L.low,L.mw,0,0]});R.mesh(R.G.one);
  // small lives
  const d=R.da;let n=0;for(const b of bits){if(n>=318)break;const i=n*8,f=ss(0,.9,b.age)*(1-ss(b.l*.65,b.l,b.age)),tw=b.k==1&&!b.drag?.55+.45*Math.sin(S.T*1.7+b.ph*5):1;d[i]=b.x;d[i+1]=b.y;d[i+2]=b.z;d[i+3]=b.s;d[i+4]=b.k;d[i+5]=(b.to||b.drag&&b.k==1?ss(0,.05,b.age)*(1-ss(b.l*.4,b.l,b.age)):f)*b.a*tw;d[i+6]=Math.sin(b.ph+S.T*.4)*.6;d[i+7]=b.w||.4;n++}
  if(ptr.a>.01){const w=toWorld([ptr.lx,ptr.ly],cam.C[2]+1);const i=n*8;d[i]=w[0];d[i+1]=w[1];d[i+2]=w[2];d[i+3]=.030/cam.Z/cover();d[i+4]=1;d[i+5]=ptr.a*(.8+.15*Math.sin(S.T*3));n++}
  g.bindBuffer(g.ARRAY_BUFFER,R.db);g.bufferSubData(g.ARRAY_BUFFER,0,d,0,n*8);
  R.use(R.P.dot,{uC:cam.C,uF:cam.F,uS:cam.S,uRoll:cam.roll,uPiv:cam.piv,uH:R.c.height*.5});g.bindVertexArray(R.dv);g.drawArrays(g.POINTS,0,n);
  // leaves closest to your eye, far first
  if(pathy){for(const l of[...near].sort((a,b)=>b.z-a.z)){const zz=l.z-cam.C[2];if(zz<.14)continue;const al=ss(.14,.42,zz);const x=art.path.head;const q=uv(x);
      sprite(l.k,[l.x+q[0]*l.z*.2,l.y,l.z],l.s*.8,l.s*.95,.5,[.62,.72,.66,al],{flip:l.flip,rot:l.rot+Math.sin(S.T*.6+l.ph)*.03,warm:.25*ss(2,.6,Math.abs(S.hz-l.z))})}}
  if(S.at==='toPath'||S.at==='toCamp'){const c0=S.at==='toPath'?1.25:1.3,t=(S.t-c0)/2.1;if(t>0&&t<1){ // the trees part: leaves brush past on both sides
      const k=Math.pow(t,1.6);cam.C[0]=cam.C[1]=0;const z=cam.C[2];const e=mix(1.0,.30,k),al=ss(0,.16,t)*(1-ss(.72,1,t));const ax=asp/2/cover()/cam.Z;
      const at=(sx,sy)=>[(cam.F[0]+sx*ax*mix(1.02,1.15,k))*e,(cam.F[1]+sy/cover()/cam.Z)*e,z+e];const s=.62*Math.min(1.1,.55+ax*.6)/cam.Z*e*mix(1,3.1,k);
      sprite('near-a',at(-1,.22),s,s*1.15,.5,[.34,.44,.42,al]);sprite('near-c',at(1,.40),s*.9,s*1.4,.5,[.30,.42,.42,al]);sprite('near-b',at(1.02,-.26),s*.9,s*1.2,.5,[.30,.40,.38,al]);const l2=[.20,.30,.29,al];sprite('near-c',at(-.98,-.34),s,s*1.3,.5,l2,{flip:-1,rot:.5});sprite('near-a',at(1,.02),s*1.1,s*1.2,.5,l2,{flip:-1})}}
}

/* ---- without the canvas ---- */
let stillAt='';
function toStill(){R=null;$('gl').hidden=true;$('still').hidden=false;stage.classList.remove('live');stillAt='';want()}
function paintStill(){
  const sc=L.sc,top=$('s0'),old=$('s1');cam.C=[0,0,0];cam.F=[0,0];cam.Z=1/1.045;cam.roll=0;lens();
  const key=sc+suf()+W+'x'+H;if(key!==stillAt){stillAt=key;old.src=top.src||'';old.style.cssText=top.style.cssText;old.className=top.src?'on':'';top.className='';top.src='art/'+sc+'-'+suf()+'.webp';
    const h=cam.S[1]/2*H,w=h*art.A;top.style.cssText=`width:${w}px;height:${h}px;left:${W/2-w/2-cam.F[0]*h}px;top:${H/2-h/2+cam.F[1]*h}px`;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{top.classList.add('on');old.classList.remove('on')}));
    const m=$('him');m.classList.remove('on');if(sc==='path'){const b=art.path.him;m.src='art/him-'+suf()+'.webp';const x0=parseFloat(top.style.left),y0=parseFloat(top.style.top);m.style.cssText=`width:${(b[2]-b[0])*w}px;left:${x0+b[0]*w}px;top:${y0+b[1]*h}px`;m.classList.add('on')}}
  const br=sc==='glass'?clamp(L.amb*1.5+S.E*.55,.02,1.05):sc==='path'?.72+.3*S.p:1;top.style.filter=`brightness(${br.toFixed(2)})`;
  const p=px(toNdc(sc==='path'?pt('path',art.path.head):L.wick)),g=$('glow');g.style.left=p[0]+'px';g.style.top=p[1]+'px';g.style.opacity=clamp(sc==='glass'?.12+.2*S.near+.8*S.E:.22);
}

/* ---- the story ---- */
function catchFire(){if(!ready('wake'))return;whisper('');hushed();Sound.breathe(false);go('catch');S.hold=false;
  later(.05,()=>Sound.hush());later(.6,()=>Sound.flame());later(.66,()=>{const w=pt('wake',art.wake.wick);S.scene='wake';S.fresh=true;S.boom=w});
  later(3.8,()=>{speak('Oh. Hello.')});later(5.7,()=>speak('It has been dark here a long while.'));later(7.4,()=>{$('bell').hidden=false});
  later(8.6,hushed);later(9.1,()=>{S.asking=true;speak('What shall I answer to?')});later(10.1,openName)}
function openName(){go('name');const n=$('name');n.hidden=false;place();void n.offsetWidth;n.classList.add('on');letters();try{$('nameIn').focus({preventScroll:true})}catch(_){ }}
function letters(){const v=$('nameIn').value,box=$('letters');const old=box.querySelectorAll('span').length;let c=0;
  const cur=[...box.querySelectorAll('span')].map(e=>e.textContent==='\u00a0'?' ':e.textContent).join('');
  if(!v.startsWith(cur)||!box.lastElementChild){box.textContent='';box.append(document.createElement('i'))}
  const have=box.querySelectorAll('span').length;
  for(let i=have;i<v.length;i++){const e=document.createElement('span');e.textContent=v[i]===' '?'\u00a0':v[i];box.insertBefore(e,box.lastElementChild);c++}
  $('name').classList.toggle('has',!!v.trim());
  if(c&&R){const r=box.lastElementChild.getBoundingClientRect(),to=toWorld([r.left/W*2-1.02,1-(r.top-14)/H*2],1.3),fr=pt('wake',art.wake.hand,1.45);Sound.spark();
    for(let i=0;i<7;i++)bit({k:1,from:[fr[0]+rnd(-.05,.05),fr[1]+rnd(.02,.08),fr[2]],to:[to[0]+rnd(-.035,.035),to[1]+rnd(-.035,.035),1.3],vx:rnd(-.07,.07),vy:rnd(0,.10),s:rnd(.012,.030),l:rnd(.35,.8),a:.9})}}
function giveName(e){e.preventDefault();if(S.at!=='name')return;const v=$('nameIn').value.trim().replace(/\s+/g,' ');if(!v){speak('Take your time. Any name will do.');$('nameIn').focus({preventScroll:true});return}
  S.name=v;const spans=[...$('letters').querySelectorAll('span')];
  if(R){const to=pt('wake',art.wake.wick,1.5);spans.forEach(s=>{const r=s.getBoundingClientRect(),f=toWorld([(r.left+r.width/2)/W*2-1,1-(r.top+r.height*.6)/H*2],1.3);for(let i=0;i<6;i++)bit({k:1,from:[f[0]+rnd(-.03,.03),f[1]+rnd(-.04,.04),1.3],to:[to[0]+rnd(-.03,.03),to[1]+rnd(-.02,.04),to[2]],vx:rnd(-.06,.06),vy:rnd(.02,.2),s:rnd(.014,.036),l:rnd(.8,1.5),a:.95})})}
  $('letters').classList.add('gone');$('name').classList.remove('has','on');$('nameIn').blur();go('reply');say.className='off';S.asking=false;
  later(1.3,()=>{$('name').hidden=true;speak(v+'.');S.nodV+=1});later(2.9,()=>speak(v+'. Yes. I have been called worse.'));later(6.0,()=>speak('Come on, then. Mind the roots.'));later(7.7,()=>{if(!ready('path'))return later(S.t+.4,()=>toPath());toPath()})}
function toPath(){if(!ready('path')){later(S.t+.3,toPath);return}plant();go('toPath');Sound.rustle();later(1.4,hushed);later(5.0,()=>go('path'));later(2.6,()=>Sound.rustle())}
function toCamp(){if(!ready('camp')){S.wantCamp=true;return}whisper('');hushed();go('toCamp');Sound.rustle();Sound.level('theme',.55,6);Sound.level('fire',0,1);
  later(5.5,()=>Sound.level('fire',.42,8));later(9.2,()=>{speak('There.')});later(10.6,()=>speak('Now, what is on your mind?'));later(12.6,()=>speak('Tell me all of it, in any order.'));later(15.1,hushed);later(16.7,openSheet)}
function openSheet(){go('write');hushed();const s=$('sheet');s.hidden=false;Sound.on()&&Sound.rustle();void s.offsetWidth;s.classList.add('on');later(1.6,()=>{if(!ptr.touch)$('mind').focus({preventScroll:true})})}
function tell(e){e.preventDefault();if(S.at!=='write'||!$('mind').value.trim())return;const s=$('sheet');$('mind').blur();
  if(R){const r=s.getBoundingClientRect(),to=pt('camp',art.camp.wick,1.9);for(let i=0;i<64;i++){const f=toWorld([rnd(r.left+30,r.right-30)/W*2-1,1-rnd(r.top+10,r.bottom-10)/H*2],1.4);bit({k:1,from:f,to:[to[0]+rnd(-.04,.04),to[1]+rnd(-.03,.05),to[2]],vx:rnd(-.2,.2),vy:rnd(.0,.3),s:rnd(.012,.036),l:rnd(1.2,3),a:.95})}}
  s.classList.add('gone');s.classList.remove('on','has');Sound.rustle();go('end');later(1.8,()=>{s.hidden=true});later(2.4,()=>speak('I have it. All of it.'));later(6.2,()=>{hushed();shade.classList.add('on');$('end').hidden=false})}

function place(){const v0=window.visualViewport;if(!$('sheet').hidden){const kb=v0?H-(v0.height+v0.offsetTop):0;$('sheet').style.bottom=kb>90?(kb+10)+'px':''}
 const ask=S.asking&&(S.at==='catch'||S.at==='name')&&set==='wide';say.classList.toggle('by',!!ask);if(ask){const q=px(toNdc(pt('wake',art.wake.name,1.5)));const w=Math.min(420,W*.88)/2;say.style.left=clamp(q[0],w+6,W-w-6)+'px';say.style.bottom=(H-q[1]+62)+'px'}else if(!(S.at==='name'&&set==='tall'&&!$('name').hidden)){say.style.left='';say.style.bottom=''}
  // the name hangs over his palm, and stays above a phone's keyboard
  if($('name').hidden)return;const vv=window.visualViewport,vh=vv?vv.height+vv.offsetTop:H;const p=px(toNdc(pt('wake',art.wake.name,1.5)));let x=p[0],y=set==='tall'?(S.ny||H*.8):p[1];
  const w=Math.min(420,W*.88)/2;x=clamp(x,w+6,W-w-6);
  if(set==='tall'&&S.at==='name'){y=S.ny=Math.min(H*.80,vh-66);const kb=vh<H-120;say.style.bottom=kb?(H-(y-72))+'px':'calc(20vh + 82px)'}
  $('name').style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`}

let last=0,stepAt=0,slow=0,fine=1; // a tired machine gets a softer picture, not a stuttering one
const keep=/hq/.test(location.search);
function tune(ms){if(!R||keep||ms>400||S.at==='load')return;slow=slow*.96+(ms>27?1:0)*.04;if(slow>.75&&fine>.5&&S.T>1.5){fine=fine>.8?.72:.5;slow=0;size()}}
function frame(now){
  requestAnimationFrame(frame);
  tune(now-last);const dt=Math.min(.25,(now-last)/1000||.016);last=now;S.t+=dt;S.T+=dt;S.idle+=dt;
  if(S.at==='load'){if(ready('glass')){go('glass');jump()}return}
  for(let i=0;i<due.length;i++)if(due[i][0]<=S.t){const f=due[i][1];due.splice(i--,1);f();if(S.t<dt)break}
  if(S.at==='glass'){
    S.seen=(S.seen||0)+dt;
    const w=px(toNdc(L.wick||pt('glass',art.glass.wick)));const dd=ptr.on?Math.hypot(ptr.x*W/2+W/2-w[0],H/2-ptr.y*H/2-w[1])/Math.min(W,H):1;
    S.near+=((ptr.on?ss(.55,.03,dd):0)-S.near)*(1-Math.exp(-dt*5));
    if(S.hold){S.breath=(S.breath||0)+dt;S.E+=dt*(.19+.11*Math.min(2,S.breaths)+.10*ss(.3,1.6,S.breath));S.floor=Math.max(S.floor,Math.min(.62,S.E*.62));S.idle=0;whisper('');Sound.breathe(true,S.E)}
    else{S.breath=0;S.E+=(Math.min(S.floor,S.E)-S.E)*(1-Math.exp(-dt*.75));}
    if(S.puff>0){const u=Math.min(S.puff,dt*.42);S.puff-=u;S.E+=u;S.floor=Math.max(S.floor,Math.min(.62,S.E*.62));if(S.puff<=0&&!S.hold)Sound.breathe(false)}
    const b=S.hold||S.puff>0;S.fogged=(S.fogged||0)+((b?1:0)-(S.fogged||0))*(1-Math.exp(-dt*(b?1.9:.55)));S.clear=ss(.45,1.05,S.E)*.34;
    if(!b&&S.idle>7.5&&S.idle<14)whisper('Still warm.');else if(!b&&S.idle>=15.5)whisper(S.breaths?'Again. Hold, and breathe on it.':'Hold, and breathe on it.');else if(!b&&S.idle>=14&&S.idle<15.5)whisper('');
    if(S.E>=1)catchFire();
  }
  if(S.at==='path'){
    const push=S.hold||S.key;const tv=push?.155:0;S.v+=(tv-S.v)*(1-Math.exp(-dt*(push?3:2.4)));let dp=S.v*dt;if(S.nudge>0){const u=Math.min(S.nudge,dt*.17);S.nudge-=u;dp+=u}
    S.p=Math.min(1,S.p+dp);if(dp>.0004)S.idle=0;
    if(S.p<.02&&S.t>5&&S.idle>3)whisper(ptr.touch?'Hold, or swipe, to follow him.':'Hold, or scroll, to follow him.');else if(S.p>.02&&S.idle>9)whisper('He is waiting for you.');else whisper('');
    if(S.p>=.995)toCamp();
  }
  if(S.scene==='path'||S.at==='path'){const m0=S.pp||0,mv=S.p-m0;S.pp=S.p;const ex=S.at==='toCamp'?dt*.13:0;S.walk=(S.walk||0)+(mv+ex)*4.2;S.gait=(S.gait||0)+((mv>.0004||ex?1:0)-(S.gait||0))*(1-Math.exp(-dt*4));
    if(Math.floor(S.walk*1)>stepAt){stepAt=Math.floor(S.walk);S.steps++;if(S.t<3||S.at==='path')Sound.step()}
    // he goes ahead to the next bend, then turns and waits
    const goal=S.p<.01&&S.t<4?0:Math.min(1,(Math.floor(S.p*4+.35)+1)/4);const d0=S.lead;S.lead+=clamp(goal-S.lead,-dt*.2,dt*.21);const g=Math.abs(S.lead-d0)>1e-4?1:0;S.himGait=(S.himGait||0)+(g-(S.himGait||0))*(1-Math.exp(-dt*5));S.himWalk=(S.himWalk||0)+dt*1.15*(g?1:0)}
  S.nodV+=(-S.nod*26-S.nodV*3.4)*dt*1;S.nod+=S.nodV*dt*.22;S.nod=clamp(S.nod,-.05,.05);S.nodV=clamp(S.nodV,-2,2);
  talk(dt);shot(dt);
  if(S.fresh){S.fresh=false;const c=L.sc;if(c==='glass')drift(c,26,0,1.2,3.5);if(c==='wake'){if(S.boom)burst(S.boom);S.boom=null;drift(c,20,1,1.2,4);drift(c,10,2,1.1,3)}if(c==='path'){drift(c,26,1,1.2,4.5);drift(c,9,2,1.2,4);drift(c,20,0,.8,3)}if(c==='camp'){drift(c,34,1,1.3,5);drift(c,8,2,1.2,3)}}
  if(R&&L.sc!=='glass'&&bits.length<44&&Math.random()<dt*7)drift(L.sc,1,Math.random()<.75?1:2,1.2,4),bits[bits.length-1].age=0;
  live(dt);
  ptr.lx=ptr.lx===undefined?ptr.x:ptr.lx+(ptr.x-ptr.lx)*(1-Math.exp(-dt*16));ptr.ly=ptr.ly===undefined?ptr.y:ptr.ly+(ptr.y-ptr.ly)*(1-Math.exp(-dt*16));ptr.a+=((ptr.on&&!ptr.touch&&!ptr.ui?.85:0)-ptr.a)*(1-Math.exp(-dt*5));
  if(R)paint();else paintStill();
  place();
}

/* ---- hands ---- */
function press(){S.idle=0;Sound.start();if(S.at==='glass'){S.hold=true;S.pt=S.T}else if(S.at==='path'){S.hold=true;S.pt=S.T}else if(wordAt<words.length&&S.at!=='write')quick()}
function release(){if(!S.hold)return;S.hold=false;const short=S.T-S.pt<.32;
  if(S.at==='glass'){S.breaths++;if(short)S.puff=.24+.05*Math.min(3,S.breaths);else Sound.breathe(false)}
  if(S.at==='path'&&short)S.nudge=(S.nudge||0)+.22}
const isUi=e=>e.target.closest&&e.target.closest('form,button');
const at=e=>{ptr.x=e.clientX/W*2-1;ptr.y=1-e.clientY/H*2;ptr.on=true;ptr.touch=e.pointerType==='touch';ptr.ui=!!isUi(e);const u=ptr.touch;if(stage.classList.contains('live')===(u||ptr.ui))stage.classList.toggle('live',!!R&&!u&&!ptr.ui)};
let sy=null,sw=0;
stage.addEventListener('pointerdown',e=>{at(e);if(e.button)return;if(isUi(e)){Sound.start();return}if(S.at==='name'){e.preventDefault();Sound.start();$('nameIn').focus({preventScroll:true});return}sy=e.clientY;press()});
addEventListener('pointermove',e=>{at(e);if(sy!==null&&S.at==='path'){sw=Math.abs(e.clientY-sy);if(sw>14){S.nudge=Math.min(.3,(S.nudge||0)+sw/H*.55);sy=e.clientY}}});
addEventListener('pointerup',()=>{sy=null;release();if(ptr.touch)ptr.on=false});addEventListener('pointercancel',()=>{sy=null;S.pt=-9;release();ptr.on=false});
document.addEventListener('pointerleave',()=>ptr.on=false);addEventListener('blur',()=>{S.key=false;if(S.hold){S.pt=-9;release()}});
stage.addEventListener('contextmenu',e=>{if(!isUi(e))e.preventDefault()});
addEventListener('wheel',e=>{if(S.at==='path')S.nudge=Math.min(.3,(S.nudge||0)+Math.min(120,Math.abs(e.deltaY))/120*.075)},{passive:true});
const KEYS=[' ','Enter','ArrowUp','ArrowDown','ArrowRight','w'];
addEventListener('keydown',e=>{if(e.target.matches&&e.target.matches('input,textarea,button'))return;if(!KEYS.includes(e.key)||e.metaKey||e.ctrlKey)return;e.preventDefault();if(!e.repeat&&!S.hold)press()});
addEventListener('keyup',e=>{if(KEYS.includes(e.key))release()});
$('nameIn').addEventListener('input',letters);$('name').addEventListener('submit',giveName);
$('sheet').addEventListener('submit',tell);$('mind').addEventListener('input',()=>$('sheet').classList.toggle('has',!!$('mind').value.trim()));
$('mind').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('sheet').requestSubmit()}});
$('bell').addEventListener('click',()=>{const b=$('bell'),m=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',m);b.setAttribute('aria-label',m?'Let the forest be heard':'Quiet the forest');Sound.start();Sound.mute(m)});
$('again').addEventListener('click',()=>{history.replaceState(null,'',location.pathname+location.search);location.reload()});
addEventListener('hashchange',()=>location.reload());

function size(){W=innerWidth;H=stage.clientHeight||innerHeight;asp=W/H;const s=asp<.82?'tall':'wide';const ch=s!==set;set=s;art=ART[s];if(R){const d=Math.min(devicePixelRatio||1,1.5)*fine;R.c.width=Math.round(W*d);R.c.height=Math.round(H*d)}if(ch){want();S.scene=null}}
addEventListener('resize',size);
for(const e of[document,stage])e.addEventListener('scroll',()=>{scrollTo(0,0);stage.scrollTop=stage.scrollLeft=0},{passive:true});
function jump(){const h=location.hash.slice(1);if(!h||h==='glass'){return}
  const wait=(s,f)=>{const i=()=>ready(s)?f():setTimeout(i,60);i()};S.seen=9;
  if(h==='wake')wait('wake',()=>{S.E=1;catchFire()});if(h==='path')wait('path',()=>{$('bell').hidden=false;toPath();S.t=2.4});if(h==='camp')wait('camp',()=>{$('bell').hidden=false;toCamp();S.t=2.3})}

S.walk=S.gait=S.himWalk=S.himGait=0;
try{R=build()}catch(e){console.warn(e);R=null}
size();if(!R)toStill();else{stage.classList.add('live');want()}
requestAnimationFrame(frame);
})();
