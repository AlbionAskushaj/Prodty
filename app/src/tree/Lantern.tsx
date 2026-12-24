/**
 * Bill's lantern. Pressing it at his place puts it in your hand: it follows a mouse, or floats to what a
 * finger touched, and while you have it a press on a board says that it matters. It moves by transform and
 * opacity alone.
 */
import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import type { PlaceName } from './places'
import type { Size } from './types'

const ART = 'art/tree/'
const HELD: Record<Size, number> = { wide: 66, phone: 46 }
/** How long it takes to get back to him. */
const HOME_MS = 420

export const TAKE_LINE = 'Mind the glass. Touch what matters.'
export const HINT_LINE = 'If any of these matter more, borrow my lantern.'
/** What he says when he has it back, one for each place. */
export const BACK_LINES: Record<PlaceName, string> = {
  stag: 'He has slept through worse Mondays.',
  turtle: 'The turtle did not notice. Very little reaches her.',
  library: 'Good. I was reading by guesswork.',
  waterfall: 'Still dry. That is the main thing.',
  harbour: 'Back aboard, and nothing on fire.',
  song: 'The birds pretended not to watch.',
}

const TOLD = 'prodty.lantern.told'
/** So many boards, and there is something to tell apart. */
const WORTH_TELLING = 3

/** Whether he should mention the lantern now: the first time a tree has enough on it, and never again. */
export function tellOnce(boards: number, kept: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  if (boards < WORTH_TELLING) return false
  try {
    if (kept.getItem(TOLD)) return false
    kept.setItem(TOLD, '1')
    return true
  } catch {
    // With nothing kept he would say it every time, so he does not say it.
    return false
  }
}

type Point = { x: number; y: number }

/** Keeps the whole lantern on the screen; `at` is the middle of its glass. */
export function onScreen(at: Point, held: number, screen: { w: number; h: number }): Point {
  const tall = (held * 250) / 142
  return {
    x: Math.max(held / 2 + 4, Math.min(screen.w - held / 2 - 4, at.x)),
    y: Math.max(tall * 0.55 + 4, Math.min(screen.h - tall * 0.45 - 4, at.y)),
  }
}

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

/** Of the places it could float, the one where it hides least of any board; the first of those that tie. */
export function clearest(places: Point[], held: number, screen: { w: number; h: number }, boards: Rect[]): Point {
  const tall = (held * 250) / 142
  const hides = (at: Point) =>
    boards.reduce((all, b) => {
      const across = Math.min(b.right, at.x + held / 2) - Math.max(b.left, at.x - held / 2)
      // A board's upper quarter is rope and rod: nothing to read there.
      const down = Math.min(b.bottom, at.y + tall * 0.45) - Math.max(b.top + (b.bottom - b.top) * 0.25, at.y - tall * 0.55)
      return all + (across > 0 && down > 0 ? across * down : 0)
    }, 0)
  const found = places.map((p) => onScreen(p, held, screen)).map((at) => ({ at, cost: hides(at) }))
  return found.reduce((best, next) => (next.cost < best.cost ? next : best)).at
}

/** Where it could float by a board that was touched: just under it, to a side, or over it. */
export function byBoard(board: Rect, held: number): Point[] {
  const tall = (held * 250) / 142
  const x = (board.left + board.right) / 2
  const y = (board.top + board.bottom) / 2
  const under = board.bottom + tall * 0.56
  return [
    { x: x + held * 0.5, y: under },
    { x: x - held * 0.5, y: under },
    { x: board.right + held * 0.55, y },
    { x: board.left - held * 0.55, y },
    { x: board.right, y: board.top - tall * 0.4 },
    { x: board.left, y: board.top - tall * 0.4 },
  ]
}

interface AtHisPlaceProps {
  /** The middle of his glass, in scene units. */
  flame: [number, number]
  size: Size
  /** Screen pixels to one scene unit. */
  scale: number
  carried: boolean
  onTake: (lamp: HTMLElement, byMouse: boolean) => void
  onGive: () => void
}

/** His lantern where he sits, and, while you have it, all of him as the way to give it back. */
export function AtHisPlace({ flame: [x, y], size, scale, carried, onTake, onGive }: AtHisPlaceProps) {
  const byMouse = useRef(false)
  const lamp = useRef<HTMLButtonElement>(null)
  // On a phone his words can lie over the lamp: a press on them, there, is a press on the lamp.
  useEffect(() => {
    const through = (e: MouseEvent) => {
      const button = lamp.current
      if (!button || e.detail === 0 || !(e.target as Element).closest('.dialogue')) return
      const box = button.getBoundingClientRect()
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) return
      e.stopPropagation()
      button.click()
    }
    document.addEventListener('click', through, true)
    return () => document.removeEventListener('click', through, true)
  }, [])
  // Never under 44 px to a finger.
  const r = Math.max(size === 'wide' ? 46 : 25, 23 / scale)
  return (
    <div className="his-lantern">
      <button
        ref={lamp}
        type="button"
        className="lamp"
        style={{ left: x - r, top: y - r, width: r * 2, height: r * 2.1 }}
        aria-label={carried ? 'Give Bill his lantern back' : 'Take Bill’s lantern'}
        onPointerDown={(e) => (byMouse.current = e.pointerType === 'mouse')}
        onClick={(e) => (carried ? onGive() : onTake(e.currentTarget, byMouse.current && e.detail !== 0))}
      >
        {!carried && <span className="lamp-hint" aria-hidden="true" />}
      </button>
      {carried && <button type="button" className="him" style={{ left: x - r * 1.8, top: y + r * 1.1, width: r * 3.6, height: r * 2.2 }} aria-label="Give Bill his lantern back" tabIndex={-1} onClick={onGive} />}
    </div>
  )
}

