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

/** How far to scroll this frame with the finger at `y` on a screen `height` tall. */
export function edgeSpeed(y: number, height: number): number {
  if (y < TOP_EDGE) return -FAST * Math.min(1, (TOP_EDGE - y) / 80)
  if (y > height - FOOT_EDGE) return FAST * Math.min(1, (y - (height - FOOT_EDGE)) / 80)
  return 0
}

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

export type Target = { spot: Spot; host?: string }
type Point = { x: number; y: number }

export interface Dropped {
  id: string
  /** Where it is to go. Null: back where it was. */
  target: Target | null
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
  onDropped: (dropped: Dropped) => void
}

interface Held {
  id: string
  family: { el: HTMLElement; hung: Hung }[]
  knot: Point
  /** Where the finger took it, from its knot. */
  off: Point
  at: Point
  target: Target | null
  host: HTMLElement | null
  frame: number
  leanFrom: number
}

export function useDrag(tree: DragTree): DragHands {
  const latest = useRef(tree)
  useEffect(() => {
    latest.current = tree
  })
  const held = useRef<Held | null>(null)

  const part = (selector: string) => latest.current.boards.current?.querySelector<HTMLElement>(selector) ?? null
  /** A window point in the scene's own units. */
  const inScene = (at: Point) => {
    const { boards, scene } = latest.current
    const drawn = boards.current!.getBoundingClientRect()
    const unit = drawn.width / scene.w
    return { x: (at.x - drawn.left) / unit, y: (at.y - drawn.top) / unit }
  }

  const follow = () => {
    const now = held.current
    if (!now) return
    const { tasks, hung, scene, size, isBig } = latest.current
    const finger = inScene(now.at)
    const knot = { x: finger.x - now.off.x, y: finger.y - now.off.y }
    for (const { el } of now.family) el.style.transform = `translate(${knot.x - now.knot.x}px, ${knot.y - now.knot.y}px)`
    // The rope trails behind the way it is going.
    now.family[0].el.style.setProperty('--lean', `${Math.max(-40, Math.min(40, (now.leanFrom - knot.x) * 3))}deg`)
    now.leanFrom += (knot.x - now.leanFrom) * 0.25

    // Over another board it is the finger that says which; on open wood, where the board itself is.
    const carried = new Set(now.family.map((f) => f.hung.id))
    const over = hung.some((h) => {
      if (carried.has(h.id)) return false
      const box = solid(h, size)
      return finger.x >= box.x && finger.x <= box.x + box.w && finger.y >= box.y && finger.y <= box.y + box.h
    })
    const ask = (point: Point) => dropAt(tasks, scene, size, isBig, now.id, [Math.round(point.x), Math.round(point.y)], hung)
    now.target = ask(over ? finger : knot)

    const host = now.target?.host ? part(`[data-hang="${now.target.host}"]`) : null
    if (host !== now.host) {
      now.host?.classList.remove('wants')
      host?.classList.add('wants')
      now.host = host
    }
    now.family[0].el.classList.toggle('over', !!host)
    const glow = part('.drop-glow')
    if (glow) {
      const where = now.target && !now.target.host ? now.target.spot : null
      glow.classList.toggle('on', !!where)
      const mine = now.family[0].hung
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
    const view = latest.current.view()
    const by = latest.current.size === 'phone' && view ? edgeSpeed(now.at.y, window.innerHeight) : 0
    if (by && view) {
      const was = view.scrollTop
      view.scrollTop += by
      if (view.scrollTop !== was) follow()
    }
    now.frame = requestAnimationFrame(tickOver)
  }

  const end = (put: boolean) => {
    const now = held.current
    if (!now) return
    if (put) follow()
    held.current = null
    cancelAnimationFrame(now.frame)
    const finger = inScene(now.at)
    const moved = { x: finger.x - now.off.x - now.knot.x, y: finger.y - now.off.y - now.knot.y }
    const from = new Map(now.family.map((f) => [f.hung.id, { x: f.hung.x + moved.x, y: f.hung.y + moved.y }]))
    for (const { el } of now.family) {
      el.classList.remove('lifted', 'carried', 'over')
      el.style.transform = ''
    }
    now.host?.classList.remove('wants')
    part('.drop-glow')?.classList.remove('on')
    latest.current.boards.current?.closest('.tree-view')?.classList.remove('dragging')
    latest.current.onDropped({ id: now.id, target: put ? now.target : null, from })
  }

  return {
    start(id, at, onBoard) {
      const { tasks, hung, boards } = latest.current
      const task = tasks.find((t) => t.id === id)
      const mine = hung.find((h) => h.id === id)
      if (!task || task.status !== 'open' || !mine || !boards.current) return false
      const family = [...carriedWith(tasks, id)].flatMap((other) => {
        const h = hung.find((x) => x.id === other)
        const el = part(`[data-hang="${other}"]`)
        return h && el ? [{ el, hung: h }] : []
      })
      if (family[0]?.hung.id !== id) return false
      const finger = inScene(at)
      // Taken by its close-up, it hangs from the middle of the hand.
      const off = onBoard ? { x: finger.x - mine.x, y: finger.y - mine.y } : { x: 0, y: mine.h / 2 }
      family.forEach(({ el }, i) => el.classList.add(i ? 'carried' : 'lifted'))
      boards.current.closest('.tree-view')?.classList.add('dragging')
      held.current = { id, family, knot: { x: mine.x, y: mine.y }, off, at, target: null, host: null, frame: 0, leanFrom: mine.x }
      held.current.frame = requestAnimationFrame(tickOver)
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
