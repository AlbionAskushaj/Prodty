import { useEffect, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { panBy, zoomAt } from './camera'
import { useBoard } from './context'
import type { Point } from './types'

export interface GestureHandlers {
  onTapPaper?(world: Point, e: PointerEvent): void
  onDoubleTapPaper?(world: Point, e: PointerEvent): void
  onMoving?(moving: boolean): void
}

/** A press that moves less than this, in screen pixels, is a tap. */
const TAP_SLOP = 4
const DOUBLE_TAP_MS = 320
const DOUBLE_TAP_SLOP = 24
/** Released faster than this, in px per ms, a finger lets the paper coast. */
const COAST_FROM = 0.3
const COAST_STOP = 0.02
/** How quickly a coast dies away, in ms. */
const COAST_FADE = 325
const SAMPLE_MS = 90
/** A finger that rested this long before lifting had stopped, so it does not coast. */
const STOPPED_MS = 100

/** Empty paper is anything that is not a thing on the board or a control. */
function isPaper(target: EventTarget | null): boolean {
  return target instanceof Element && !target.closest('[data-thing], .board-control, button, input, textarea, [contenteditable]')
}

/** Space still types in a field and presses a focused button. */
function wantsSpace(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, [contenteditable], button')
}

/** Safari's own pinch events. */
interface GestureEvent extends UIEvent { scale: number; clientX: number; clientY: number }

type Mode = 'none' | 'press' | 'pan' | 'pinch'

/**
 * Moving the paper: the wheel, dragging empty paper, holding space, one finger to pan, two to zoom.
 * Gestures switch on what is pressing, never on the screen's width.
 */
export function useGestures(surface: RefObject<HTMLElement | null>, handlers: GestureHandlers): void {
  const board = useBoard()
  const boardRef = useRef(board)
  const handlersRef = useRef(handlers)
  useLayoutEffect(() => {
    boardRef.current = board
    handlersRef.current = handlers
  })

  useEffect(() => {
    const found = surface.current
    if (!found) return
    const el: HTMLElement = found
    const camera = () => boardRef.current.camera
    const local = (x: number, y: number): Point => {
      const r = el.getBoundingClientRect()
      return { x: x - r.left, y: y - r.top }
    }

    const pointers = new Map<number, Point>()
    let mode: Mode = 'none'
    let start: Point = { x: 0, y: 0 }
    let pinch = { mid: { x: 0, y: 0 }, dist: 0 }
    let samples: { x: number; y: number; t: number }[] = []
    let lastTap: { x: number; y: number; t: number } | null = null
    let coast = 0
    let space = false
    let moving = false

    const setMoving = (on: boolean) => {
      if (moving === on) return
      moving = on
      el.classList.toggle('grabbing', on && mode === 'pan')
      handlersRef.current.onMoving?.(on)
    }
    const stopCoast = () => {
      if (!coast) return
      cancelAnimationFrame(coast)
      coast = 0
      setMoving(false)
    }
    const pair = () => {
      const [a, b] = [...pointers.values()]
      return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) }
    }
    const sample = (p: Point, t: number) => {
      samples.push({ x: p.x, y: p.y, t })
      while (samples.length > 2 && t - samples[0].t > SAMPLE_MS) samples.shift()
    }

    function startCoast(t: number) {
      const first = samples[0]
      const last = samples[samples.length - 1]
      const dt = last && first ? last.t - first.t : 0
      if (!first || dt <= 0 || t - last.t > STOPPED_MS) return false
      let vx = (last.x - first.x) / dt
      let vy = (last.y - first.y) / dt
      if (Math.hypot(vx, vy) < COAST_FROM) return false
      let then = performance.now()
      const step = (now: number) => {
        const ms = Math.min(48, now - then)
        then = now
        camera().set(panBy(camera().get(), vx * ms, vy * ms))
        const fade = Math.exp(-ms / COAST_FADE)
        vx *= fade
        vy *= fade
        if (Math.hypot(vx, vy) < COAST_STOP) {
          coast = 0
          setMoving(false)
          return
        }
        coast = requestAnimationFrame(step)
      }
      coast = requestAnimationFrame(step)
      return true
    }

    function down(e: PointerEvent) {
      stopCoast()
      const mouse = e.pointerType === 'mouse'
      if (mouse && e.button !== 0 && e.button !== 1) return
      const grab = mouse && (space || e.button === 1)
      // A press on a thing belongs to the thing, unless a finger is already moving the paper.
      if (!grab && !isPaper(e.target) && pointers.size === 0) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // A pointer that is already gone cannot be captured; the next event tidies it up.
      }
      if (pointers.size === 1) {
        mode = grab ? 'pan' : 'press'
        start = { x: e.clientX, y: e.clientY }
        samples = []
        sample(start, e.timeStamp)
        if (grab) {
          e.preventDefault()
          setMoving(true)
        }
      } else if (pointers.size === 2) {
        mode = 'pinch'
        pinch = pair()
        setMoving(true)
      }
    }

    function move(e: PointerEvent) {
      const was = pointers.get(e.pointerId)
      if (!was) return
      const now = { x: e.clientX, y: e.clientY }
      pointers.set(e.pointerId, now)
      if (mode === 'press') {
        if (Math.hypot(now.x - start.x, now.y - start.y) < TAP_SLOP) return
        mode = 'pan'
        setMoving(true)
        camera().set(panBy(camera().get(), now.x - start.x, now.y - start.y))
        sample(now, e.timeStamp)
      } else if (mode === 'pan') {
        camera().set(panBy(camera().get(), now.x - was.x, now.y - was.y))
        sample(now, e.timeStamp)
      } else if (mode === 'pinch' && pointers.size >= 2) {
        const next = pair()
        let cam = panBy(camera().get(), next.mid.x - pinch.mid.x, next.mid.y - pinch.mid.y)
        if (pinch.dist > 0 && next.dist > 0) cam = zoomAt(cam, local(next.mid.x, next.mid.y), next.dist / pinch.dist)
        camera().set(cam)
        pinch = next
      }
    }

    function up(e: PointerEvent) {
      if (!pointers.has(e.pointerId)) return
      pointers.delete(e.pointerId)
      if (mode === 'press' && e.type === 'pointerup') tap(e)
      if (mode === 'pinch' && pointers.size === 1) {
        // One finger stays down: it carries on moving the paper.
        mode = 'pan'
        samples = []
        return
      }
      if (pointers.size > 0) return
      const panned = mode === 'pan'
      mode = 'none'
      el.classList.remove('grabbing')
      if (panned && e.type === 'pointerup' && e.pointerType === 'touch' && startCoast(e.timeStamp)) return
      setMoving(false)
    }

    function tap(e: PointerEvent) {
      const world = boardRef.current.toWorld(e.clientX, e.clientY)
      const before = lastTap
      if (before && e.timeStamp - before.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - before.x, e.clientY - before.y) < DOUBLE_TAP_SLOP) {
        lastTap = null
        handlersRef.current.onDoubleTapPaper?.(world, e)
        return
      }
      lastTap = { x: e.clientX, y: e.clientY, t: e.timeStamp }
      handlersRef.current.onTapPaper?.(world, e)
    }

    function wheel(e: WheelEvent) {
      e.preventDefault()
      stopCoast()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1
      const dx = e.deltaX * unit
      const dy = e.deltaY * unit
      if (e.ctrlKey || e.metaKey) camera().set(zoomAt(camera().get(), local(e.clientX, e.clientY), Math.exp(-dy * 0.01)))
      else camera().set(panBy(camera().get(), -dx, -dy))
    }

    let gestureScale = 1
    function gestureStart(e: Event) {
      e.preventDefault()
      gestureScale = 1
    }
    function gestureChange(e: Event) {
      e.preventDefault()
      // On a phone two fingers are already handled as pointers; this is for a Mac's trackpad.
      if (pointers.size >= 2) return
      const g = e as GestureEvent
      const factor = g.scale / gestureScale
      gestureScale = g.scale
      camera().set(zoomAt(camera().get(), local(g.clientX, g.clientY), factor))
    }

    function keyDown(e: KeyboardEvent) {
      if (e.code !== 'Space' || wantsSpace(e.target)) return
      e.preventDefault()
      if (!space) el.classList.add('space-held')
      space = true
    }
    function keyUp(e: KeyboardEvent) {
      if (e.code !== 'Space') return
      space = false
      el.classList.remove('space-held')
    }
    function blur() {
      space = false
      el.classList.remove('space-held')
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('gesturestart', gestureStart)
    el.addEventListener('gesturechange', gestureChange)
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', blur)
    return () => {
      cancelAnimationFrame(coast)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('gesturestart', gestureStart)
      el.removeEventListener('gesturechange', gestureChange)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', blur)
    }
  }, [surface])
}
