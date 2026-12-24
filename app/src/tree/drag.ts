/**
 * A board in the hand: it follows the finger with all that is tied beneath it, shows where it would go if
 * let go, and scrolls the scene near the top and the foot. It moves what is drawn by transform alone, so
 * nothing else is worked out again until it is put down.
 */
import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { Task } from '../state/types'
import { dropAt, solid } from './layout'
import type { DragHands } from './pointing'
import type { Hung, Scene, Size, Spot } from './types'

/** This near the top or the foot of a phone, in pixels, the scene scrolls. */
const TOP_EDGE = 120
const FOOT_EDGE = 210
/** The most it scrolls in one frame. */
const FAST = 13

/** A finger that picked a board up inside an edge has to move this far toward it before it scrolls. */
const MEANT = 24

/** Which edges will scroll. A board lifted beside one does not set it going. */
export interface Armed {
  top: boolean
  foot: boolean
}

/** Adds what the finger at `y` has now shown it means, having picked the board up at `from`. */
export function arm(was: Armed, y: number, from: number, height: number): Armed {
  return {
    top: was.top || y >= TOP_EDGE || from - y >= MEANT,
    foot: was.foot || y <= height - FOOT_EDGE || y - from >= MEANT,
  }
}

/** How far to scroll this frame with the finger at `y` on a screen `height` tall. */
export function edgeSpeed(y: number, height: number, armed: Armed = { top: true, foot: true }): number {
  if (y < TOP_EDGE && armed.top) return -FAST * Math.min(1, (TOP_EDGE - y) / 80)
  if (y > height - FOOT_EDGE && armed.foot) return FAST * Math.min(1, (y - (height - FOOT_EDGE)) / 80)
  return 0
}

/** How much smaller a board is drawn in a finger's hand, and over a board that would take it. */
const IN_FINGER = 0.82
const OVER = 0.76
/** How far above the finger a carried board's foot is, in pixels. */
const CLEAR = 30

/**
 * Where on the screen a carried board's knot is drawn. A mouse keeps hold of the point it took. A finger
 * would hide the board and what is under it, so the board rides above it and to the side with more room.
 */
export function inHand(finger: Point, off: Point, board: { w: number; h: number }, unit: number, small: number, touch: boolean, width: number): Point {
  if (!touch) return { x: finger.x - off.x * unit * small, y: finger.y - off.y * unit * small }
  const w = board.w * unit * small
  const side = finger.x > width / 2 ? -1 : 1
  const x = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, finger.x + side * w * 0.62))
  return { x, y: Math.max(6, finger.y - board.h * unit * small - CLEAR) }
}

type Point = { x: number; y: number }

/** A board and every open one tied beneath it, at any depth. */
export function carriedWith(tasks: Task[], id: string): Set<string> {
  const found = new Set([id])
  for (let grew = true; grew; ) {
    grew = false
    for (const t of tasks) {
      if (t.status === 'open' && t.tied && found.has(t.tied) && !found.has(t.id)) {
        found.add(t.id)
        grew = true
      }
    }
  }
  return found
}

/** Where it goes on the wood, or something else that will have it (`elsewhere` below). */
export type Target = NonNullable<ReturnType<typeof dropAt>> | { elsewhere: () => void }
export interface Dropped {
  id: string
  /** Where it is to go on the wood. Null: back where it was, or something else has taken it. */
  target: Extract<Target, { spot: Spot }> | null
  /** Where each carried board's knot was when it was let go, in scene units. */
  from: Map<string, Point>
}

export interface DragTree {
  tasks: Task[]
  hung: Hung[]
  /** The scene with all that must not be covered. */
  scene: Scene
  size: Size
  isBig: (task: Task) => boolean
  boards: RefObject<HTMLDivElement | null>
  view: () => HTMLElement | null | undefined
  /** Somewhere off the wood that takes a board, asked before the wood is. Its answer is what letting go does. */
  elsewhere?: (finger: Point) => (() => void) | null
  /** A board is in the hand, or has just been put down. */
  onHolding?: (holding: boolean) => void
  onDropped: (dropped: Dropped) => void
}

