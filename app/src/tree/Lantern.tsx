/**
 * Bill's lantern. Pressing it at his place puts it in your hand: it follows a mouse, or floats to what a
 * finger touched, and while you have it a press on a board says that it matters. It moves by transform and
 * opacity alone.
 */
import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { TOLD_KEY } from '../state/store'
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

/** So many boards, and there is something to tell apart. */
const WORTH_TELLING = 3

/** Whether he should mention the lantern now: the first time a tree has enough on it, and never again. */
export function tellOnce(boards: number, store: () => Pick<Storage, 'getItem' | 'setItem'>): boolean {
  if (boards < WORTH_TELLING) return false
  try {
    // Even asking for the store throws where the site may keep nothing.
    const kept = store()
    if (kept.getItem(TOLD_KEY)) return false
    kept.setItem(TOLD_KEY, '1')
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

const height = (held: number) => (held * 250) / 142

/** How much writing the lantern would hide there, in square pixels. */
export function hidden(at: Point, held: number, boards: Rect[]): number {
  const tall = height(held)
  return boards.reduce((all, b) => {
    const across = Math.min(b.right, at.x + held / 2) - Math.max(b.left, at.x - held / 2)
    // A board's upper quarter is rope and rod: nothing to read there.
    const down = Math.min(b.bottom, at.y + tall * 0.45) - Math.max(b.top + (b.bottom - b.top) * 0.25, at.y - tall * 0.55)
    return all + (across > 0 && down > 0 ? across * down : 0)
  }, 0)
}

/** Of the places it could float, the one where it hides least of any writing; the first of those that tie. */
export function clearest(places: Point[], held: number, screen: { w: number; h: number }, boards: Rect[]): Point {
  const found = places.map((p) => onScreen(p, held, screen)).map((at) => ({ at, cost: hidden(at, held, boards) }))
  return found.reduce((best, next) => (next.cost < best.cost ? next : best)).at
}

/** Spots all over the screen, below the signs and above his words, the nearest to a point first. */
export function around(to: Point, held: number, screen: { w: number; h: number }): Point[] {
  const spots: Point[] = []
  for (let y = 80 + held; y < screen.h - 190; y += held * 0.6) for (let x = held / 2 + 6; x < screen.w - held / 2; x += held * 0.6) spots.push({ x, y })
  return spots.sort((a, b) => Math.hypot(a.x - to.x, a.y - to.y) - Math.hypot(b.x - to.x, b.y - to.y))
}

/** Beside a mouse's pointer: well below and to one side, and elsewhere only to leave a name be. */
export function byPointer(p: Point, held: number): Point[] {
  const beside: [number, number][] = [[1.1, 1.8], [-1.1, 1.8], [0, 2.4], [2, 1], [-2, 1], [2.2, -0.6], [-2.2, -0.6]]
  return beside.map(([x, y]) => ({ x: p.x + x * held, y: p.y + y * held }))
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
  /** A layer of the scene beneath the boards, where its light falls. */
  under: HTMLElement | null
  /** On its way back to him. */
  returning: boolean
  onHome: () => void
}

const middle = (el: Element): Point => {
  const box = el.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

export function InHand({ size, lamp, byMouse, under, returning, onHome }: InHandProps) {
  const body = useRef<HTMLDivElement>(null)
  const pool = useRef<HTMLDivElement>(null)
  const warmth = useRef<HTMLDivElement>(null)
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
    const boards = () => [...document.querySelectorAll('.tree-view .hang .leaf-tag, .tree-view .name-tag')].map((el) => el.getBoundingClientRect())
    const nearest = (first: Point[], to: Point) => clearest([...first, ...around(to, held, screen())], held, screen(), boards())
    at.current ??= from
    // With a finger it waits about the middle of the screen, on clear wood.
    const middling = { x: window.innerWidth * 0.56, y: window.innerHeight * 0.52 }
    target.current ??= byMouse ? clearest(byPointer({ x: from.x + 90, y: from.y - 120 }, held), held, screen(), boards()) : nearest([], middling)
    // A turned phone must not leave it off the screen.
    const resize = () => {
      target.current = onScreen(target.current!, held, screen())
      at.current = onScreen(at.current!, held, screen())
    }
    let finger = false
    const down = (e: PointerEvent) => (finger = e.pointerType !== 'mouse')
    const move = (e: PointerEvent) => {
      const p = { x: e.clientX, y: e.clientY }
      // Where every place beside the pointer has a name under it, the nearest clear wood.
      if (e.pointerType === 'mouse') target.current = clearest([...byPointer(p, held), ...around(p, held, screen())], held, screen(), boards())
    }
    // A finger or a key says where by touching; a scroll is not a touch, and moves nothing.
    const click = (e: MouseEvent) => {
      const by = e.target as Element
      if (by.closest('.his-lantern') || (!finger && e.detail !== 0)) return
      const board = by.closest('.leaf-tag')?.getBoundingClientRect()
      if (board) target.current = nearest(byBoard(board, held), { x: board.left + board.width / 2, y: board.bottom })
      else if (e.detail !== 0) {
        const touched = { x: e.clientX, y: e.clientY - 50 }
        target.current = nearest([touched], touched)
      }
    }
    const key = () => (finger = false)
    window.addEventListener('resize', resize)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointermove', move, true)
    document.addEventListener('click', click, true)
    document.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('resize', resize)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [lamp, byMouse, held])

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let frames = 0
    let last = 0
    const step = (time = 0) => {
      // As quick on a slow machine as on a fast one.
      const beats = last ? Math.min(6, (time - last) / 16.7) : 1
      last = time
      const now = at.current!
      const to = returning ? middle(lamp) : target.current!
      const part = still ? 1 : 1 - (returning ? 0.76 : 0.84) ** beats
      now.x += (to.x - now.x) * part
      now.y += (to.y - now.y) * part
      const lean = still ? 0 : Math.max(-14, Math.min(14, (now.x - to.x) * 0.06))
      if (body.current) body.current.style.transform = `translate(${now.x}px, ${now.y}px) rotate(${lean}deg)`
      // Its light falls in the scene, so it is placed in the scene's own measure.
      if (pool.current && under) {
        const scene = under.getBoundingClientRect()
        const scale = scene.width / under.offsetWidth || 1
        pool.current.style.transform = `translate(${(now.x - scene.left) / scale}px, ${(now.y - scene.top) / scale}px) scale(${1 / scale})`
      }
      if (warmth.current) warmth.current.style.transform = `translate(${now.x}px, ${now.y}px)`
      // Scrolled or hung so that it lies over writing, it moves on to clear wood; with none, it thins.
      if (frames++ % 12 === 11 && !returning) {
        const writing = [...document.querySelectorAll('.tree-view .hang .leaf-tag, .tree-view .name-tag')].map((el) => el.getBoundingClientRect())
        const screen = { w: window.innerWidth, h: window.innerHeight }
        const rest = target.current!
        if (hidden(rest, held, writing) > held) target.current = clearest([rest, ...around(rest, held, screen)], held, screen, writing)
        body.current?.classList.toggle('over', hidden(target.current!, held, writing) > held)
      }
      frame = requestAnimationFrame(step)
    }
    step()
    const gone = returning ? window.setTimeout(() => home.current(), still ? 0 : HOME_MS) : 0
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(gone)
    }
  }, [returning, lamp, under, held])

  const glow = (across: number, top: number) => ({ left: -across / 2, top: -top, width: across, height: across }) as CSSProperties
  return (
    <>
      {under && createPortal(<div ref={pool} className={`lantern-pool ${size}`} />, under)}
      {createPortal(
        <>
          <div ref={warmth} className={`lantern-warmth ${size}`} aria-hidden="true" />
          <div ref={body} className="lantern-held" aria-hidden="true">
            <span className="lantern-glow" style={glow(held * 1.7, held * 0.8)} />
            <img src={`${ART}lantern.webp`} style={{ width: held, left: -held / 2, top: -tall * 0.55 }} alt="" draggable={false} />
            <img className="lantern-flicker" src={`${ART}lantern-flame.webp`} style={{ height: tall * 0.3, left: -tall * 0.085, top: -tall * 0.03 }} alt="" draggable={false} />
            <span className="lantern-core" style={{ left: -held * 0.3, top: -held * 0.36, width: held * 0.6, height: held * 0.76 }} />
          </div>
        </>,
        document.body,
      )}
    </>
  )
}

