/* Everything you hear. Three recordings, and breath, flame and footsteps made from noise. */
const Sound=(()=>{
  let ac,out,noise,muted=false,br=null;const loops={};
  const files={crickets:'audio/crickets.mp3',fire:'audio/campfire.mp3',theme:'audio/forest-theme.mp3'};
  function start(){
    if(ac){if(ac.state==='suspended')ac.resume();return}
    const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
    ac=new A();out=ac.createGain();out.gain.value=muted?0:1;out.connect(ac.destination);
    const n=ac.sampleRate*3,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);
    let a=0,c=0,e=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;a=.997*a+w*.03;c=.96*c+w*.12;e=.7*e+w*.2;d[i]=(a+c+e)*.42}
    noise=b;
    for(const k in files){const el=new Audio(files[k]);el.loop=true;el.preload='auto';const g=ac.createGain();g.gain.value=0;
      try{ac.createMediaElementSource(el).connect(g);g.connect(out)}catch(_){ }
      loops[k]={el,g}}
    // the finger is down now: let every recording begin in silence, so none is refused later
    for(const k in loops){const l=loops[k];l.el.play().then(()=>{if(k!=='crickets'&&l.g.gain.value<.001){l.el.pause();l.el.currentTime=0}}).catch(()=>{})}
    level('crickets',.5,4);
    ac.resume();
  }
  function level(k,v,s=2){const l=loops[k];if(!l)return;const t=ac.currentTime;
    if(v>0&&l.el.paused)l.el.play().catch(()=>{});
    l.g.gain.cancelScheduledValues(t);l.g.gain.setTargetAtTime(v,t,s/3);
  }
  function src(rate=1){const s=ac.createBufferSource();s.buffer=noise;s.loop=true;s.playbackRate.value=rate;s.start(0,Math.random()*2.5);return s}
  function breathe(on,x=0){
    if(!ac)return;const t=ac.currentTime;
    if(on&&!br){const s=src(1),f=ac.createBiquadFilter(),h=ac.createBiquadFilter(),g=ac.createGain();f.type='bandpass';f.frequency.value=420;f.Q.value=.7;h.type='lowpass';h.frequency.value=1500;g.gain.value=0;s.connect(f).connect(h).connect(g).connect(out);g.gain.setTargetAtTime(.55,t,.35);f.frequency.setTargetAtTime(880,t,1.4);br={s,f,g}}
    else if(on&&br)br.g.gain.setTargetAtTime(.42+.2*x,t,.5);
    else if(!on&&br){const b=br;br=null;b.g.gain.cancelScheduledValues(t);b.g.gain.setTargetAtTime(0,t,.22);b.f.frequency.setTargetAtTime(300,t,.3);b.s.stop(t+1.6)}
  }
  function puff(dur,f0,f1,v,type='lowpass',when=0,q=.6){if(!ac)return;const t=ac.currentTime+when,s=src(.8+Math.random()*.4),f=ac.createBiquadFilter(),g=ac.createGain();f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.05,dur*.25));g.gain.exponentialRampToValueAtTime(.0008,t+dur);s.connect(f).connect(g).connect(out);s.stop(t+dur+.1)}
  function hush(){level('crickets',.0,.5)}
  function flame(){if(!ac)return;const t=ac.currentTime;
    puff(1.7,180,1500,1.1);puff(2.8,900,160,.55,'lowpass',.12);
    const o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(74,t);o.frequency.exponentialRampToValueAtTime(41,t+1.1);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.32,t+.09);g.gain.exponentialRampToValueAtTime(.001,t+1.5);o.connect(g).connect(out);o.start(t);o.stop(t+1.6);
    for(let i=0;i<13;i++)puff(.05+Math.random()*.05,1900+Math.random()*1800,900,.1+Math.random()*.16,'bandpass',.35+Math.random()*2.6,1.4);
    level('crickets',.38,5);level('fire',.12,3)}
  function step(){puff(.2,240,70,1.1);puff(.17,1500+Math.random()*500,520,.17,'bandpass',.045,.8);if(Math.random()<.6)puff(.1,2600,1300,.09,'bandpass',.1,.9)}
  function rustle(){puff(1.5,500,2300,.22,'bandpass',0,.5)}
  function spark(){puff(.13,2400,1300,.06,'bandpass',0,1)}
  function mute(m){muted=m;if(ac)out.gain.setTargetAtTime(m?0:1,ac.currentTime,.12)}
  document.addEventListener('visibilitychange',()=>{if(ac)document.hidden?ac.suspend():ac.resume()});
  return{start,level,breathe,flame,step,rustle,spark,mute,hush,on:()=>!!ac}
})();
