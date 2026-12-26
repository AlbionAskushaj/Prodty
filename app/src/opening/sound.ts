/* Everything you hear. The app's three recordings, and breath, flame and footsteps made from noise. */
export type Loop = 'crickets' | 'fire' | 'theme'
const FILES: Record<Loop, string> = { crickets: 'audio/crickets.mp3', fire: 'audio/campfire.mp3', theme: 'audio/forest-theme.mp3' }

/** A moment of nothing, to let a recording be started by a finger before its own file is asked for. */
function silence(): string {
  const samples = 800
  const text = (s: string) => [...s].map((c) => c.charCodeAt(0))
  const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255]
  const bytes = [...text('RIFF'), ...u32(36 + samples), ...text('WAVEfmt '), ...u32(16), 1, 0, 1, 0, ...u32(8000), ...u32(8000), 1, 0, 8, 0, ...text('data'), ...u32(samples), ...Array<number>(samples).fill(128)]
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`
}

export function createSound(startMuted: boolean) {
  let ac: AudioContext | null = null
  let out: GainNode
  let noise: AudioBuffer
  let muted = startMuted
  let closed = false
  /** The real files have been asked for. */
  let fed = false
  let br: { s: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null = null
  const wanted: Partial<Record<Loop, boolean>> = {}
  const loops: Partial<Record<Loop, { el: HTMLAudioElement; g: GainNode }>> = {}
  const visibility = () => {
    if (ac && !closed) void (document.hidden ? ac.suspend() : ac.resume())
  }
  document.addEventListener('visibilitychange', visibility)

  /** `now` is false while the pictures are still on their way: the recordings wait for them. */
  function start(now: boolean) {
    if (closed) return
    if (ac) {
      if (ac.state === 'suspended') void ac.resume()
      return
    }
    if (typeof AudioContext !== 'function') return
    const a = (ac = new AudioContext())
    out = a.createGain()
    out.gain.value = muted ? 0 : 1
    out.connect(a.destination)
    const n = a.sampleRate * 3
    noise = a.createBuffer(1, n, a.sampleRate)
    const d = noise.getChannelData(0)
    let x = 0, c = 0, e = 0
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1
      x = 0.997 * x + w * 0.03
      c = 0.96 * c + w * 0.12
      e = 0.7 * e + w * 0.2
      d[i] = (x + c + e) * 0.42
    }
    for (const k of Object.keys(FILES) as Loop[]) {
      const el = new Audio(now ? FILES[k] : silence())
      el.loop = true
      el.preload = 'auto'
      const g = a.createGain()
      g.gain.value = 0
      try {
        a.createMediaElementSource(el).connect(g)
      } catch {
        continue // Unrouted it would play at full, so it stays silent.
      }
      g.connect(out)
      loops[k] = { el, g }
    }
    // The finger is down now: let every recording begin in silence, so none is refused later.
    for (const k of Object.keys(loops) as Loop[]) {
      const l = loops[k]!
      l.el.play().then(() => {
        if (k !== 'crickets' && l.g.gain.value < 0.001) {
          l.el.pause()
          l.el.currentTime = 0
        }
      }).catch(() => {})
    }
    fed = now
    level('crickets', 0.5, 4)
    void a.resume()
  }
  function feed() {
    if (fed || !ac || closed) return
    fed = true
    for (const k of Object.keys(loops) as Loop[]) {
      const l = loops[k]!
      l.el.src = FILES[k]
      if (wanted[k]) l.el.play().catch(() => {})
    }
  }
  function level(k: Loop, v: number, s = 2) {
    const l = loops[k]
    if (!l || !ac) return
    wanted[k] = v > 0
    const t = ac.currentTime
    if (v > 0 && l.el.paused) l.el.play().catch(() => {})
    l.g.gain.cancelScheduledValues(t)
    l.g.gain.setTargetAtTime(v, t, s / 3)
  }
  function src(rate=1){const s=ac!.createBufferSource();s.buffer=noise;s.loop=true;s.playbackRate.value=rate;s.start(0,Math.random()*2.5);return s}
  function breathe(on: boolean,x=0){
    if(!ac)return;const t=ac.currentTime;
    if(on&&!br){const s=src(1),f=ac.createBiquadFilter(),h=ac.createBiquadFilter(),g=ac.createGain();f.type='bandpass';f.frequency.value=420;f.Q.value=.7;h.type='lowpass';h.frequency.value=1500;g.gain.value=0;s.connect(f).connect(h).connect(g).connect(out);g.gain.setTargetAtTime(.55,t,.35);f.frequency.setTargetAtTime(880,t,1.4);br={s,f,g}}
    else if(on&&br)br.g.gain.setTargetAtTime(.42+.2*x,t,.5);
    else if(!on&&br){const b=br;br=null;b.g.gain.cancelScheduledValues(t);b.g.gain.setTargetAtTime(0,t,.22);b.f.frequency.setTargetAtTime(300,t,.3);b.s.stop(t+1.6)}
  }
  function puff(dur: number,f0: number,f1: number,v: number,type: BiquadFilterType='lowpass',when=0,q=.6){if(!ac)return;const t=ac.currentTime+when,s=src(.8+Math.random()*.4),f=ac.createBiquadFilter(),g=ac.createGain();f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.05,dur*.25));g.gain.exponentialRampToValueAtTime(.0008,t+dur);s.connect(f).connect(g).connect(out);s.stop(t+dur+.1)}
  const tone=(f0: number,f1: number,dur: number,v: number,when=0,type: OscillatorType='sine')=>{if(!ac)return;const t=ac.currentTime+when,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur*.8);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.03,dur*.2));g.gain.exponentialRampToValueAtTime(.0006,t+dur);o.connect(g).connect(out);o.start(t);o.stop(t+dur+.05)};
  // a wick taking, close to your ear
  function flame(){if(!ac)return;puff(1.5,160,620,.42);puff(2.4,520,150,.20,'lowpass',.5);tone(66,46,.9,.09);
    for(let i=0;i<4;i++)puff(.05,1900+Math.random()*1200,900,.05+Math.random()*.05,'bandpass',.5+Math.random()*1.6,1.4);level('crickets',.42,4)}
  function drip(){if(!ac)return;puff(.05,2600,1100,.10,'bandpass',0,1.2);tone(520,880,.085,.05,.012);tone(410,690,.12,.018,.10)}
  // moss, then a heavy old coat
  function rustle(v=.22){puff(1.7,380,1500,v,'bandpass',0,.5);puff(1.1,900,500,v*.5,'bandpass',.7,.5)}
  function sigh(){puff(1.9,260,520,.34,'bandpass',0,.6);puff(1.7,480,220,.26,'bandpass',1.7,.6)}
  function creak(v=.05){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),f=ac.createBiquadFilter(),g=ac.createGain();o.type='sawtooth';f.type='bandpass';f.frequency.value=520;f.Q.value=5;let x=t;o.frequency.setValueAtTime(34,t);for(let i=0;i<9;i++){x+=.06+Math.random()*.08;o.frequency.linearRampToValueAtTime(30+Math.random()*30+i*2,x)}
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.25);g.gain.setValueAtTime(v*.7,t+.5);g.gain.linearRampToValueAtTime(0,x);f.frequency.linearRampToValueAtTime(760,x);o.connect(f).connect(g).connect(out);o.start(t);o.stop(x+.05)}
  function step(){puff(.24,200,60,.75);puff(.26,1100+Math.random()*400,420,.09,'bandpass',.05,.7)}
  function fire(){if(!ac)return;puff(2.2,200,760,.30);for(let i=0;i<9;i++)puff(.05+Math.random()*.04,1700+Math.random()*1500,800,.06+Math.random()*.09,'bandpass',.1+Math.random()*2.6,1.4);level('fire',.34,6)}
  function sip(){puff(.42,900,2100,.055,'bandpass',0,1.6);puff(.10,420,200,.10,'lowpass',.62)}
  function paper(){puff(1.2,1400,3200,.055,'bandpass',0,.6);puff(.7,2400,1500,.035,'bandpass',.5,.8)}

  function mute(m: boolean) {
    muted = m
    if (ac) out.gain.setTargetAtTime(m ? 0 : 1, ac.currentTime, 0.12)
  }
  /** Where each playing recording has got to, so the app's own can go on from the same place. */
  function positions(): Record<string, number> {
    if (!fed) return {}
    return Object.fromEntries(Object.values(loops).filter((l) => !l.el.paused).map((l) => [FILES[l === loops.crickets ? 'crickets' : l === loops.fire ? 'fire' : 'theme'], l.el.currentTime]))
  }
  function fadeOut(seconds: number) {
    if (ac) out.gain.setTargetAtTime(0, ac.currentTime, seconds / 4)
  }
  function destroy() {
    closed = true
    document.removeEventListener('visibilitychange', visibility)
    for (const l of Object.values(loops)) {
      l.el.pause()
      l.el.removeAttribute('src')
      l.el.load()
    }
    void ac?.close().catch(() => {})
  }
  return { start, feed, level, breathe, flame, drip, rustle, sigh, creak, step, fire, sip, paper, mute, positions, fadeOut, destroy }
}

export type Sound = ReturnType<typeof createSound>
