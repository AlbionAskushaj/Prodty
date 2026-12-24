/**
 * Everything a finger or a mouse does to a hanging board, in one place: point, hold, press, and the one
 * swung close. A drag belongs here too, when there is one.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

/** Pointing this long, or holding a finger this long, swings a board close. */
const POINT_MS = 170
const HOLD_MS = 340
/** Time for the pointer to cross from a board to its closer self. */
const LINGER_MS = 220
/** A finger that moves this far is scrolling, not holding. */
const SLIP = 8
/** A pressed mouse that moves this far is dragging. */
const DRAG_MOUSE = 6
/** A mouse that stirs less than this since a board swung up has not really moved. */
const STIR = 4
/** A browser makes up mouse events just after a touch. */
const AFTER_TOUCH_MS = 1000

interface Moved { pointerType: string; clientX: number; clientY: number; timeStamp: number }

/** Tells a real mouse, moving, from the made-up events a browser sends when the screen changes or is touched. */
export function mouseWatch() {
  let last: { x: number; y: number } | null = null
  let touched = -Infinity
  return {
    touch(time: number) {
      touched = time
    },
    at: () => last,
    moved(e: Moved): boolean {
      if (e.pointerType !== 'mouse' || e.timeStamp - touched < AFTER_TOUCH_MS) return false
      const was = last
      last = { x: e.clientX, y: e.clientY }
      return !!was && (was.x !== e.clientX || was.y !== e.clientY)
    },
  }
}

/** One for the whole app, so it remembers from screen to screen whether there is a mouse. */
const mouse = mouseWatch()
const canHover = () => window.matchMedia('(any-hover: hover)').matches

export interface Near {
  id: string
  from: DOMRect
  leaving: boolean
  /** Held up by a finger: scrolling and leaving do not send it home. */
  held: boolean
}

/** What a press that moves turns into. Points are in window pixels. */
export interface DragHands {
  /** `onBoard`: it was taken by the board itself, not by its close-up. False: it cannot be dragged. */
  start: (id: string, at: { x: number; y: number }, onBoard: boolean, touch: boolean) => boolean
  move: (at: { x: number; y: number }) => void
  drop: () => void
  /** Put back where it was. */
  cancel: () => void
}

export interface BoardHandlers {
  onClick: (e: MouseEvent) => void
  onPointerMove: (e: PointerEvent<HTMLButtonElement>) => void
  onPointerLeave: (e: PointerEvent<HTMLButtonElement>) => void
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void
}

interface Press {
  id: string
  pointer: number
  x: number
  y: number
  mouse: boolean
  /** The board has swung up under a held finger: the same finger may now drag it. */
  held: boolean
  timer: number
  onBoard: boolean
}