interface InHandProps {
  size: Size
  /** The lamp it was taken from. */
  lamp: HTMLElement
  byMouse: boolean
  /** On its way back to him. */
  returning: boolean
  onHome: () => void
}

const middle = (el: Element): Point => {
  const box = el.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

export function InHand({ size, lamp, byMouse, returning, onHome }: InHandProps) {
  const body = useRef<HTMLDivElement>(null)
  const pool = useRef<HTMLDivElement>(null)
  const target = useRef<Point | null>(null)
  const at = useRef<Point | null>(null)
  const home = useRef(onHome)
  useEffect(() => {
    home.current = onHome
  })
  const held = HELD[size]
  const tall = (held * 250) / 142

  useEffect(() => {
    const screen = () => ({ w: window.innerWidth, h: window.innerHeight })
    const from = middle(lamp)
    const boards = () => [...document.querySelectorAll('.tree-view .hang .leaf-tag')].map((el) => el.getBoundingClientRect())
    at.current ??= from
    if (!target.current) {
      // With a finger it waits about the middle of the screen, where it hides least.
      const around = [0, -1, 1, -2, 2].flatMap((row) => [0.56, 0.3, 0.78].map((across) => ({ x: window.innerWidth * across, y: window.innerHeight * 0.52 + row * held * 1.3 })))
      target.current = byMouse ? onScreen({ x: from.x + 130, y: from.y - 40 }, held, screen()) : clearest(around, held, screen(), boards())
    }
    let finger = false
    const down = (e: PointerEvent) => (finger = e.pointerType !== 'mouse')
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') target.current = onScreen({ x: e.clientX + (held * 2) / 3, y: e.clientY + (held * 9) / 7 }, held, screen())
    }
    // A finger or a key says where by touching; a scroll is not a touch, and moves nothing.
    const click = (e: MouseEvent) => {
      const by = e.target as Element
      if (by.closest('.his-lantern') || (!finger && e.detail !== 0)) return
      const board = by.closest('.leaf-tag')
      if (board) target.current = clearest(byBoard(board.getBoundingClientRect(), held), held, screen(), boards())
      else if (e.detail !== 0) target.current = onScreen({ x: e.clientX, y: e.clientY - 50 }, held, screen())
    }
    const key = () => (finger = false)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointermove', move, true)
    document.addEventListener('click', click, true)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [lamp, byMouse, held])

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const step = () => {
      const now = at.current!
      const to = returning ? middle(lamp) : target.current!
      const part = still ? 1 : returning ? 0.24 : 0.16
      now.x += (to.x - now.x) * part
      now.y += (to.y - now.y) * part
      const lean = still ? 0 : Math.max(-14, Math.min(14, (now.x - to.x) * 0.06))
      if (body.current) body.current.style.transform = `translate(${now.x}px, ${now.y}px) rotate(${lean}deg)`
      if (pool.current) pool.current.style.transform = `translate(${now.x}px, ${now.y}px)`
      frame = requestAnimationFrame(step)
    }
    step()
    const gone = returning ? window.setTimeout(() => home.current(), still ? 0 : HOME_MS) : 0
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(gone)
    }
  }, [returning, lamp])

  const glow = (across: number, top: number) => ({ left: -across / 2, top: -top, width: across, height: across }) as CSSProperties
  return createPortal(
    <>
      <div ref={pool} className={`lantern-pool ${size}`} aria-hidden="true" />
      <div ref={body} className="lantern-held" aria-hidden="true">
        <span className="lantern-glow" style={glow(held * 4, held * 1.9)} />
        <img src={`${ART}lantern.webp`} style={{ width: held, left: -held / 2, top: -tall * 0.55 }} alt="" draggable={false} />
        <img className="lantern-flicker" src={`${ART}lantern-flame.webp`} style={{ height: tall * 0.3, left: -tall * 0.085, top: -tall * 0.03 }} alt="" draggable={false} />
        <span className="lantern-glow near" style={glow(held * 1.24, held * 0.55)} />
      </div>
    </>,
    document.body,
  )
}

/** The small drawn sign on a board that matters, so that it does not rest on the colour alone. */
export function MattersSign({ style }: { style?: CSSProperties }) {
  return (
    <svg className="matters-sign" style={style} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#ffc928" stroke="#2a1404" strokeWidth="2.6" />
      <path d="M16 4.5C17.5 12 20 14.5 27.5 16C20 17.5 17.5 20 16 27.5C14.5 20 12 17.5 4.5 16C12 14.5 14.5 12 16 4.5Z" fill="#fffbe4" stroke="#2a1404" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}
