export function start(S) {
  const { U, X, outM } = S, $ = i => document.getElementById(i), ease = x => x * x * (3 - 2 * x), cl = x => Math.min(1, Math.max(0, x))
  let d = Math.min(devicePixelRatio || 1, 2), top = d, page = 1, t0 = performance.now(), last = t0, on = 0, b = 0, hold = false, lit = 0, k = 0, reach = .0, slow = 0, quick = 0, strip = 0, cm = 0, shown = t0
  const fit = () => S.size(innerWidth, innerHeight, d, top); fit(); addEventListener('resize', fit)
  const again = p => { page = p; on = b = lit = k = reach = 0; shown = performance.now(); $('a').setAttribute('aria-pressed', p === 0); $('b').setAttribute('aria-pressed', p === 1); $('say').style.opacity = 0 }
  $('a').onclick = () => again(0); $('b').onclick = () => again(1); again(+(new URLSearchParams(location.search).get('look') ?? 1))
  const dn = e => { if (!e.target.closest('button')) hold = true }, up = () => hold = false
  addEventListener('pointerdown', dn); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up); addEventListener('contextmenu', e => e.preventDefault())
  addEventListener('keydown', e => { if (e.code === 'Space' && !e.target.closest('button')) { hold = true; e.preventDefault() } }); addEventListener('keyup', up)
  const loop = now => {
    requestAnimationFrame(loop); const raw = (now - last) / 1000, dt = Math.max(0, Math.min(.05, raw)); last = now; const t = (now - t0) / 1000, age = (now - shown) / 1000
    // softer only while it must be, never below the screen's own dots, and sharp again when it can be
    if (raw < .2) { if (raw > .026) { slow++; quick = 0 } else if (raw < .0175) { quick++; slow = Math.max(0, slow - 1) } } if (slow > 45 && d > 1) { d = Math.max(1, d * .85); slow = 0; fit() } if (quick > 900 && d < top) { d = Math.min(top, d * 1.1); quick = 0; fit() }
    k = Math.min(1, k + dt / 9); if (hold && age > 1.5) b = Math.min(1, b + dt / 3.2); else if (lit < .01) b = Math.max(0, b - dt / 9); if (b >= 1) lit = Math.min(1, lit + dt / 1.6)
    on = ease(lit); if (lit > 0) reach += dt * (.10 + reach * .34); const fl = 1 + .05 * Math.sin(t * 7.3) + .04 * Math.sin(t * 12.7 + 1)
    U.uOn.value = on; U.uEmber.value = .45 + .55 * b; U.uBreath.value = hold ? 1 : 0; U.uLamp.value = (.012 * b * (1 - on) + .16 * on) * fl; U.uFog.value += ((hold ? .85 : .30 + .25 * b) - U.uFog.value) * dt * .9
    const O = outM.uniforms; O.uPage.value = page; O.uTime.value = t; O.uFade.value = ease(cl(age / 2.5)); O.uDim.value = page ? 1 - .75 * ease(cl(reach / 1.4)) : 1 - .25 * b - .75 * on; O.uReach.value = page ? -.25 + .33 * b + reach : 9; O.uReach.value = Math.min(O.uReach.value, 4)
    // the clouds are redrawn a strip at a time
    if (strip < 24) { const n = S.cl[2], h = Math.ceil(n.height / 24); if (!strip) S.cloudM.uniforms.uTime.value += 14; n.scissorTest = true; n.scissor.set(0, strip * h, n.width, h); S.draw(S.cloudM, n); strip++ } else { cm += dt / 5; if (cm >= 1) { { const [p, q, r] = S.cl; S.cl[0] = r; S.cl[1] = p; S.cl[2] = q } cm = 0; strip = 0; X.uC0.value = S.cl[0].texture; X.uC1.value = S.cl[1].texture } else { X.uC1.value = S.cl[2].texture } X.uCm.value = cm; if (cm === 0) { X.uC1.value = S.cl[0].texture } }
    $('say').style.opacity = lit > 0 ? 0 : age > 5 && !hold ? .9 : hold ? .35 : 0
    S.look(ease(k), t); S.frame(t, .5); if (!window.ready) window.ready = true
  }
  requestAnimationFrame(loop); window.sketch = { set: o => { ({ b = b, lit = lit, k = k, reach = reach } = o) }, get: () => ({ b, lit, k, reach, d }) }
}
