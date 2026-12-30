/* The page the lantern is drawn on. Two still sheets are up at once; the living page, in real 3D,
   takes their place when it is ready, and gives it back if this machine cannot keep up with it. */
import { parts } from './art'
import type { Art, Set } from './art'
import type { Page } from './drawn/page'
import { picture } from './pictures'
import { closeAt, NEAR, spread } from './rules'

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x) }

/** A browser that draws without a graphics card would take half a second for each frame. */
function hasCard(): boolean {
  // the browser checks run without a card, and say so when they want the living page anyway
  if ((window as { prodtyDrawAnyway?: boolean }).prodtyDrawAnyway) return true
  const g = document.createElement('canvas').getContext('webgl2')
  if (!g) return false
  const info = g.getExtension('WEBGL_debug_renderer_info')
  const name = String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER))
  g.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|software|basic render/i.test(name)
}

export interface Moment {
  /** Seconds since the last one, and since the opening began. */
  dt: number
  T: number
  /** How near the ember is to catching, 0 to 1, and whether it is being breathed on. */
  breath: number
  held: boolean
  /** Seconds since it caught, or -1. */
  since: number
  /** How far the night has closed in on the flame, 0 to 1. */
  close: number
}

export function createLeaf(stage: HTMLElement, still: boolean) {
  const $ = <T extends HTMLElement>(c: string) => stage.querySelector('.op-' + c) as T
  const box = $('leaf'), bare = $<HTMLImageElement>('bare'), lit = $<HTMLImageElement>('lit'), canvas = $<HTMLCanvasElement>('page')
  let W = 1, H = 1, art: Art, set: Set = 'wide'
  let page: Page | null = null, coming = false, gone = false, sheets = false, drawn = 0
  let k = NEAR, fog = .3, top = 1, d = 1, slow = 0, quick = 0

  const fit = () => page?.size(W, H, d, top)
  function giveUp() {
    coming = false
    box.classList.remove('live')
    const old = page
    page = null
    // the sheets come through before the drawing is let go
    if (old) window.setTimeout(old.destroy, 1000)
  }
  if (!still && hasCard()) {
    coming = true
    const rest = () => new Promise<void>((ok) => window.setTimeout(ok))
    import('./drawn/page').then(({ drawPage }) => drawPage(canvas, async () => { await rest(); if (!coming) throw Error('not wanted any more') })).then((p) => {
      if (!coming) return p.destroy()
      page = p
      top = Math.min(devicePixelRatio || 1, 2)
      d = top
      fit()
    }).catch((e) => {
      if (coming) console.warn(e)
      coming = false
      canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    })
  }

  /** Softer washes only while it must be, never below the screen's own points; the ink stays sharp. */
  function pace(dt: number) {
    if (dt > .026) { slow += dt > .06 ? 3 : 1; quick = 0 } else if (dt < .0175) { quick++; slow = Math.max(0, slow - 1) }
    if (slow > 45) {
      slow = 0
      if (d > 1 && dt < .06) { d = Math.max(1, d * .8); fit() } else if (top > 1) { top = d = 1; fit() } else if (dt > .06 && !(window as { prodtyDrawAnyway?: boolean }).prodtyDrawAnyway) giveUp()
    } else if (quick > 900 && d < top) { d = Math.min(top, d * 1.1); quick = 0; fit() }
  }

  return {
    /** The living page is still being made. */
    coming: () => coming,
    /** Something is there to look at. */
    up: () => sheets || drawn > 0,
    giveUp,
    /** Fetches the still sheets for this shape of screen. Fails only if there is nothing to show at all. */
    async load(of: Set) {
      const [a, b] = parts('page', of)
      const lay = (el: HTMLImageElement, i: HTMLImageElement) => { if (set === of && !gone) { el.src = i.src; el.classList.add('on') } }
      try {
        lay(bare, await picture(a))
        sheets = true
        lay(lit, await picture(b))
      } catch (e) {
        while (coming && !drawn) await new Promise((ok) => window.setTimeout(ok, 200))
        if (!drawn && !gone) throw e
      }
    },
    size(w: number, h: number, of: Set, its: Art) {
      W = w; H = h; set = of; art = its
      fit()
    },
    /** The ember, from the middle of the screen in halves of it, and how tall the flame stands there. */
    at(): [number, number, number] {
      if (page && drawn) return page.wickAt()
      const A = art.page.A, h = Math.max(1, W / H / A), w = h * A * H / W
      return [(art.page.wick[0] - .5) * 2 * w, (.5 - art.page.wick[1]) * 2 * h, art.page.flame * 2 * h]
    },
    draw(m: Moment) {
      if (gone) return
      const reach = spread(clamp(m.breath), m.since), on = m.since < 0 ? 0 : ease(m.since / 1.6)
      box.style.opacity = String(1 - ease((m.close - .9) / .1))
      if (page?.lost()) giveUp()
      if (page) {
        if (drawn) pace(m.dt)
        if (!page) return
        const { U, out } = page, fl = 1 + .05 * Math.sin(m.T * 7.3) + .04 * Math.sin(m.T * 12.7 + 1)
        k = Math.min(1, k + m.dt / 22)
        // breath sits on the cold glass, and clears once the flame warms it
        fog += ((m.since >= 0 ? .12 : m.held ? .85 : .30 + .25 * m.breath) - fog) * Math.min(1, m.dt * .9)
        U.uFog.value = fog
        U.uOn.value = on
        U.uEmber.value = .45 + .55 * m.breath
        U.uLamp.value = (.012 * m.breath * (1 - on) + .16 * on) * fl
        out.uTime.value = m.T
        out.uReach.value = reach
        out.uDim.value = 1 - .75 * ease(reach / 1.4)
        out.uClose.value = m.close
        page.drift(Math.min(.05, m.dt))
        page.look(ease(k), m.T)
        page.frame(m.T, .5)
        if (page.lost()) return giveUp()
        if (++drawn === 2) { coming = false; box.classList.add('live') }
      }
      if (!page || drawn < 90) {
        const [x, y] = this.at(), spot = `circle at ${((x + 1) * 50).toFixed(2)}% ${((1 - y) * 50).toFixed(2)}%`, r = Math.max(0, reach) * H
        lit.style.maskImage = `radial-gradient(${spot},#000 ${(r * .93).toFixed(1)}px,transparent ${(r * 1.04 + .1).toFixed(1)}px)`
        const c = closeAt(m.close) * H
        box.style.maskImage = !page && m.close > 0 ? `radial-gradient(${spot},#000 ${(c * .3).toFixed(1)}px,transparent ${c.toFixed(1)}px)` : ''
      }
    },
    /** The page is over: the graphics card is needed for the fire. */
    destroy() {
      if (gone) return
      gone = true
      coming = false
      box.hidden = true
      page?.destroy()
      page = null
    },
  }
}
export type Leaf = ReturnType<typeof createLeaf>