export function usePointing(open: (id: string) => void, drag: DragHands) {
  const [near, setNear] = useState<Near | null>(null)
  const nearRef = useRef(near)
  useEffect(() => {
    nearRef.current = near
  })
  const hands = useRef(drag)
  useEffect(() => {
    hands.current = drag
  })
  /** The hands that took up the board now carried: a press may be given others meanwhile. */
  const taken = useRef(drag)
  const pointing = useRef<{ id: string; timer: number } | null>(null)
  const leaving = useRef(0)
  const press = useRef<Press | null>(null)
  /** The pointer that is dragging a board. */
  const dragging = useRef<number | null>(null)
  /** The board just set down ('any' until the mouse says which), which a mouse resting on it does not swing up. */
  const landed = useRef<string | null>(null)
  /** The touch now down has held a board up. */
  const heldNow = useRef(false)
  /** The press now down has done its work: it sent a board home, or dragged one. */
  const spent = useRef(false)
  const real = useRef(false)
  /** Where the mouse was when the board swung up, until it really moves. */
  const still = useRef<{ x: number; y: number } | null>(null)

  const unpoint = () => {
    if (pointing.current) window.clearTimeout(pointing.current.timer)
    pointing.current = null
  }
  const letGo = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }
  const swing = (id: string, button: Element, held: boolean) => {
    window.clearTimeout(leaving.current)
    still.current = held ? null : mouse.at()
    setNear({ id, from: button.getBoundingClientRect(), leaving: false, held })
  }
  const sendHome = useCallback(() => {
    unpoint()
    window.clearTimeout(leaving.current)
    setNear((n) => (n && !n.leaving ? { ...n, leaving: true } : n))
  }, [])
  const linger = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || dragging.current !== null) return
    window.clearTimeout(leaving.current)
    leaving.current = window.setTimeout(() => !nearRef.current?.held && sendHome(), LINGER_MS)
  }

  useEffect(() => {
    const putDown = (put: boolean) => {
      if (dragging.current === null) return
      dragging.current = null
      landed.current = 'any'
      if (put) taken.current.drop()
      else taken.current.cancel()
    }
    // A tap anywhere else, Escape, or scrolling on sends it home.
    const down = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'mouse') mouse.touch(e.timeStamp)
      // A second finger during a drag is nothing.
      if (dragging.current !== null) return
      // The keyboard's ring does not stay on a board once a pointer is in use.
      const focused = document.activeElement as HTMLElement | null
      if (focused?.classList.contains('leaf-tag')) focused.blur()
      letGo()
      heldNow.current = false
      spent.current = false
      if ((e.target as Element).closest?.('.closer')) {
        // A mouse may take a board by its close-up, which has come up under it.
        const id = nearRef.current?.id
        if (e.pointerType === 'mouse' && e.button === 0 && id && !nearRef.current?.leaving) {
          press.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, mouse: true, held: false, timer: 0, onBoard: false }
        }
        return
      }
      spent.current = e.pointerType !== 'mouse' && !!nearRef.current && !nearRef.current.leaving
      sendHome()
    }
    // The press that sends it home, or that drags, does only that.
    const click = (e: globalThis.MouseEvent) => {
      if (!spent.current || e.detail === 0) return
      spent.current = false
      e.preventDefault()
      e.stopPropagation()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      letGo()
      putDown(false)
      sendHome()
    }
    const scroll = (e: Event) => {
      // A drag scrolls the scene itself, near the top and the foot.
      if (dragging.current !== null) return
      if (!press.current?.held) letGo()
      unpoint()
      if (!nearRef.current?.held && !(e.target as Element).closest?.('.closer')) sendHome()
    }
    const move = (e: globalThis.PointerEvent) => {
      real.current = mouse.moved(e) && canHover()
      const from = still.current
      if (real.current && from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > STIR) still.current = null
      const at = { x: e.clientX, y: e.clientY }
      if (dragging.current !== null) {
        if (e.pointerId !== dragging.current) return
        // The button came up somewhere that never told us.
        if (e.pointerType === 'mouse' && e.buttons === 0) return putDown(false)
        return taken.current.move(at)
      }
      const p = press.current
      if (!p || e.pointerId !== p.pointer || Math.hypot(at.x - p.x, at.y - p.y) <= (p.mouse ? DRAG_MOUSE : SLIP)) return
      // A finger that moves before the board is up is scrolling.
      if ((!p.mouse && !p.held) || (p.mouse && e.buttons === 0)) return letGo()
      letGo()
      unpoint()
      taken.current = hands.current
      if (!taken.current.start(p.id, { x: p.x, y: p.y }, p.onBoard, !p.mouse)) return
      dragging.current = p.pointer
      spent.current = true
      window.clearTimeout(leaving.current)
      setNear(null)
      taken.current.move(at)
    }
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'mouse') mouse.touch(e.timeStamp)
      if (dragging.current !== null) {
        if (e.pointerId === dragging.current) putDown(e.type === 'pointerup')
        return
      }
      letGo()
    }
    // Once a board is up under a finger, that finger moves the board and not the scene.
    const keepStill = (e: TouchEvent) => {
      if (e.cancelable && (press.current?.held || dragging.current !== null)) e.preventDefault()
    }
    const lost = () => {
      letGo()
      putDown(false)
    }
    const resized = () => {
      lost()
      sendHome()
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('click', click, true)
    document.addEventListener('keydown', key)
    document.addEventListener('scroll', scroll, true)
    document.addEventListener('pointermove', move, true)
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', up)
    document.addEventListener('touchmove', keepStill, { passive: false })
    window.addEventListener('blur', lost)
    window.addEventListener('resize', resized)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('keydown', key)
      document.removeEventListener('scroll', scroll, true)
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', up)
      document.removeEventListener('touchmove', keepStill)
      window.removeEventListener('blur', lost)
      window.removeEventListener('resize', resized)
      window.clearTimeout(leaving.current)
      unpoint()
      lost()
    }
  }, [sendHome])

  const handlers = (id: string): BoardHandlers => ({
    onClick: (e) => {
      // The finger coming off a held board is not a press. (A key is, and has no `detail`.)
      if (heldNow.current && e.detail !== 0) return
      unpoint()
      open(id)
    },
    // Only a mouse that moves over a board starts it: one that lies still under it never does.
    onPointerMove: (e) => {
      if (e.pointerType !== 'mouse' || !real.current || e.buttons || dragging.current !== null) return
      // The one just set down waits until the mouse has been away from it.
      if (landed.current === 'any') landed.current = id
      if (landed.current === id) return
      if (nearRef.current?.id === id && !nearRef.current.leaving) return window.clearTimeout(leaving.current)
      if (pointing.current?.id === id) return
      unpoint()
      const button = e.currentTarget
      pointing.current = {
        id,
        timer: window.setTimeout(() => {
          pointing.current = null
          swing(id, button, false)
        }, POINT_MS),
      }
    },
    onPointerLeave: (e) => {
      if (landed.current === id && dragging.current === null) landed.current = null
      unpoint()
      if (nearRef.current?.id === id) linger(e)
    },
    onPointerDown: (e) => {
      if (spent.current || dragging.current !== null || e.button !== 0) return
      const button = e.currentTarget
      const byMouse = e.pointerType === 'mouse'
      letGo()
      unpoint()
      const now: Press = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, mouse: byMouse, held: false, timer: 0, onBoard: true }
      if (!byMouse) {
        now.timer = window.setTimeout(() => {
          now.held = true
          heldNow.current = true
          swing(id, button, true)
        }, HOLD_MS)
      }
      press.current = now
    },
  })

  return {
    near,
    handlers,
    sendHome,
    closer: {
      /** The close-up came up under a mouse that has not moved: a click anywhere on it means "open". */
      unmoved: () => still.current !== null,
      /** The finger that held it up is still the one down. */
      stillHeld: () => heldNow.current,
      onGone: () => setNear((n) => (n?.leaving ? null : n)),
      onPointerEnter: () => window.clearTimeout(leaving.current),
      onPointerLeave: linger,
    },
  }
}
