/**
 * What is not hanging: the hollow at the roots of the antlers, and the rolled bundle for what found no room.
 * Each opens the same kind of parchment list.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { FallIcon } from '../board/icons'
import type { Task } from '../state/types'
import { TallPaper } from './Closer'
import { MattersSign } from './Lantern'
import { Plank } from './Plank'
import { coil, LOOP, Rope } from './Rope'
import { BUNDLES, HOLLOWS, PLACES } from './places'
import type { PlaceName } from './places'
import { PARCH } from './stag'
import type { Box, Light, Scene, Size } from './types'

/** Where the small tag is tied and the bundle hangs, in scene units. No board is hung over either. */
export interface Nooks {
  hollow: Box
  /** The root the tag's rope is tied to. */
  root: [number, number]
  bundle: Box & { bough: [number, number] }
}
/** Roots measured by eye where the painting has one; elsewhere the tag hangs from just above itself. */
const ROOTS: Partial<Record<PlaceName, Record<Size, [number, number]>>> = { stag: { wide: [446, 470], phone: [58, 1474] } }

/** The wood of a place, and its two nooks. */
export function placed(name: PlaceName, size: Size): Nooks & { scene: Scene } {
  const hollow = HOLLOWS[name][size]
  return { scene: PLACES[name][size], hollow, bundle: BUNDLES[name][size], root: ROOTS[name]?.[size] ?? [hollow.x + hollow.w * 0.35, hollow.y - 34] }
}

const type = (size: Size, scale: number) => Math.max(17, (size === 'wide' ? 16.4 : 15.4) / scale)
const at = (box: Box, font: number) => ({ left: box.x, top: box.y, minWidth: box.w, height: box.h, fontSize: font }) as CSSProperties

/** A little wooden tag, tied to a root. */
export function HollowTag({ size, scale, nooks, onOpen }: { size: Size; scale: number; nooks: Nooks; onOpen: () => void }) {
  const box = nooks.hollow
  const [x, y] = nooks.root
  const thick = size === 'wide' ? 3 : 2.4
  return (
    <>
      <svg className="ropes tag-ropes" style={{ left: x, top: y }} width="1" height="1" fill="none" strokeLinecap="butt" aria-hidden="true">
        {[0.2, 0.8].map((part) => (
          <Rope key={part} d={`M${box.x + box.w * part - x} ${box.y - y + 10}L${part < 0.5 ? -3 : 3} 3`} width={thick} />
        ))}
        <g strokeLinecap="round">
          {coil(0, 7, -8).map((d) => (
            <Rope key={d} d={d} width={thick} />
          ))}
        </g>
      </svg>
      <button type="button" className="hollow-tag" style={at(box, type(size, scale))} onClick={onOpen}>
        <Plank />
        <span>Tucked away</span>
      </button>
    </>
  )
}

/** What found no room, as a sheet rolled up and tied to its bough. */
export function Bundle({ size, scale, nooks, count, onOpen }: { size: Size; scale: number; nooks: Nooks; count: number; onOpen: () => void }) {
  const box = nooks.bundle
  const centre = box.x + box.w / 2
  const x = box.bough[0] - centre
  const y = box.bough[1] - box.y
  const thick = size === 'wide' ? 3 : 2.4
  return (
    <>
      <svg className="ropes" style={{ left: centre, top: box.y }} width="1" height="1" fill="none" strokeLinecap="butt" aria-hidden="true">
        {[-1, 1].map((side) => (
          <Rope key={side} d={`M${side * box.w * 0.34} 8L${x + side * 3} ${y + 9}`} width={thick} />
        ))}
        <g strokeLinecap="round">
          {coil(x, y + 11, y - 9).map((d) => (
            <Rope key={d} d={d} width={thick} />
          ))}
        </g>
      </svg>
      <button type="button" className="bundle" style={at(box, type(size, scale))} onClick={onOpen}>
        <svg viewBox="0 0 148 44" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="roll-paper" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#f7e0a8" />
              <stop offset="0.35" stopColor="#fff0c6" />
              <stop offset="1" stopColor="#b88a4c" />
            </linearGradient>
          </defs>
          <path d="M10 5Q74 1 138 5Q147 22 138 39Q74 43 10 39Q1 22 10 5Z" fill="url(#roll-paper)" stroke="#2a160b" strokeWidth="2" />
          {/* the rolled ends, seen a little from the side */}
          {[11, 137].map((cx) => (
            <g key={cx} stroke="#2a160b" strokeWidth="1.5">
              <ellipse cx={cx} cy="22" rx="8" ry="17" fill="#dcb471" />
              <path d={`M${cx} 22c3 -3 4 4 0 5c-5 1 -5 -11 1 -12c6 0 6 18 -1 18`} fill="none" />
            </g>
          ))}
          {[28, 120].map((bx) => (
            <path key={bx} d={`M${bx - 3} 4q4 18 0 36M${bx + 3} 3q4 19 0 38`} stroke="#8a5f30" strokeWidth="3" fill="none" />
          ))}
        </svg>
        <span>and {count} more</span>
      </button>
    </>
  )
}

