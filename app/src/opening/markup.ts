/** The pieces of the opening that are not paint: his words, the letter, the bell. */
export const MARKUP = `
<div class="op-still" hidden aria-hidden="true"><img class="op-s0" alt=""><i class="op-glow"></i><i class="op-wick"></i></div>
<canvas class="op-gl" aria-hidden="true"></canvas>
<div class="op-leaf" aria-hidden="true"><img class="op-bare" alt=""><img class="op-lit" alt=""><canvas class="op-page"></canvas></div>
<div class="op-hold" hidden>
  <svg class="op-ring" viewBox="-60 -60 120 120" aria-hidden="true">
    <path class="halo" d="M2-45C28-45 45-25 44 1S24 45-1 44-45 23-44-2-23-46 3-44.500"/>
    <path class="under" d="M2-45C28-45 45-25 44 1S24 45-1 44-45 23-44-2-23-46 3-44.500"/>
    <path class="beat" d="M-1-51C31-52 51-28 51 1S27 51-1 51-52 27-51-1-28-50 2-51.500"/>
    <path class="fill" pathLength="1" d="M0-45C26-45 45-25 45 0S25 45 0 45-45 25-45 0-25-45 1-45"/>
  </svg>
  <svg class="op-point" viewBox="0 0 90 60" aria-hidden="true"><path d="M86 12C62 4 34 14 12 38M10 20C10 27 11 33 10.500 40 17 38 23 37 30 38"/></svg>
  <p class="op-hint" aria-live="polite"></p>
</div>
<button type="button" class="op-breathe">A cold lantern lies in the moss, drawn on old paper. Breathe on it.</button>
<div class="op-shade" aria-hidden="true"></div>
<p class="op-say" aria-live="polite"></p>
<form class="op-sheet" autocomplete="off" hidden>
  <div class="op-paper" aria-hidden="true"></div>
  <div class="op-ink">
    <label for="op-mind">What is on your mind?</label>
    <textarea id="op-mind" class="op-mind" rows="2" spellcheck="false" enterkeyhint="send" placeholder="essay friday, laundry, call the dentist…"></textarea>
    <button class="op-tell" type="submit">Tell him<svg viewBox="0 0 80 8" aria-hidden="true"><path d="M2 5C18 2 34 6 50 4S72 3 78 5" /></svg></button>
  </div>
  <b class="op-roll l" aria-hidden="true"></b><b class="op-roll r" aria-hidden="true"></b>
</form>
<button class="op-bell" type="button" hidden>
  <svg viewBox="0 0 60 120" aria-hidden="true">
    <defs><linearGradient id="op-br" x1="0" x2="1"><stop offset="0" stop-color="#e9d08a"/><stop offset=".3" stop-color="#b8954a"/><stop offset=".7" stop-color="#5d4c2a"/><stop offset="1" stop-color="#26302b"/></linearGradient></defs>
    <path class="cord" d="M30 0C29 20 31 38 30 56"/>
    <g class="swing">
      <circle cx="30" cy="60" r="4.5" fill="none" stroke="url(#op-br)" stroke-width="2.6"/>
      <ellipse class="clap" cx="30" cy="103" rx="4.6" ry="5" fill="#3b3320"/>
      <path d="M30 64c11 0 13 9 14 18 .7 8 3 11 7 15 1 2-.4 3-2 3H11c-1.600 0-3-1-2-3 4-4 6.300-7 7-15 1-9 3-18 14-18z" fill="url(#op-br)" stroke="#141a17" stroke-width="1.6"/>
      <path d="M22 70c-3 6-2 14-5 21" stroke="#fff1bd" stroke-opacity=".6" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M13 94c10 3 24 3 34 0" stroke="#141a17" stroke-opacity=".5" stroke-width="1.300" fill="none"/>
      <g class="tie"><path d="M8 88c13 6 31 6 44 0l1 8c-14 6-32 6-46 0z" fill="#5f7050" stroke="#141a17" stroke-width="1.400"/><path d="M40 95c5 5 5 11 9 15M37 96c0 6-3 9-2 15" stroke="#5f7050" stroke-width="4" fill="none" stroke-linecap="round"/></g>
    </g>
  </svg>
</button>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="op-torn" x="-5%" y="-15%" width="110%" height="130%"><feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="4" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="11" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".012 .3" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 .22  0 0 0 0 .17  0 0 0 0 .08  0 0 0 .55 -.16"/><feComposite in2="d" operator="in"/><feMerge><feMergeNode in="d"/><feMergeNode/></feMerge></filter></svg>
`
