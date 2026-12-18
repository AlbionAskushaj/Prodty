import { useEffect, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { panBy, zoomAt } from './camera'
import { useBoard } from './context'
import type { Point } from './types'

export interface GestureHandlers {
  onTapPaper?(world: Point, e: PointerEvent): void
  onDoubleTapPaper?(world: Point, e: PointerEvent): void
  onMoving?(moving: boolean): void
  /** A tap on a thing; `double` when it is the second of two quick taps on the same one. */
  onTapThing?(id: string, e: PointerEvent, double: boolean): void
  /** Whether a press on this thing is the thing's. Not while its words are being edited. */
  canCarry?(id: string): boolean
  /** Already picked out, so a finger moves it at once instead of moving the paper. */
  isPicked?(id: string): boolean
  /** A thing is picked up to be carried. */
  onCarryStart?(id: string, e: PointerEvent): void
  /** How far it has been carried since the press, in screen pixels. */
  onCarry?(dx: number, dy: number): void
  /** Let go: `commit` is false when the carry was cut short and it goes back. */
  onCarryEnd?(commit: boolean): void
  /** Shift and a drag on empty paper: the two corners, in client pixels. */
  onMarquee?(from: Point, to: Point): void
  onMarqueeEnd?(commit: boolean): void
  /** Whether a tool that draws is armed: then one finger, or the mouse, draws instead of moving anything. */
  drawing?(): boolean
  /** A drawing begins, goes on, and ends. `commit` is false when it was cut short and leaves nothing. */
  onDrawStart?(e: PointerEvent): void
  onDraw?(e: PointerEvent): void
  onDrawEnd?(commit: boolean, e: PointerEvent | null): void
}

/** A press that moves less than this, in screen pixels, is a tap. */
const TAP_SLOP = 4
/** A finger wobbles more than a mouse while it rests on a thing deciding whether to pick it up. */
const REST_SLOP = 8
/** Resting a finger this long on a thing picks it up. */
const HOLD_MS = 350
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
/** A second finger landing this soon after the first means two fingers were meant: the stroke just begun goes. */
const PINCH_WITHIN_MS = 150

/** What the wheel scrolls rather than the paper: the fallen tray, the small map's list of areas, and his line. */
const SCROLLS_ITSELF = '.board-tray, .board-minimap-areas, .taper-line textarea'
const CONTROLS = '.board-control, .board-picked, button, a[href], input, textarea, select, [contenteditable]'

/** Empty paper is anything that is not a thing on the board or a control. */
function isPaper(target: EventTarget | null): boolean {
  return target instanceof Element && !target.closest(`[data-thing], ${CONTROLS}`)
}

/** The thing pressed, unless the press is on a control inside it, such as a tick box. */
function thingUnder(target: EventTarget | null): string | null {
  if (!(target instanceof Element) || target.closest(CONTROLS)) return null
  return target.closest<HTMLElement>('[data-thing]')?.dataset.thing ?? null
}

/**
 * What a press is on. A browser may move a finger's press onto something near it, which helps a
 * finger find a small button; but among things on the paper, the one drawn under the finger is the
 * one meant, even when a turned card's corner reaches close by.
 */
function pressedAt(e: PointerEvent): EventTarget | null {
  if (e.pointerType === 'mouse' || (e.target instanceof Element && e.target.closest(CONTROLS))) return e.target
  return document.elementFromPoint(e.clientX, e.clientY) ?? e.target
}

/**
 * Space types in a field, and presses a button the keyboard moved to. A button that was clicked keeps
 * the focus without showing it; Space is then for the paper.
 */
function wantsSpace(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest('input, textarea, select, [contenteditable]')) return true
  return !!target.closest('button') && target.matches(':focus-visible')
}

/** Safari's own pinch events. */
interface GestureEvent extends UIEvent { scale: number; clientX: number; clientY: number }

type Mode = 'none' | 'press' | 'pan' | 'pinch' | 'carry' | 'marquee' | 'draw'