/** The small brass star pinned to a board that matters, so that it does not rest on the colour alone. */
export function MattersSign({ style }: { style?: CSSProperties }) {
  return (
    <svg className="matters-sign" style={style} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 1.5L19.8 10.4L29.8 11.5L22.4 18.1L24.5 28L16 23L7.5 28L9.6 18.1L2.2 11.5L12.2 10.4Z" fill="#d99b33" stroke="#2a1404" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M16 4.5L18.9 11.6L16 16L13.1 11.6ZM4.8 12.8L13.1 11.6L16 16L10.6 17.6ZM16 16L16 22L9.4 26Z" fill="#ffe9a6" />
      <circle cx="16" cy="16.5" r="3.2" fill="#f3c65a" stroke="#4a2a08" strokeWidth="1.6" />
    </svg>
  )
}

/** Old gold leaf, by how light the painting is: its grain and ink lines stay, only the colour turns. */
const GOLD = ['#1e0f04', '#4c2b08', '#86540f', '#c48a26', '#f6c551', '#ffe9a6']
const channel = (at: number) => GOLD.map((hex) => (parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(3)).join(' ')

/** The filter that gilds a picture: `filter: url(#gilt)`. */
export function Gilt() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <filter id="gilt" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0 0 0 1 0" />
        <feComponentTransfer>
          <feFuncR type="table" tableValues={channel(1)} />
          <feFuncG type="table" tableValues={channel(3)} />
          <feFuncB type="table" tableValues={channel(5)} />
          {/* The faint light painted round a sheet at night would turn into a yellow cloud: it goes. */}
          <feFuncA type="linear" slope="1.4" intercept="-0.4" />
        </feComponentTransfer>
      </filter>
    </svg>
  )
}