function Mark({ task }: { task: Task }) {
  if (task.status === 'dropped') {
    return (
      <span className="list-mark">
        <FallIcon />
      </span>
    )
  }
  return <img className="list-mark" src={task.status === 'done' ? 'art/blossom.webp' : 'art/bud.webp'} alt="" draggable={false} />
}

interface ListProps {
  title: string
  tasks: Task[]
  size: Size
  light: Light
  onOpen: (id: string) => void
  onClose: () => void
  /** The keyboard starts on the first entry and not on the cross. */
  pick?: boolean
}

export function ParchmentList({ title, tasks, size, light, onOpen, onClose, pick }: ListProps) {
  const sheet = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  const list = useRef<HTMLUListElement>(null)
  const [more, setMore] = useState(false)
  const look = () => {
    const el = list.current
    if (el) setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 4)
  }
  useEffect(() => {
    close.current = onClose
  })
  useLayoutEffect(look)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    sheet.current?.querySelector<HTMLElement>(pick ? 'li button' : 'button')?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      before?.focus({ preventScroll: true })
    }
  }, [pick])
  const wide = size === 'wide'
  const width = wide ? 430 : Math.min(346, window.innerWidth - 20)
  const paper = PARCH['l-2']
  const rod = paper.top * ((width * paper.h) / paper.w)
  return createPortal(
    <div className="list-veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="list-sheet" role="dialog" aria-modal="true" aria-label={title} ref={sheet} data-light={light} style={{ width }}>
        <svg className="ropes" style={{ left: width * paper.knot, top: 0 }} width="1" height="1" fill="none" aria-hidden="true">
          <Rope d={LOOP} width={4.5} />
        </svg>
        <TallPaper sheet="l-2" light={light} width={width} />
        <div className="list-writing" style={{ marginLeft: width * 0.12, width: width * 0.77, paddingTop: rod + 4, paddingBottom: width * 0.14, maxHeight: `calc(100dvh - ${wide ? 90 : 110}px)`, minHeight: (width * 250) / 430 }}>
          <header>
            <h2>{title}</h2>
            <button type="button" className="list-close" onClick={onClose} aria-label="Close">
              <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>
          <ul ref={list} onScroll={look} className={more ? 'has-more' : undefined}>
            {tasks.map((task) => {
              const gold = task.status === 'open' && !!task.matters
              return (
                <li key={task.id} className={gold ? 'matters' : undefined}>
                  <button type="button" onClick={() => onOpen(task.id)} aria-label={`${task.title}${task.status === 'done' ? ', finished' : task.status === 'dropped' ? ', let go' : gold ? ', matters' : ''}`}>
                    <Mark task={task} />
                    <span>{task.title}</span>
                    {gold && <MattersSign />}
                  </button>
                </li>
              )
            })}
          </ul>
          {more && (
            <p className="list-more">
              More below
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
