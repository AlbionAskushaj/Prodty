export function EmberIcon({ size = 22 }: { size?: number }) {
  return (
    <svg className="ember-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M12 2c1 4 6 6.500 6 12a6 6 0 0 1-12 0c0-3 2-4.500 2.500-7 1.500 1 2 2.500 2 3.500 1-2.500 2-5.500 1.500-8.500z" fill="#c8532c" stroke="#2b2422" strokeWidth="1.300" strokeLinejoin="round" />
      <path d="M12 12.500c1 1.500 2.500 2.500 2.500 4.500a2.500 2.500 0 0 1-5 0c0-1.500 1.500-2.500 2.500-4.500z" fill="#f0c351" />
    </svg>
  )
}

export function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" fillOpacity="0.150" />
      {on ? <path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}
    </svg>
  )
}

export function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  )
}

export function PasteIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="5" width="12" height="15" rx="1.500" />
      <path d="M9 5V3.500h6V5M9 10h6M9 13.500h6M9 17h3.500" />
    </svg>
  )
}

/** The split log with a parchment strip pinned to it, drawn at the input bar's own size. */
export function LogFrame({ width: w, height: h }: { width: number; height: number }) {
  const parchment = `M26 13L${w * 0.2} 11L${w * 0.47} 13.5L${w * 0.8} 11L${w - 25} 13L${w - 27} ${h * 0.36}L${w - 24} ${h * 0.6}L${w - 27} ${h - 13}L${w * 0.7} ${h - 10.5}L${w * 0.4} ${h - 13}L${w * 0.12} ${h - 11}L25 ${h - 13}L28 ${h * 0.6}L25 ${h * 0.38}Z`
  return (
    <svg className="log-frame" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <defs>
        <linearGradient id="chrome-log" x2="0" y2="1">
          <stop stopColor="#93552e" />
          <stop offset=".5" stopColor="#613621" />
          <stop offset="1" stopColor="#38201a" />
        </linearGradient>
        <linearGradient id="chrome-parch" x2="0" y2="1">
          <stop stopColor="#fff2cc" />
          <stop offset="1" stopColor="#ecd09a" />
        </linearGradient>
      </defs>
      <path d={`M14 5Q${w * 0.3} -1 ${w * 0.55} 4T${w - 14} 3Q${w + 2} ${h * 0.45} ${w - 12} ${h - 4}Q${w * 0.6} ${h + 2} ${w * 0.35} ${h - 2}T14 ${h - 2}Q-3 ${h * 0.5} 14 5Z`} fill="url(#chrome-log)" stroke="#170e0c" strokeWidth="3" />
      <path d={`M30 10q${w * 0.2} -5 ${w * 0.4} 0M${w * 0.6} 7q${w * 0.15} 4 ${w * 0.32} 0M34 ${h - 7}q${w * 0.25} 5 ${w * 0.5} 0M${w * 0.66} ${h - 8}q${w * 0.1} 5 ${w * 0.27} 1`} stroke="#24140e" strokeWidth="2" fill="none" />
      <path d={`M20 5.5Q${w * 0.3} 1.5 ${w * 0.55} 5.5T${w - 20} 5`} stroke="#ffc272" strokeWidth="1.6" fill="none" opacity=".75" />
      <path d={parchment} fill="#1a0f0b" opacity=".5" transform="translate(2 3)" />
      <path className="log-parchment" d={parchment} fill="url(#chrome-parch)" stroke="#3a2416" strokeWidth="1.4" />
      <circle cx="36" cy={h / 2} r="5" fill="#d9a441" stroke="#1c120d" strokeWidth="1.4" />
      <circle cx="34.5" cy={h / 2 - 1.6} r="1.5" fill="#fff0c0" />
    </svg>
  )
}

/** The send button: a wax seal with an arrow pressed into it. The ring turns while he is thinking. */
export function WaxSeal() {
  return (
    <svg className="wax-seal" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <defs>
        <linearGradient id="chrome-wax" x2=".6" y2="1">
          <stop stopColor="#e0592f" />
          <stop offset="1" stopColor="#8e2712" />
        </linearGradient>
      </defs>
      <path d="M24 3c5-1 7 2 11 4s8 4 9 9-1 7 0 12-3 9-8 12-7 4-12 5-9-3-13-5-7-6-7-11 0-8 1-13 4-7 8-10 7-2 11-3z" fill="url(#chrome-wax)" stroke="#33100a" strokeWidth="2" />
      <circle cx="24" cy="24" r="13.5" fill="#8f2a14" stroke="#5b170b" strokeWidth="1.6" />
      <circle className="wax-turning" cx="24" cy="24" r="10" fill="none" stroke="#ffe3b0" strokeWidth="2.6" strokeDasharray="14 7" strokeLinecap="round" />
      <path className="wax-arrow" d="M24 32V17M17.5 23 24 16.5 30.5 23" stroke="#ffe3b0" strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** The wooden sign the ember count is written on, hung on two ropes that run off the top of the screen. */
export function SignBoard() {
  return (
    <svg className="sign-board" viewBox="0 0 122 64" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="chrome-wood" x2="1" y2="1">
          <stop stopColor="#f7dca0" />
          <stop offset="1" stopColor="#d9a55e" />
        </linearGradient>
      </defs>
      <path d="M26 28V-80M96 28V-80" stroke="#1c120d" strokeWidth="5" />
      <path d="M26 28V-80M96 28V-80" stroke="#d3a968" strokeWidth="2.4" strokeDasharray="3 1.6" />
      <path d="M4 21 44 18 88 21 119 18 121 40 117 62 60 64 24 61 3 63 0 42Z" fill="#5d3823" stroke="#1c120d" strokeWidth="2.2" />
      <path d="M8 24 60 22 114 23 115 57 58 60 7 58Z" fill="url(#chrome-wood)" />
    </svg>
  )
}

/** A round brass button: a speaker with waves when sound is on, a cross when it is off. */
export function BrassSound({ on }: { on: boolean }) {
  return (
    <svg className={`brass ${on ? 'on' : 'off'}`} viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <defs>
        <linearGradient id="chrome-brass" x2=".7" y2="1">
          <stop stopColor="#ffe19a" />
          <stop offset=".5" stopColor="#d59d3e" />
          <stop offset="1" stopColor="#8a5a1e" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill="url(#chrome-brass)" stroke="#1c120d" strokeWidth="2.4" />
      <circle cx="24" cy="24" r="16" fill="none" stroke="#6b4316" strokeWidth="1.4" />
      <path d="M14 21h5l7-6v18l-7-6h-5z" fill="#26170f" />
      <path d={on ? 'M30 19q4 5 0 10M33.5 16q6.5 8 0 16' : 'M29.5 20l7 8M36.5 20l-7 8'} stroke="#26170f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}
