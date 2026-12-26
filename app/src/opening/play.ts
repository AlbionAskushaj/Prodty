/* The opening: from a cold lantern to the letter, and then the way into the camp.
   Carried over from the approved sketch (docs/sprints/2026-12-24-the-way-in/play); the dense lines are its. */
import { ART, parts } from './art'
import type { FireArt, Scene, Set, V2 } from './art'
import { build } from './gl'
import type { Renderer, Values } from './gl'
import { MARKUP } from './markup'
import { forget, picture, url } from './pictures'
import { handoverDue } from './rules'
import { createSound } from './sound'
import './opening.css'

export interface FlameTarget { x: number; y: number; h: number }
export interface OpeningOptions {
  /** The app's sound is off. */
  muted: boolean
  /** The letter has opened. */
  onParchment(): void
  onSend(text: string): void
  onBell(soundOn: boolean): void
  /** The way into the camp begins: how far each recording had got. */
  onHandover(positions: Record<string, number>): void
  onDone(): void
  /** Whether the camp underneath has its pictures in, and where the flame at his lantern is there. */
  campReady(): boolean
  target(): FlameTarget | null
}

type V3 = number[]
type At = 'load' | 'glass' | 'after' | 'write' | 'end' | 'leaving'
interface Bit { k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; l: number; age: number; a: number; ph: number; drag?: number; w?: number; from?: V3; to?: V3 }

const clamp=(x: number,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a: number,b: number,t: number)=>a+(b-a)*t,ss=(a: number,b: number,x: number)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},ease=(t: number)=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2
const rnd=(a=1,b?: number)=>b===undefined?Math.random()*a:a+Math.random()*(b-a)

const blank=()=>({sc:'glass' as Scene,rim:1,amb:0,E:0,fall:.5,fog:0,exp:1,gold:1,mc:[.045,.180,.255],halo:0,hr:.4,low:1,tr:new Float32Array(24),dim:1,bump:0,fl:0,k:0,head:0,warm:0,fire:0,night:0,camp:0,way:0,pool:0,sip:0,nod:0,wick:[0,0,2],at:[0,0],lean:0,fh:.1})

// the way into the camp: the fire scene sinks, the flame goes to his lantern there, and the camp comes up round it
const LEAVE={sunk:1.4,fly:.2,up:2.1,end:4.6,wait:3}
// how near to catching the ember may come while the next paintings are on their way, and for how long
const CAP=.94,PATIENCE=10
const KEYS=[' ','Enter','ArrowUp','ArrowDown','ArrowRight','w']

