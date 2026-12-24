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

export interface BoardHandlers {
  onClick: (e: MouseEvent) => void
  onPointerMove: (e: PointerEvent<HTMLButtonElement>) => void
  onPointerLeave: (e: PointerEvent<HTMLButtonElement>) => void
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void
}

export function usePointing(open: (id: string) => void) {
  const [near, setNear] = useState<Near | null>(null)
  const nearRef = useRef(near)
  useEffect(() => {
    nearRef.current = near
  })
  const pointing = useRef<{ id: string; timer: number } | null>(null)
  const leaving = useRef(0)
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  /** The touch now down has held a board up. */
  const heldNow = useRef(false)
  /** The touch now down has only sent a board home. */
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
    if (e.pointerType !== 'mouse') return
    window.clearTimeout(leaving.current)
    leaving.current = window.setTimeout(() => !nearRef.current?.held && sendHome(), LINGER_MS)
  }

  useEffect(() => {
    // A tap anywhere else, Escape, or scrolling on sends it home.
    const down = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'mouse') mouse.touch(e.timeStamp)
      heldNow.current = false
      spent.current = false
      if ((e.target as Element).closest?.('.closer')) return
      spent.current = e.pointerType !== 'mouse' && !!nearRef.current && !nearRef.current.leaving
      sendHome()
    }
    // The press that sends it home does only that.
    const click = (e: globalThis.MouseEvent) => {
      if (!spent.current || e.detail === 0) return
      spent.current = false
      e.preventDefault()
      e.stopPropagation()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') sendHome()
    }
    const scroll = (e: Event) => {
      letGo()
      unpoint()
      if (!nearRef.current?.held && !(e.target as Element).closest?.('.closer')) sendHome()
    }
    const move = (e: globalThis.PointerEvent) => {
      real.current = mouse.moved(e) && canHover()
      const from = still.current
      if (real.current && from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > STIR) still.current = null
      const p = press.current
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLIP) letGo()
    }
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'mouse') mouse.touch(e.timeStamp)
      letGo()
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('click', click, true)
    document.addEventListener('keydown', key)
    document.addEventListener('scroll', scroll, true)
    document.addEventListener('pointermove', move, true)
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', up)
    window.addEventListener('resize', sendHome)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('keydown', key)
      document.removeEventListener('scroll', scroll, true)
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', up)
      window.removeEventListener('resize', sendHome)
      window.clearTimeout(leaving.current)
      unpoint()
      letGo()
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
      if (e.pointerType !== 'mouse' || !real.current) return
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
      unpoint()
      if (nearRef.current?.id === id) linger(e)
    },
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' || spent.current) return
      const button = e.currentTarget
      letGo()
      press.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(() => {
          heldNow.current = true
          swing(id, button, true)
        }, HOLD_MS),
      }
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
