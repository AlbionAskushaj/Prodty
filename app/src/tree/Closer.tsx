/**
 * Looking closer: a board swung up to the eye, everything on it readable, its checklist ticked in place.
 * It is drawn over the screen, not in the scene, and goes back where it came from.
 */
import { useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Task } from '../state/types'
import { CardsPicture, InkPicture, TickBox } from './Glimpse'
import type { Look } from './Hanging'
import { MattersSign } from './Lantern'
import { LOOP, Rope } from './Rope'
import { PARCH, parchUrl } from './stag'
import type { Light, Sheet, Size } from './types'

interface CloserProps {
  task: Task
  look: Look
  light: Light
  size: Size
  sheet: Sheet
  /** Where the hanging board is now, in window pixels. */
  from: DOMRect
  /** Going home: once there it calls `onGone`. */
  leaving: boolean
  /** A plain line when a tick was not kept. */
  trouble: string | null
  onTick: (thing: string, item: string, done: boolean) => void
  onOpen: () => void
  /** True while the mouse has not moved since it swung up: then a click anywhere on it opens. */
  unmoved: () => boolean
  onGone: () => void
  onPointerEnter: (e: PointerEvent) => void
  onPointerLeave: (e: PointerEvent) => void
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A sheet as tall as its words: the rope and rod above and the rolled foot keep their shape, the paper between stretches. */
export function TallPaper({ sheet, light, width }: { sheet: Sheet; light: Light; width: number }) {
  const p = PARCH[sheet]
  const pad = p.pad * width
  const natural = (width * p.h) / p.w
  const whole = natural + pad * 2
  const cap = pad + p.top * natural
  const foot = pad + natural * 0.24
  return (
    <span
      className="tall-paper"
      style={{
        inset: -pad,
        borderWidth: `${cap}px 0 ${foot}px`,
        borderImage: `url(${parchUrl(sheet, light)}) ${(cap / whole) * 100}% 0 ${(foot / whole) * 100}% fill / ${cap}px 0 ${foot}px stretch`,
      }}
    />
  )
}

function Face({ task, look, width, onTick }: { task: Task; look: Look; width: number; onTick: CloserProps['onTick'] }) {
  const peek = look.peek
  return (
    <>
      <h2 className="closer-title">
        {task.title}
        {task.due && <span className="tag-due">{task.due}</span>}
      </h2>
      {peek?.kind === 'list' &&
        peek.items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.done ? 'line done' : 'line'}
            role="checkbox"
            aria-checked={item.done}
            onClick={(e) => {
              e.stopPropagation()
              onTick(peek.thing, item.id, !item.done)
            }}
          >
            <svg viewBox="-1 -5 24 26" width="22" height="24" fill="none" stroke="#2a160b" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <TickBox x={1} y={1} s={17} done={item.done} />
            </svg>
            <span>{item.text}</span>
          </button>
        ))}
      {peek?.kind === 'words' && <p className="closer-words">{peek.text}</p>}
      {peek?.kind === 'picture' && (
        <>
          <img className="paper-photo closer-photo" src={peek.thumb} alt="" draggable={false} />
          {peek.words && <p className="closer-words">{peek.words}</p>}
        </>
      )}
      {peek?.kind === 'cards' &&
        (peek.words.length <= 2 || width < 300 ? (
          <ul className="closer-cards">
            {peek.words.map((word, i) => (
              <li key={i}>{word}</li>
            ))}
          </ul>
        ) : (
          <div className="closer-picture">
            <CardsPicture cards={peek.words} w={width} h={130} words size={peek.words.length > 4 ? width / 29 : width / 24} />
          </div>
        ))}
      {peek?.kind === 'ink' && (
        <div className="closer-picture">
          <InkPicture peek={peek} w={width * 0.9} h={140} />
        </div>
      )}
      {look.progress && <p className="tag-progress">{`${look.progress.done} of ${look.progress.total}`}</p>}
    </>
  )
}

export function Closer({ task, look, light, size, sheet, from, leaving, trouble, onTick, onOpen, unmoved, onGone, onPointerEnter, onPointerLeave }: CloserProps) {
  const wide = size === 'wide'
  const width = wide ? 430 : Math.min(346, window.innerWidth - 20)
  const p = PARCH[sheet]
  const rod = p.top * ((width * p.h) / p.w)
  const root = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  // Where it swings from, seen from its own resting place.
  const home = useRef('')
  const gone = useRef(onGone)
  useLayoutEffect(() => {
    gone.current = onGone
  })

  useLayoutEffect(() => {
    const element = root.current
    if (!element || place) return
    const high = element.offsetHeight
    const knot = from.left + from.width * p.knot
    const centre = Math.max(width / 2 + 8, Math.min(window.innerWidth - width / 2 - 8, knot))
    const top = Math.max(wide ? 34 : 70, Math.min(window.innerHeight - high - (wide ? 100 : 86), from.top - (wide ? 6 : 20)))
    home.current = `translate(${knot - centre}px, ${from.top - top}px) scale(${from.width / width})`
    setPlace({ left: centre - width / 2, top })
  }, [place, from, width, wide, p.knot])

  useLayoutEffect(() => {
    const element = root.current
    if (!element || !place || leaving || still()) return
    element.animate(
      [
        { transform: home.current },
        { transform: 'translate(0, 0) scale(1.05) rotate(-2.4deg)', offset: 0.55 },
        { transform: 'translate(0, 0) scale(0.99) rotate(1deg)', offset: 0.8 },
        { transform: 'none' },
      ],
      { duration: 460, easing: 'ease-out' },
    )
  }, [place, leaving])

  useLayoutEffect(() => {
    const element = root.current
    if (!leaving) return
    if (!element || still()) return gone.current()
    const back = element.animate([{ transform: 'none' }, { transform: home.current }], { duration: 260, easing: 'ease-in', fill: 'forwards' })
    back.onfinish = () => gone.current()
    return () => {
      back.onfinish = null
      back.cancel()
    }
  }, [leaving])

  const open = (e: MouseEvent) => {
    e.stopPropagation()
    onOpen()
  }

  return createPortal(
    <>
      <div className={`closer-veil${leaving ? ' leaving' : ''}`} />
      <div
        ref={root}
        className={`closer${leaving ? ' leaving' : ''}${task.matters ? ' matters' : ''}`}
        data-light={light}
        style={{ left: place?.left ?? 0, top: place?.top ?? 0, width, minHeight: (width * 228) / 430, visibility: place ? 'visible' : 'hidden' }}
        onClickCapture={(e) => {
          // A key has no `detail`: it means the line it is on.
          if (e.detail !== 0 && unmoved()) open(e)
        }}
        onClick={open}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        <svg className="ropes" style={{ left: width * p.knot, top: 0 }} width="1" height="1" fill="none" aria-hidden="true">
          <Rope d={LOOP} width={4.5} />
        </svg>
        <TallPaper sheet={sheet} light={light} width={width} />
        {task.matters && <MattersSign style={{ width: 38, height: 38, left: width * 0.77 - 19, top: rod - 26 }} />}
        {task.matters && <span className="said">matters</span>}
        <div className="closer-writing" style={{ marginLeft: width * 0.12, width: width * 0.77, paddingTop: rod + 12, paddingBottom: width * 0.15, maxHeight: window.innerHeight - (wide ? 140 : 170) }}>
          <Face task={task} look={look} width={width * 0.77} onTick={onTick} />
          {trouble && (
            <p className="closer-trouble" role="status">
              {trouble}
            </p>
          )}
        </div>
      </div>
    </>,
    document.body,
  )
}