interface Held {
  id: string
  family: { el: HTMLElement; hung: Hung }[]
  /** What is in the hand is drawn again above everything on the screen, and the boards themselves are hidden. */
  layer: HTMLElement
  carried: HTMLElement
  /** Where the finger took it, from its knot. */
  off: Point
  touch: boolean
  at: Point
  from: number
  armed: Armed
  /** Where its knot is drawn now, on the screen, and how large. */
  knot: Point
  small: number
  target: Target | null
  host: HTMLElement | null
  frame: number
  leanFrom: number
}

/** A copy to carry: it looks the same, takes no presses, and is found by nothing that looks for boards. */
function copy(el: HTMLElement, as: string): HTMLElement {
  const made = el.cloneNode(true) as HTMLElement
  made.classList.add(as)
  made.style.visibility = ''
  // A held finger has swung the board up close, which leaves it empty where it hangs: what is carried is whole.
  made.querySelector('.away')?.classList.remove('away')
  for (const part of [made, ...made.querySelectorAll('[data-hang], [data-task], [data-name]')]) {
    part.removeAttribute('data-hang')
    part.removeAttribute('data-task')
    part.removeAttribute('data-name')
  }
  return made
}

export function useDrag(tree: DragTree): DragHands {
  const latest = useRef(tree)
  useEffect(() => {
    latest.current = tree
  })
  const held = useRef<Held | null>(null)

  const part = (selector: string) => latest.current.boards.current?.querySelector<HTMLElement>(selector) ?? null
  /** How the scene sits on the screen. Null once the tree has gone from under the hand. */
  const view = () => {
    const { boards, scene } = latest.current
    const drawn = boards.current?.getBoundingClientRect()
    return drawn && { x: drawn.left, y: drawn.top, unit: drawn.width / scene.w }
  }

  /** `let go`: the answer it is put down by, worked out in full. While it moves a quick one is enough. */
  const follow = (letGo?: boolean) => {
    const now = held.current
    const on = view()
    if (!now || !on) return
    const { tasks, hung, scene, size, isBig, elsewhere } = latest.current
    const inScene = (at: Point) => ({ x: (at.x - on.x) / on.unit, y: (at.y - on.y) / on.unit })
    const finger = inScene(now.at)
    const mine = now.family[0].hung

    // Over another board it is the finger that says which; on open wood, where the board itself is.
    const carried = new Set(now.family.map((f) => f.hung.id))
    const over = hung.some((h) => {
      if (carried.has(h.id)) return false
      const box = solid(h, size)
      return finger.x >= box.x && finger.x <= box.x + box.w && finger.y >= box.y && finger.y <= box.y + box.h
    })
    const small = Math.min(now.touch ? IN_FINGER : 1, over ? OVER : 1)
    const knot = inHand(now.at, now.off, mine, on.unit, small, now.touch, window.innerWidth)
    now.knot = knot
    now.small = small
    const scale = on.unit * small
    now.carried.style.transform = `translate(${knot.x - mine.x * scale}px, ${knot.y - mine.y * scale}px) scale(${scale})`
    // The rope trails behind the way it is going.
    now.carried.style.setProperty('--lean', `${Math.max(-40, Math.min(40, (now.leanFrom - knot.x) * 3))}deg`)
    now.leanFrom += (knot.x - now.leanFrom) * 0.25

    const other = elsewhere?.(now.at)
    const ask = (point: Point) => dropAt(tasks, scene, size, isBig, now.id, [Math.round(point.x), Math.round(point.y)], hung, !letGo)
    now.target = other ? { elsewhere: other } : ask(over ? finger : inScene(knot))

    const wood = now.target && 'spot' in now.target ? now.target : null
    const host = wood?.host ? part(`[data-hang="${wood.host}"]`) : null
    if (host !== now.host) {
      now.host?.classList.remove('wants')
      host?.classList.add('wants')
      now.host = host
    }
    now.layer.classList.toggle('over', !!host)
    const glow = part('.drop-glow')
    if (glow) {
      const where = wood && !wood.host ? wood.spot : null
      glow.classList.toggle('on', !!where)
      if (where) {
        glow.style.width = `${mine.w}px`
        glow.style.height = `${mine.h}px`
        glow.style.transform = `translate(${where[0] - mine.w / 2}px, ${where[1]}px)`
      }
    }
  }

  const tickOver = () => {
    const now = held.current
    if (!now) return
    const scroller = latest.current.view()
    now.armed = arm(now.armed, now.at.y, now.from, window.innerHeight)
    const by = latest.current.size === 'phone' && scroller ? edgeSpeed(now.at.y, window.innerHeight, now.armed) : 0
    if (by && scroller) {
      const was = scroller.scrollTop
      scroller.scrollTop += by
      if (scroller.scrollTop !== was) follow()
    }
    now.frame = requestAnimationFrame(tickOver)
  }

  const end = (put: boolean) => {
    const now = held.current
    if (!now) return
    if (put) follow(true)
    held.current = null
    cancelAnimationFrame(now.frame)
    now.layer.remove()
    for (const { el } of now.family) el.style.visibility = ''
    now.host?.classList.remove('wants')
    part('.drop-glow')?.classList.remove('on')
    latest.current.boards.current?.closest('.tree-view')?.classList.remove('dragging')
    latest.current.onHolding?.(false)
    // The tree may have gone while the board was in the hand: then there is nowhere to put it.
    const on = view()
    if (!on) return
    const mine = now.family[0].hung
    const knot = { x: (now.knot.x - on.x) / on.unit, y: (now.knot.y - on.y) / on.unit }
    const from = new Map(now.family.map(({ hung: h }) => [h.id, { x: knot.x + (h.x - mine.x) * now.small, y: knot.y + (h.y - mine.y) * now.small }]))
    const target = put ? now.target : null
    if (target && 'elsewhere' in target) target.elsewhere()
    latest.current.onDropped({ id: now.id, target: target && 'spot' in target ? target : null, from })
  }

  return {
    start(id, at, onBoard, touch) {
      const { tasks, hung, boards, onHolding } = latest.current
      const task = tasks.find((t) => t.id === id)
      const mine = hung.find((h) => h.id === id)
      const on = view()
      const root = boards.current?.closest<HTMLElement>('.tree-view')
      if (!task || task.status !== 'open' || !mine || !on || !root) return false
      const family = [...carriedWith(tasks, id)].flatMap((other) => {
        const h = hung.find((x) => x.id === other)
        const el = part(`[data-hang="${other}"]`)
        return h && el ? [{ el, hung: h }] : []
      })
      if (family[0]?.hung.id !== id) return false
      // Taken by its close-up, it hangs from the middle of the hand.
      const off = onBoard ? { x: (at.x - on.x) / on.unit - mine.x, y: (at.y - on.y) / on.unit - mine.y } : { x: 0, y: mine.h / 2 }

      const layer = document.createElement('div')
      layer.className = 'drag-layer'
      layer.setAttribute('aria-hidden', 'true')
      layer.dataset.light = root.dataset.light
      const style = getComputedStyle(boards.current!)
      layer.style.fontFamily = style.fontFamily
      layer.style.lineHeight = style.lineHeight
      const carried = document.createElement('div')
      carried.className = 'drag-carried'
      family.forEach(({ el }, i) => {
        carried.append(copy(el, i ? 'carried' : 'lifted'))
        el.style.visibility = 'hidden'
      })
      layer.append(carried)
      document.body.append(layer)
      // A board that has the keyboard's ring gives it up to the hand.
      ;(document.activeElement as HTMLElement | null)?.blur()
      root.classList.add('dragging')
      const armed = { top: false, foot: false }
      held.current = { id, family, layer, carried, off, touch, at, from: at.y, armed, knot: at, small: 1, target: null, host: null, frame: 0, leanFrom: at.x }
      held.current.frame = requestAnimationFrame(tickOver)
      onHolding?.(true)
      return true
    },
    move(at) {
      if (!held.current) return
      held.current.at = at
      follow()
    },
    drop: () => end(true),
    cancel: () => end(false),
  }
}