export function mount(stage: HTMLElement, opts: OpeningOptions) {
const events=new AbortController(),signal=events.signal
// apart from the hands: these stay through the way out
const lasting=new AbortController()
stage.removeAttribute('style')
stage.className='op'
stage.innerHTML=MARKUP
const $=<T extends Element=HTMLElement>(c: string)=>stage.querySelector('.op-'+c) as unknown as T
const say=$('say'),hint=$('hint'),shade=$('shade'),sheet=$<HTMLFormElement>('sheet'),mind=$<HTMLTextAreaElement>('mind'),bell=$<HTMLButtonElement>('bell'),canvas=$<HTMLCanvasElement>('gl'),breatheFor=$<HTMLButtonElement>('breathe')
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const Sound=createSound(opts.muted)
let muted=opts.muted,answered=false,dead=false,frameId=0,loading=0
let set: Set='wide',art=ART.wide,W=1,H=1,asp=1
let R: Renderer|null=null

/* ---- what is happening ---- */
const S={at:'load' as At,t:0,T:0,E:0,floor:.10,hold:false,near:0,breaths:0,rush:0,sip:-9,bow:-9,idle:0,seen:0,glow:0,breath:0,puff:0,fogged:0,clear:0,until:0,pt:0,fresh:false,scene:null as Scene|null,way0:null as number|null,P0:null as V2|null,capped:false,waited:0,raise:0}
/* on the way out: how long it has been, and how much of the fire scene is left */
const leave={t:0,waited:0,dim:1,from:[0,0],fh:0}
const due: [number,()=>void][]=[];const later=(t: number,f: ()=>void)=>{due.push([t,f])}
const go=(at: At)=>{S.at=at;stage.dataset.at=at;S.t=0;S.idle=0;due.length=0}
let words: HTMLSpanElement[]=[],wordAt=0,wordT=0
function speak(s: string){say.classList.remove('off');say.textContent='';words=s.split(' ').map((w,i)=>{const e=document.createElement('span');e.textContent=(i?' ':'')+w;return e});say.append(...words);wordAt=0;wordT=.1;shade.classList.add('on')}
function hushed(){say.classList.add('off');shade.classList.remove('on')}
function whisper(s: string){if(!s){hint.classList.remove('on');return}if(hint.textContent!==s)hint.textContent=s;hint.classList.add('on')}
function talk(dt: number){if(wordAt>=words.length)return;wordT-=dt;if(wordT<=0){const e=words[wordAt++];e.classList.add('on');wordT=/[.?]$/.test(e.textContent!)?.75:.24}}
const quick=()=>{while(wordAt<words.length)words[wordAt++].classList.add('on')};


/* ---- pictures ---- */
const suf=()=>set==='wide'?'wide':'phone'
const ready=(s: Scene)=>!R||parts(s,set).every(k=>R!.tex[k]&&R!.tex[k].ok)
const glNeed=(r: Renderer,s: Scene)=>parts(s,set).map((n,i)=>r.load(n,!i||/^near|^pass/.test(n)))
const still=(s: Scene)=>picture(parts(s,set)[0]+(s==='fire'?'-s':''))
function want(){const r=R
  if(r)Promise.all(glNeed(r,'glass')).then(()=>Promise.all(glNeed(r,'fire'))).catch(()=>{if(!dead&&R===r)toStill()})
  // without the pictures there is nothing to watch: go straight to the letter
  else still('glass').then(()=>still('fire')).catch(()=>{if(!dead&&(S.at==='load'||S.at==='glass'||S.at==='after')){whisper('');openSheet()}})}

/* ---- camera ---- */
const cam={C:[0,0,0],F:[0,0],Z:1,roll:0,piv:.42,S:[1,1]};
const uv=(p: V2)=>[(p[0]-.5)*art.A,.5-p[1]];
const cover=()=>Math.max(1,asp/art.A);
function lens(){const s=cover()*cam.Z*1.045,mx=Math.max(0,art.A/2-asp/2/s-.012),my=Math.max(0,.5-.5/s-.012);cam.F[0]=clamp(cam.F[0],-mx,mx);cam.F[1]=clamp(cam.F[1],-my,my);cam.S=[2*s/asp,2*s]}
const toNdc=(P: V3): V2=>{const w=P[2]-cam.C[2],x=(P[0]-cam.C[0])/w+cam.C[0]*cam.piv-cam.F[0],y=(P[1]-cam.C[1])/w+cam.C[1]*cam.piv-cam.F[1],c=Math.cos(cam.roll),s=Math.sin(cam.roll);return[(c*x-s*y)*cam.S[0],(s*x+c*y)*cam.S[1]]};
const toWorld=(n: V2,z: number): V3=>{const w=z-cam.C[2],x=n[0]/cam.S[0],y=n[1]/cam.S[1],c=Math.cos(cam.roll),s=Math.sin(cam.roll);return[((c*x+s*y)+cam.F[0]-cam.C[0]*cam.piv)*w+cam.C[0],((-s*x+c*y)+cam.F[1]-cam.C[1]*cam.piv)*w+cam.C[1],z]};
const px=(n: V2)=>[(n[0]*.5+.5)*W,(.5-n[1]*.5)*H];
const zOf={glass:1.72,fire:1.93};
const pt=(s: Scene,p: V2,z: number=zOf[s]): V3=>{const q=uv(p);return[q[0]*z,q[1]*z,z]};

/* ---- small living things ---- */
const bits: Bit[]=[];const ptr={x:0,y:0,sx:0,sy:0,lx:undefined as number|undefined,ly:0,on:false,a:0,touch:false,ui:false};
function bit(o: Partial<Bit>){if(bits.length>300)bits.shift();bits.push(Object.assign({k:0,x:0,y:0,z:2,vx:0,vy:0,vz:0,s:.01,l:6,age:0,a:1,ph:rnd(9)},o))}
function drift(n: number,k: number,z0: number,z1: number){for(let i=0;i<n;i++){const z=rnd(z0,z1)+cam.C[2],w=toWorld([rnd(-1.1,1.1),rnd(-1.1,1.1)],z);bit({k,x:w[0],y:w[1],z,s:k==1?rnd(.018,.05):k==2?rnd(.022,.045):rnd(.004,.012),l:rnd(5,13),age:rnd(4),a:k==1?rnd(.35,.9):k==2?.75:rnd(.15,.45),vx:rnd(-.015,.02),vy:rnd(-.008,.016)})}}
function live(dt: number){for(let i=bits.length-1;i>=0;i--){const b=bits[i];b.age+=dt;if(b.age>b.l){bits.splice(i,1);continue}
  if(b.to){const t=ss(0,1,b.age/b.l);b.x=mix(b.from![0],b.to[0],t)+Math.sin(t*3.1)*b.vx;b.y=mix(b.from![1],b.to[1],t)+Math.sin(t*3.1)*b.vy;b.z=mix(b.from![2],b.to[2],t);continue}
  const d=Math.exp(-(b.drag||0)*dt);b.vx=b.vx*d+Math.sin(S.T*.7+b.ph)*.012*dt*(b.k==2?3:1);b.vy=b.vy*d+(Math.cos(S.T*.9+b.ph*2)*.01-(b.k==2?.004:-.002))*dt;b.vz*=d;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt}}

/* ---- the shot: one light, from the wick to the log ---- */
// when each quiet thing begins, in seconds after the ember takes
const AT={stir:5.4,sink:9.0,dark:11.4,lift:11.8,walk:14.4,pace:.86,steps:4,sit:17.95,seat:19.5,fire:20.2,sip:23.6,one:25.8,two:29.2,three:33.4,gone:36.2,sheet:38.2};
const BEATS=[AT.stir,AT.sink,AT.lift,AT.walk,AT.seat,AT.sip,AT.one,AT.two,AT.three,AT.gone];
let L=blank();
function shot(dt: number){
  const t=S.t,a=S.at,T=S.T,after=a==='after',sat=a==='write'||a==='end'||a==='leaving',tt=after?t:sat?99:-1;
  L=blank();
  const breathe=.5+.5*Math.sin(T*.9),fl=.9+.1*Math.sin(T*7.3)*Math.sin(T*4.1)+.06*Math.sin(T*13);
  ptr.sx+=(ptr.x-ptr.sx)*(1-Math.exp(-dt*2.2));ptr.sy+=(ptr.y-ptr.sy)*(1-Math.exp(-dt*2.2));
  const swayX=ptr.touch||!ptr.on?Math.sin(T*.21)*.7:ptr.sx,swayY=ptr.touch||!ptr.on?Math.sin(T*.17+1)*.5:ptr.sy;
  cam.C=[swayX*.040,swayY*.022,0];cam.F=[0,0];cam.Z=1;cam.roll=Math.sin(T*.13)*.003;cam.piv=.52;
  if(tt<AT.dark){
    L.sc='glass';const c=ss(0,3.2,tt),e=after?mix(Math.min(S.E,1.06),.30,c):S.E,k=after?1-.42*ease(clamp(tt/9.5)):ease(clamp(e)),q=uv(art.glass.mid),w=uv(art.glass.wick);
    const eyes=ss(1.2,8.5,S.seen),D=1-ss(AT.sink,AT.dark-.1,tt);
    cam.Z=1.02+.02*eyes+.36*k;cam.F=[mix(q[0]*.35,w[0],k*.8),mix(q[1]*.35,w[1]+.05,k*.8)];cam.C[2]=.16*k;
    const em=ss(.4,3.2,S.seen),nr=S.near*(1-c);
    L.amb=(.03+.40*eyes)*(1-.55*k)*D;L.E=(em*(.10+.07*breathe*(1-c)+.22*nr)+1.75*e*e+.35*e+.30*c)*(after?mix(fl,.96+.04*Math.sin(T*3.1)*Math.sin(T*1.7),c):fl)*D;L.fall=.26+.62*e;L.fog=.35;L.halo=(.13*em+.10*nr+.62*e)*fl*mix(1,.62,c);L.hr=.13+.34*e;L.exp=1.05;
    L.low=.5*eyes*D;L.wick=pt('glass',art.glass.wick);L.dim=D;L.k=D;
    L.fl=after?ss(.3,2.0,tt):0;
    if(tt>AT.stir&&tt<AT.sink){const b=(tt-AT.stir)/3.3;L.bump=.044*(b<.42?ss(0,.42,b):1-ss(.46,1,b))}
  }else{
    L.sc='fire';cam.C=[swayX*.016,swayY*.009,0];cam.roll*=.5;
    const s=tt-AT.fire,g=S.glow=S.glow+((wordAt<words.length?1:0)-S.glow)*(1-Math.exp(-dt*3));
    cam.Z=1+.05*ss(-1,18,sat?18:s);cam.F=[0,0];
    L.head=.30*ss(AT.seat-.3,AT.seat+2.2,tt)+.70*ss(.6,4.4,s);L.warm=ss(.4,3.2,s)*(1+.18*g);
    L.fire=ss(0,1.8,s);L.night=.30*ss(AT.walk-.6,AT.seat,tt)+.70*ss(-.4,5,s);L.camp=ss(AT.seat+.2,AT.fire+2.6,tt);L.way=ss(AT.lift+1.5,AT.walk+.5,tt)*(1-ss(AT.sit+.3,AT.seat+.3,tt));L.pool=ss(.2,6,s)*(.985+.015*Math.sin(T*2.1));
    L.fl=1;L.low=0;L.halo=(.30-.12*ss(.5,4,s)+.05*g)*fl;L.hr=mix(.20,.12,ss(.5,4,s));L.dim=ss(1,3,s);
    const p=(T-S.sip)/2.9,b=(T-S.bow)/3.4;L.sip=p>0&&p<1?ss(0,.34,p)*(1-ss(.60,1,p)):0;L.nod=-.055*(1-ss(0,2.5,s-2.4)*.45)+.11*L.sip-(b>0&&b<1?.27*Math.sin(b*3.1416)**2:0);
  }
  if(L.sc==='fire'){const A=art.fire,k=uv(A.wick),n=uv(A.neck),c=Math.cos(L.nod),v=Math.sin(L.nod),x=k[0]-n[0],y=k[1]-n[1],z=zOf.fire;L.wick=[(c*x-v*y+n[0])*z,(v*x+c*y+n[1])*z,z]}
  if(!R){cam.C=[0,0,0];cam.F=[0,0];cam.Z=1/1.045;cam.roll=0}
  // a screen on its side: the camp is lifted clear of the letter
  S.raise+=((H<=480&&L.sc==='fire'&&sat?1:0)-S.raise)*(1-Math.exp(-dt*1.6))
  if(L.sc==='fire')cam.F=[0,-.6*S.raise*Math.max(0,.5-.5/(cover()*cam.Z*1.045)-.012)]
  lens();
  // the little flame itself
  const on=toNdc(L.wick);let p=on,lean=Math.sin(T*.9)*.10,h=art.fh*2*(L.sc==='glass'?cam.Z*1.05:1);
  if(L.sc==='glass')S.P0=on;
  else h=art.fh*(set==='wide'?1.55:1.15);
  if(L.sc==='fire'&&tt<AT.seat+.2){const A=S.P0||[.1,-.1],up=on[1]+(set==='wide'?.20:.115),l=ease(clamp((tt-AT.lift)/2.5)),st=clamp((tt-AT.walk)/AT.pace,0,AT.steps),n=Math.min(AT.steps-1,Math.floor(st)),f=st-n,w=(n+ss(.08,.92,f))/AT.steps,go=st>0&&st<AT.steps?1:0,d=ease(clamp((tt-AT.sit)/1.45));
    const far=set==='wide'?0:.06;
    p=[mix(A[0],on[0],w)+Math.sin(l*3.1416)*.022-(1-w)*l*.02,mix(mix(A[1],Math.max(A[1]+(set==='wide'?.30:.19),up),l),up+far*(1-w),w)-(up-on[1])*d+go*.017*Math.sin(f*6.283-.9)+Math.sin(T*1.1)*.004*l];
    lean+=go*Math.sin(f*3.1416)*.55*(A[0]>on[0]?1:-1)-Math.sin(l*3.1416)*.10;h=mix(art.fh*2*1.28,art.fh*(set==='wide'?1.55:1.15),w);
    if(reduced){p=tt<AT.walk?A:on;L.fl=tt<AT.walk?1-ss(AT.lift,AT.walk,tt):ss(AT.walk,AT.sit,tt);L.halo*=L.fl;h=art.fh*2}}
  L.at=p;L.lean=lean;L.fh=h*(.97+.03*Math.sin(T*5.1)*Math.sin(T*2.3));
  if(L.sc!==S.scene){S.way0=null;bits.length=0;S.scene=L.sc;S.fresh=true}
}
function sceneU(R: Renderer,sc: Scene,over: Values): Values{
  const n=sc+'-'+suf(),A=art[sc] as Partial<FireArt>,w=L.wick,fl=new Float32Array(8);if(sc==='fire'){fl.set(A.own!,0);fl.set(A.hot!,4)}
  const box=(b: number[])=>[...uv(b),b[2]*art.A,b[3]];
  return Object.assign({uC:cam.C,uF:cam.F,uS:cam.S,uRoll:cam.roll,uPiv:cam.piv,uD:R.tex[n+'-d'].t,uA:art.A,uT:S.T,uSway:sc==='fire'?0:1,uNod:A.head?box(A.head):[9,9,.01,.01],uNodA:L.nod||0,uNodP:A.neck?uv(A.neck):[0,0],
   uBump:box(art.heap),uBumpA:L.bump,uCup:A.cup?box(A.cup):[9,9,.01,.01],uCupD:sc==='fire'?[-.010*L.sip*(set==='wide'?1:.6),.021*L.sip*(set==='wide'?1:.55)]:[0,0],
   uHead:L.head,uFire:L.fire,uPool:L.pool,uNight:L.night*L.camp,uVeil:1-Math.min(1,L.fire*1.4),uReach:set==='wide'?1:.62,uWarmth:L.warm,uW:A.wick,uB:A.fire||[0,0],
   uAmb:L.amb,uE:L.E,uFall:L.fall,uR:0,uFog:L.fog,uMix:1,uMixR:0,uGlass:sc==='glass'?1:0,uBr:S.fogged,uClear:S.clear,uGold:L.gold,uExp:L.exp,uRim:L.rim,uDof:0,uCz:cam.C[2],uL:w,uRes:[R.c.width,R.c.height],uMixC:[.5,.5],uFl:fl,uTr:L.tr,uQ:art.glass.q.flat(),uFogC:[.075,.165,.20]},over)}
function paint(R: Renderer){
  const g=R.g,sc=L.sc;g.viewport(0,0,R.c.width,R.c.height);g.clearColor(0,0,0,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  if(!ready(sc))return;
  const n=sc+'-'+suf(),q=R.G[set],as=W/H;
  g.enable(g.DEPTH_TEST);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
  if(sc==='glass'){if(L.k>0){R.uniforms(R.P.scene,sceneU(R,sc,{uBack:1,uI:R.tex[n+'-b'].t}));R.mesh(q[1]);g.clear(g.DEPTH_BUFFER_BIT);R.uniforms(R.P.scene,sceneU(R,sc,{uBack:0,uI:R.tex[n].t}));R.mesh(q[0])}}
  g.disable(g.DEPTH_TEST);
  const F=sc==='fire'?toNdc(pt('fire',art.fire.fire)):[0,0],hz=cam.S[1]/2*(.5-(set==='wide'?.365:.462))-cam.F[1]*cam.S[1]/2,air=(front: number)=>{R.uniforms(R.P.night,{uRes:[R.c.width,R.c.height],uT:S.T,uAsp:as,uK:L.night,uLp:L.at,uFp:F,uLa:1-.55*L.fire,uFi:L.fire*(.4+.6*L.pool),uFront:front,uHor:hz,uSc:set==='wide'?1:.62,uOff:[-cam.C[0]*.6,-cam.C[1]*.6]});R.mesh(R.G.one)};
  if(sc==='fire'){air(0);if(L.head>0||L.camp>0){g.enable(g.DEPTH_TEST);R.uniforms(R.P.camp,sceneU(R,sc,{uBack:0,uI:R.tex[n].t}));R.mesh(q[0]);g.disable(g.DEPTH_TEST)}air(1);
    if(L.way>.003){const X=L.at[0]*as/2,Y=L.at[1]/2,w=set==='wide'?2.5:1.75,h=w*318/1216;if(S.way0==null)S.way0=X;const o=(X-S.way0)*-1.15;
      R.uniforms(R.P.pass,{uI:R.tex.pass.t,uQ4:[S.way0+o+(set==='wide'?-.10:-.16),(set==='wide'?-.47:-.33)+h*.10,w,h],uRot:0,uFlip:1,uAsp:as,uK:L.way,uT:S.T,uLf:[X,Math.min(Y-.24,set==='wide'?-.18:-.10)]});R.mesh(R.G.one)}}
  const hn=sc==='glass'?[L.at[0],L.at[1]]:[L.at[0],L.at[1]+L.fh*.35];
  R.uniforms(R.P.air,{uRes:[R.c.width,R.c.height],uT:S.T,uMist:0,uZoom:1,uAsp:as,uHalo:[hn[0],hn[1],L.hr*cam.Z*cover(),0],uHaloC:sc==='glass'?[1,.70,.22,L.halo*.62]:[1,.72,.32,L.halo*.62],uMc:L.mc,uCur:[L.low,0,0,0]});R.mesh(R.G.one);
  if(leave.dim<1){g.blendFunc(g.ZERO,g.CONSTANT_COLOR);g.blendColor(leave.dim,leave.dim,leave.dim,1);R.uniforms(R.P.air,{uRes:[1,1],uAsp:1});R.mesh(R.G.one);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)}
  if(L.fl>.004){R.uniforms(R.P.flame,{uAt:L.at,uSz:[L.fh*.62/as,L.fh],uLean:L.lean,uT:S.T,uOn:L.fl});R.mesh(R.G.one)}
  if(sc==='fire'&&leave.dim>0){const K=ss(.15,.9,L.night),lx=cam.C[0],ly=cam.C[1],lf=[F[0]*as/2,F[1]/2],T=S.T;
    const near: [string,number,number,number,number,number,number][]=set==='wide'?[['near-a',-.70,.36,.62,.0,1,2.2],['near-c',.725,.33,.52,.04,1,2.2]]:[['near-a',-.185,.40,.36,.0,1,2.0],['near-c',.205,.31,.30,.05,1,2.0]];
    near.forEach((e,i)=>{const t=R.tex[e[0]],h=e[3],x=e[1]*(set==='wide'?as/1.6:as/.462);R.uniforms(R.P.leaf,{uI:t.t,uQ4:[x-lx*2.6,e[2]-ly*2.6,h*t.w/t.h,h],uRot:e[4]+Math.sin(T*(.42+i*.07)+i*2)*.018,uFlip:e[5],uAsp:as,uK:K*.96*leave.dim,uLit:L.fire*(.35+.65*L.pool)*(.94+.06*Math.sin(T*5.3)*Math.sin(T*3.1)),uLf:lf,uBlur:e[6]});R.mesh(R.G.one)})}
  const d=R.da;let m=0;for(const b of bits){if(m>=318)break;const i=m*8,f=ss(0,.9,b.age)*(1-ss(b.l*.65,b.l,b.age));d[i]=b.x;d[i+1]=b.y;d[i+2]=b.z;d[i+3]=b.s;d[i+4]=b.k;d[i+5]=(b.to?ss(0,.05,b.age)*(1-ss(b.l*.85,b.l,b.age)):f)*b.a*L.dim*leave.dim;d[i+6]=Math.sin(b.ph+S.T*.4)*.6;d[i+7]=b.w||.4;m++}
  if(ptr.a>.01){const w=toWorld([ptr.lx??0,ptr.ly],cam.C[2]+1);const i=m*8;d[i]=w[0];d[i+1]=w[1];d[i+2]=w[2];d[i+3]=.030/cam.Z/cover();d[i+4]=1;d[i+5]=ptr.a*L.dim*leave.dim*(.8+.15*Math.sin(S.T*3));m++}
  if(m){g.bindBuffer(g.ARRAY_BUFFER,R.db);g.bufferSubData(g.ARRAY_BUFFER,0,d,0,m*8);
  R.uniforms(R.P.dot,{uC:cam.C,uF:cam.F,uS:cam.S,uRoll:cam.roll,uPiv:cam.piv,uH:R.c.height*.5});g.bindVertexArray(R.dv);g.drawArrays(g.POINTS,0,m)}
}

/* ---- without the canvas ---- */
let stillAt=''
function toStill(){R=null;canvas.hidden=true;$('still').hidden=false;stage.classList.remove('live');stillAt='';want()}
function paintStill(){
  const sc=L.sc,top=$<HTMLImageElement>('s0')
  const key=sc+set+W+'x'+H;if(key!==stillAt){stillAt=key;top.classList.remove('on');top.src=url(parts(sc,set)[0]+(sc==='fire'?'-s':''));requestAnimationFrame(()=>top.classList.add('on'))}
  const ih=cam.S[1]/2*H,iw=ih*art.A;top.style.cssText=`width:${iw}px;height:${ih}px;left:${W/2-iw/2-cam.F[0]*ih}px;top:${H/2-ih/2+cam.F[1]*ih}px`
  const br=sc==='glass'?clamp(L.amb*1.5+(S.at==='after'?.30*L.k:S.E*.55),0,1.05):.10*L.head+.92*L.pool;top.style.filter=`brightness(${(br*leave.dim).toFixed(3)})`
  const p=px(L.at),g=$('glow'),w=$('wick');g.style.left=w.style.left=p[0]+'px';g.style.top=w.style.top=p[1]+'px';g.style.opacity=String(leave.dim*clamp(sc==='glass'?.12+.2*S.near+(S.at==='after'?.3*L.k+.1:.8*S.E):.10+L.halo*.5)*(reduced?L.fl+L.head*.5:1));w.style.opacity=String(clamp(L.fl));w.style.transformOrigin='50% 95%';w.style.transform=`scale(${(sc==='fire'?L.fh*H/2/30:1).toFixed(2)}) rotate(${(L.lean*14).toFixed(1)}deg)`
}

/* ---- the story ---- */
function catchFire(){if(!ready('fire'))return;whisper('');Sound.breathe(false);go('after');breatheFor.hidden=true;S.hold=false;S.rush=0
  later(.15,Sound.flame)
  later(3.6,()=>{const d=art.drop,a=pt('glass',[d[0],d[1]],1.6),b=pt('glass',[d[0],d[2]],1.6);bit({k:0,from:a,to:b,s:.022,l:.62,a:1.6});later(4.2,Sound.drip)})
  later(AT.stir,Sound.sigh);later(AT.lift-.3,()=>Sound.rustle(.26));later(AT.lift+.7,()=>Sound.creak(.05));later(AT.lift+1.6,()=>Sound.rustle(.12))
  for(let i=1;i<=AT.steps;i++)later(AT.walk+AT.pace*(i-.12),Sound.step)
  later(AT.sit+.35,()=>Sound.creak(.035));later(AT.sit+.7,()=>Sound.rustle(.14));later(AT.fire,Sound.fire)
  later(AT.sip,()=>{S.sip=S.T});later(AT.sip+1.15,Sound.sip)
  later(AT.one,()=>speak('Hm. Company.'));later(AT.two-1.3,hushed);later(AT.two,()=>speak('Kettle\u2019s on.'));later(AT.two+2.2,hushed)
  later(AT.three,()=>speak('Something on your mind?'));later(AT.gone,hushed);later(AT.sheet,openSheet)}
function openSheet(){go('write');breatheFor.hidden=true;sheet.hidden=false;bell.hidden=false;Sound.paper();void sheet.offsetWidth;sheet.classList.add('on');later(2.2,()=>{if(!ptr.touch)mind.focus({preventScroll:true})});opts.onParchment()}
function tell(e: Event){e.preventDefault();const text=mind.value.trim();if(S.at!=='write'||!text)return;mind.blur();mind.readOnly=true
  sheet.classList.add('gone');sheet.classList.remove('has');Sound.paper();go('end');later(1.9,()=>{sheet.hidden=true;S.bow=S.T});later(3.6,()=>speak('Good. That is one of us lighter.'));later(4.5,()=>Sound.level('theme',.11,16))
  opts.onSend(text)}
function goOn(){hushed();go('leaving');events.abort();stage.classList.add('leaving');stage.classList.remove('live');leave.from=[L.at[0],L.at[1]];leave.fh=L.fh;const where=Sound.positions();Sound.fadeOut(LEAVE.end);opts.onHandover(where)}
/* The flame crosses to his lantern while the fire scene sinks; then the dark opens round it onto the camp. */
function leaving(dt: number){
  leave.t+=dt
  if(leave.t>LEAVE.up&&leave.waited<LEAVE.wait&&!opts.campReady()){leave.waited+=dt;leave.t=LEAVE.up}
  leave.dim=1-ss(0,LEAVE.sunk,leave.t)
  // the glass he wears goes dark as the flame leaves it
  const gone=ss(0,.45,leave.t);L.warm*=1-gone;L.head*=1-.85*gone
  const to=opts.target()
  if(to&&!reduced){
    // up out of the lantern, over, and down into the other one: never across his cup
    const a=leave.from,n=[to.x/W*2-1,1-to.y/H*2],m=ease(clamp((leave.t-LEAVE.fly)/(LEAVE.up-LEAVE.fly))),k=1-m
    const along=(p0: number,p1: number,p2: number,p3: number)=>k*k*k*p0+3*k*k*m*p1+3*k*m*m*p2+m*m*m*p3
    L.at=[along(a[0],a[0],n[0],n[0]),along(a[1],a[1]+.38,n[1]+.45,n[1])];L.fh=mix(leave.fh,to.h/H*2,m);L.lean*=k}
  else L.at=leave.from
  L.halo*=leave.dim
  // the camp rises: his fire's glow first, the far land last
  const out=clamp((leave.t-LEAVE.up)/(LEAVE.end-LEAVE.up)),at=px(L.at),far=Math.hypot(W,H)
  const dark=(from: number,till: number)=>`rgba(0,0,0,${(1-ss(from,till,out)).toFixed(3)})`
  if(reduced)stage.style.opacity=String(1-ss(0,1,out))
  else if(out>0)stage.style.maskImage=`radial-gradient(circle at ${at[0]}px ${at[1]}px,${dark(0,.45)} 30px,${dark(.18,.72)} ${far*.22}px,${dark(.45,1)} ${far*.55}px)`
  bell.style.opacity=say.style.opacity=String(leave.dim)
}

// the letter grows upward with what is written, a few lines, fewer on a low screen, and then scrolls
function grow(){
  if(sheet.hidden)return
  sheet.style.height=mind.style.height=''
  const line=26,base=mind.offsetHeight/line,rest=sheet.offsetHeight,seen=window.visualViewport?.height??H
  const most=Math.round(H<=480?clamp(Math.floor((seen-270)/line)+1,base,3):clamp(Math.floor(seen*.4/line),base,set==='wide'?6:5))
  const lines=clamp(Math.round(mind.scrollHeight/line),base,most)
  mind.style.height=lines*line+'px';sheet.style.height=rest+(lines-base)*line+'px'
  if(mind.selectionEnd===mind.value.length)mind.scrollTop=mind.scrollHeight
  more()
}
// whether there is writing above or below what the letter shows
function more(){mind.classList.toggle('up',mind.scrollTop>2);mind.classList.toggle('down',mind.scrollHeight-mind.clientHeight-mind.scrollTop>2)}
function place(){const v=window.visualViewport;if(!sheet.hidden){const kb=v?H-(v.height+v.offsetTop):0;sheet.style.bottom=kb>90?(kb+10)+'px':''}}

let last=0,slow=0,fine=1 // a tired machine gets a softer picture, not a stuttering one
function tune(ms: number){if(!R||ms>400||S.at==='load')return;slow=slow*.96+(ms>27?1:0)*.04;if(slow>.75&&fine>.5&&S.T>1.5){fine=fine>.8?.72:.5;slow=0;size()}}
function frame(now: number){
  frameId=requestAnimationFrame(frame)
  tune(now-last);const dt=Math.min(.25,(now-last)/1000||.016);last=now;S.rush+=((S.at==='after'&&S.t<S.until?1:0)-S.rush)*(1-Math.exp(-dt*4));S.t+=dt*(1+2.6*S.rush);S.T+=dt;S.idle+=dt
  // pictures that never come are not waited for
  if(S.at==='load'){if(ready('glass'))go('glass');else if(R&&(loading+=dt)>10)toStill();return}
  for(let i=0;i<due.length;i++)if(due[i][0]<=S.t){const f=due[i][1];due.splice(i--,1);f();if(S.t<dt)break}
  if(S.at==='glass'){
    S.seen+=dt
    const w=px(toNdc(pt('glass',art.glass.wick)));const dd=ptr.on?Math.hypot(ptr.x*W/2+W/2-w[0],H/2-ptr.y*H/2-w[1])/Math.min(W,H):1
    S.near+=((ptr.on?ss(.55,.03,dd):0)-S.near)*(1-Math.exp(-dt*5))
    if(S.hold){S.breath+=dt;S.E+=dt*(.19+.11*Math.min(2,S.breaths)+.10*ss(.3,1.6,S.breath));S.floor=Math.max(S.floor,Math.min(.62,S.E*.62));S.idle=0;whisper('');Sound.breathe(true,S.E)}
    else{S.breath=0;S.E+=(Math.min(S.floor,S.E)-S.E)*(1-Math.exp(-dt*.75))}
    if(S.puff>0){const u=Math.min(S.puff,dt*.42);S.puff-=u;S.E+=u;S.floor=Math.max(S.floor,Math.min(.62,S.E*.62));if(S.puff<=0&&!S.hold)Sound.breathe(false)}
    const b=S.hold||S.puff>0;S.fogged+=((b?1:0)-S.fogged)*(1-Math.exp(-dt*(b?1.9:.55)));S.clear=ss(.45,1.05,S.E)*.34
    if(!b&&S.idle>7.5&&S.idle<14)whisper('Still warm.');else if(!b&&S.idle>=15.5)whisper(S.breaths?'Again. Hold, and breathe on it.':'Hold, and breathe on it.');else if(!b&&S.idle>=14&&S.idle<15.5)whisper('')
    // the breath is not let past catching until there is a fire to go to, and that is not waited for long
    if(!ready('fire')){if(S.E>CAP){S.E=CAP;S.capped=true}if(S.capped&&(S.waited+=dt)>PATIENCE)toStill()}
    else if(S.capped)S.E=1
    if(S.E>=1)catchFire()
  }
  if(S.at==='after')S.fogged*=Math.exp(-dt*1.3)
  if(S.at==='end'&&handoverDue(S.t,answered))goOn()
  talk(dt);shot(dt)
  if(S.at==='leaving')leaving(dt)
  if(S.fresh){S.fresh=false;if(L.sc==='glass')drift(26,0,1.2,3.5)}
  if(R&&L.fire>.9&&Math.random()<dt*1.3){const f=pt('fire',art.fire.hot,1.85);bit({k:1,x:f[0]+rnd(-.05,.05),y:f[1]+rnd(0,.05),z:1.85,vx:rnd(-.02,.03),vy:rnd(.09,.18),s:rnd(.006,.011),l:rnd(1.2,2.4),a:.6})}
  if(ready('fire'))Sound.feed()
  live(dt)
  ptr.ly=ptr.lx===undefined?ptr.y:ptr.ly+(ptr.y-ptr.ly)*(1-Math.exp(-dt*16));ptr.lx=ptr.lx===undefined?ptr.x:ptr.lx+(ptr.x-ptr.lx)*(1-Math.exp(-dt*16));ptr.a+=((ptr.on&&!ptr.touch&&!ptr.ui?.85:0)-ptr.a)*(1-Math.exp(-dt*5))
  if(R)paint(R);else paintStill()
  place()
  if(leave.t>=LEAVE.end){cancelAnimationFrame(frameId);opts.onDone()}
}

/* ---- hands ---- */
const hear=()=>Sound.start(ready('fire'))
function press(){S.idle=0;hear();if(S.at==='glass'){S.hold=true;S.pt=S.T}else if(S.at==='after'){if(wordAt<words.length)quick();else S.until=BEATS.find(b=>b>S.t+.4)||0}}
function release(){if(!S.hold)return;S.hold=false;const short=S.T-S.pt<.32
  if(S.at==='glass'){S.breaths++;if(short)S.puff=.24+.05*Math.min(3,S.breaths);else Sound.breathe(false)}
}
const isUi=(e: Event)=>!!(e.target as Element).closest?.('form,button')
const at=(e: PointerEvent)=>{ptr.x=e.clientX/W*2-1;ptr.y=1-e.clientY/H*2;ptr.on=true;ptr.touch=e.pointerType==='touch';ptr.ui=isUi(e);const u=ptr.touch;if(stage.classList.contains('live')===(u||ptr.ui))stage.classList.toggle('live',!!R&&!u&&!ptr.ui)}
stage.addEventListener('pointerdown',e=>{at(e);if(e.button)return;if(isUi(e)){hear();return}press()},{signal})
addEventListener('pointermove',at,{signal})
addEventListener('pointerup',()=>{release();if(ptr.touch)ptr.on=false},{signal})
addEventListener('pointercancel',()=>{S.pt=-9;release();ptr.on=false},{signal})
document.addEventListener('pointerleave',()=>{ptr.on=false},{signal})
addEventListener('blur',()=>{if(S.hold){S.pt=-9;release()}},{signal})
stage.addEventListener('contextmenu',e=>{if(!isUi(e))e.preventDefault()},{signal})
addEventListener('keydown',e=>{if((e.target as Element).matches?.('input,textarea,button'))return;if(!KEYS.includes(e.key)||e.metaKey||e.ctrlKey)return;e.preventDefault();if(!e.repeat&&!S.hold)press()},{signal})
addEventListener('keyup',e=>{if(KEYS.includes(e.key))release()},{signal})
// a click with no pointer behind it: a keyboard or a screen reader
breatheFor.addEventListener('click',e=>{if(e.detail)return;press();S.pt=S.T;release()},{signal})
sheet.addEventListener('submit',tell,{signal:lasting.signal})
mind.addEventListener('input',()=>{sheet.classList.toggle('has',!!mind.value.trim());grow()},{signal})
mind.addEventListener('scroll',more,{signal})
window.visualViewport?.addEventListener('resize',grow,{signal})
mind.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();sheet.requestSubmit()}},{signal})
function showBell(){bell.setAttribute('aria-pressed',String(muted));bell.setAttribute('aria-label',muted?'Let the forest be heard':'Quiet the forest')}
bell.addEventListener('click',()=>{muted=!muted;showBell();hear();Sound.mute(muted);opts.onBell(!muted)},{signal})
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!dead)toStill()},{signal:lasting.signal})

function size(){W=innerWidth;H=stage.clientHeight||innerHeight;asp=W/H;const s: Set=asp<.82?'tall':'wide';const ch=s!==set;set=s;art=ART[s];if(R){const d=Math.min(devicePixelRatio||1,1.5)*fine;R.c.width=Math.round(W*d);R.c.height=Math.round(H*d)}if(ch){want();S.scene=null}grow()}
addEventListener('resize',size,{signal:lasting.signal})
for(const e of[document,stage])e.addEventListener('scroll',()=>{scrollTo(0,0);stage.scrollTop=stage.scrollLeft=0},{passive:true,signal:lasting.signal})

showBell()
try{R=reduced?null:build(canvas)}catch(e){console.warn(e);R=null}
stage.dataset.at=S.at
size();if(!R)toStill();else{stage.classList.add('live');want()}
frameId=requestAnimationFrame(frame)

return {
  answered(){answered=true},
  destroy(){
    dead=true;cancelAnimationFrame(frameId);events.abort();lasting.abort();Sound.destroy()
    R?.g.getExtension('WEBGL_lose_context')?.loseContext()
    forget()
    stage.innerHTML='';stage.className=''
  },
}
}