/**
 * Moving the paper: the wheel, dragging empty paper, holding space, one finger to pan, two to zoom.
 * And moving things: the mouse drags one at once; a finger rests 350 ms to pick one up, or moves one
 * already picked out at once, while a quick finger drag that starts on a thing moves the paper.
 * Two fingers always move the paper, wherever they land. Gestures switch on what is pressing, never
 * on the screen's width.
 *
 * With the pen or the string armed, the mouse or one finger draws, over paper and things alike. Two
 * fingers still move the paper: a second finger landing within 150 ms cancels what the first began,
 * and one landing later (a palm, say) is ignored until it lifts.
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
    let lastTap: { x: number; y: number; t: number; id: string | null } | null = null
    // The thing under the first press, whether a drag carries it at once, and whether a drag sweeps a marquee.
    let pressed: string | null = null
    let carryAtOnce = false
    let sweep = false
    let hold = 0
    let coast = 0
    let space = false
    let moving = false
    // The pointer that is drawing, and when it began.
    let drawId = -1
    let drawAt = 0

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
      // Someone who asked for less motion gets a sheet that stops where the finger lets go.
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false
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

    const stopHold = () => {
      clearTimeout(hold)
      hold = 0
    }

    /** Ends a drawing, kept or not. */
    function endDraw(commit: boolean, e: PointerEvent | null) {
      mode = 'none'
      drawId = -1
      handlersRef.current.onDrawEnd?.(commit, e)
    }

    function down(e: PointerEvent) {
      stopCoast()
      const mouse = e.pointerType === 'mouse'
      if (mouse && e.button !== 0 && e.button !== 1) return
      const grab = mouse && (space || e.button === 1)
      const target = pressedAt(e)
      if (mode === 'draw') {
        // Soon after the first finger, a second means a pinch: the stroke just begun leaves nothing.
        // Later, it is a palm or a stray touch, and the drawing carries on without it.
        if (mouse || e.pointerId === drawId || e.timeStamp - drawAt > PINCH_WITHIN_MS) return
        endDraw(false, null)
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        try {
          el.setPointerCapture(e.pointerId)
        } catch {
          // Gone already; the next event tidies it up.
        }
        mode = 'pinch'
        pinch = pair()
        setMoving(true)
        return
      }
      if (!grab && pointers.size === 0 && handlersRef.current.drawing?.() && (isPaper(target) || thingUnder(target))) {
        e.preventDefault()
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        try {
          el.setPointerCapture(e.pointerId)
        } catch {
          // Gone already; the next event tidies it up.
        }
        mode = 'draw'
        drawId = e.pointerId
        drawAt = e.timeStamp
        handlersRef.current.onDrawStart?.(e)
        return
      }
      const under = grab ? null : thingUnder(target)
      const thing = under && handlersRef.current.canCarry?.(under) ? under : null
      // Controls, and a thing whose words are being edited, keep their own presses, unless a finger is
      // already on the paper: then this is the second finger of a pinch.
      if (!grab && !thing && !isPaper(target) && pointers.size === 0) return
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
        pressed = thing
        carryAtOnce = !!thing && (mouse || !!handlersRef.current.isPicked?.(thing))
        sweep = mouse && !thing && !grab && e.shiftKey && !!handlersRef.current.onMarquee
        if (thing && !carryAtOnce) {
          hold = window.setTimeout(() => {
            hold = 0
            if (mode !== 'press' || pressed !== thing) return
            mode = 'carry'
            handlersRef.current.onCarryStart?.(thing, e)
          }, HOLD_MS)
        }
        if (grab) {
          e.preventDefault()
          setMoving(true)
        }
      } else if (pointers.size === 2) {
        // A second finger always means the paper: whatever the first was carrying goes back.
        stopHold()
        if (mode === 'carry') handlersRef.current.onCarryEnd?.(false)
        if (mode === 'marquee') handlersRef.current.onMarqueeEnd?.(false)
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
      if (mode === 'draw') {
        if (e.pointerId === drawId) handlersRef.current.onDraw?.(e)
        return
      }
      if (mode === 'press') {
        const slop = pressed && e.pointerType !== 'mouse' ? REST_SLOP : TAP_SLOP
        if (Math.hypot(now.x - start.x, now.y - start.y) < slop) return
        stopHold()
        if (pressed && carryAtOnce) {
          mode = 'carry'
          handlersRef.current.onCarryStart?.(pressed, e)
          handlersRef.current.onCarry?.(now.x - start.x, now.y - start.y)
          return
        }
        if (sweep) {
          mode = 'marquee'
          handlersRef.current.onMarquee?.(start, now)
          return
        }
        mode = 'pan'
        setMoving(true)
        camera().set(panBy(camera().get(), now.x - start.x, now.y - start.y))
        sample(now, e.timeStamp)
      } else if (mode === 'carry') {
        handlersRef.current.onCarry?.(now.x - start.x, now.y - start.y)
      } else if (mode === 'marquee') {
        handlersRef.current.onMarquee?.(start, now)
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
      stopHold()
      if (mode === 'draw') {
        if (e.pointerId === drawId) {
          pointers.clear()
          endDraw(e.type === 'pointerup', e)
        }
        return
      }
      if (mode === 'press' && e.type === 'pointerup') tap(e)
      if (mode === 'carry' || mode === 'marquee') {
        const was = mode
        mode = 'none'
        if (was === 'carry') handlersRef.current.onCarryEnd?.(e.type === 'pointerup')
        else handlersRef.current.onMarqueeEnd?.(e.type === 'pointerup')
        return
      }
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
      const id = pressed
      const double = !!before && before.id === id && e.timeStamp - before.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - before.x, e.clientY - before.y) < DOUBLE_TAP_SLOP
      lastTap = double ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp, id }
      if (id) handlersRef.current.onTapThing?.(id, e, double)
      else if (double) handlersRef.current.onDoubleTapPaper?.(world, e)
      else handlersRef.current.onTapPaper?.(world, e)
    }

    function wheel(e: WheelEvent) {
      // Lists and fields over the paper scroll themselves. Zooming with Ctrl or Cmd held is the board's everywhere.
      if (!e.ctrlKey && !e.metaKey && e.target instanceof Element && e.target.closest(SCROLLS_ITSELF)) return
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
      // Otherwise the clicked button would be pressed again when Space comes up.
      if (e.target instanceof HTMLElement && e.target.closest('button')) e.target.blur()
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
      // Leaving the window mid-stroke leaves nothing half drawn.
      if (mode === 'draw') {
        pointers.clear()
        endDraw(false, null)
      }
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
      clearTimeout(hold)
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
