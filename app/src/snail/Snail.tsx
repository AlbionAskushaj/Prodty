/**
 * The note snail: three tiny first-time notes, one at a time, in plain writing, each carried by a small snail.
 * It lies over everything, the opening too, and takes no press but those on the note itself.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ASPECT, lookOf, measure } from './measure'
import type { Spot } from './place'
import { markDone, openRecord } from './record'
import type { NoteId } from './record'
import { wanted } from './rules'
import type { Scene } from './rules'
import './snail.css'

const TEXT: Record<NoteId, string> = {
  letter: 'This is a to-do list, for people who hate to-do lists. Write down everything you need to do. Messy is fine.',
  leaf: 'Every glowing leaf is one thing to do. Press a tree to look inside.',
  finish: 'Finished it? Press its name. The leaf becomes a flower and your light grows.',
}
const TICK = 'Finished it? Press the tick. The leaf becomes a flower and your light grows.'

/** How long after its moment each note comes. */
const WAIT: Record<NoteId, number> = { letter: 1500, leaf: 2500, finish: 1200 }
/** In the opening, the letter has to unroll first. */
const UNROLLED_MS = 3000
/** Folding away. */
const GONE_MS = 420

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export interface SnailProps extends Omit<Scene, 'done' | 'waiting'> {
  pending: boolean
  thinking: boolean
  /** How many times they have sent words since the page opened. */
  spoken: number
}

export function Snail({ pending, thinking, spoken, ...scene }: SnailProps) {
  const [done, setDone] = useState(() => openRecord(scene.trees > 0))
  const over = useCallback((id: NoteId) => setDone((now) => (now.includes(id) ? now : markDone(now, id))), [])
  const [shown, setShown] = useState<NoteId | null>(null)
  const [leaving, setLeaving] = useState(false)
  // One that is already there is not sent away while he thinks.
  const want = wanted({ ...scene, done, waiting: pending || (thinking && shown !== 'leaf') })

  // What they do themselves puts a note behind them, whether or not it had come yet.
  useEffect(() => {
    if (spoken > 0) over('letter')
  }, [spoken, over])
  useEffect(() => {
    if (scene.inTree && !scene.board) over('leaf')
  }, [scene.inTree, scene.board, over])
  useEffect(() => {
    const pressed = (e: Event) => {
      if ((e.target as Element).closest?.('.board-leaf > button')) over('finish')
    }
    document.addEventListener('click', pressed, true)
    return () => document.removeEventListener('click', pressed, true)
  }, [over])

  const inOpening = !!scene.opening
  useEffect(() => {
    if (shown === want) {
      setLeaving(false)
      return
    }
    if (shown) {
      setLeaving(true)
      const gone = window.setTimeout(
        () => {
          setShown(null)
          setLeaving(false)
        },
        still() ? 0 : GONE_MS,
      )
      return () => window.clearTimeout(gone)
    }
    if (!want) return
    const due = window.setTimeout(() => setShown(want), want === 'letter' && inOpening ? UNROLLED_MS : WAIT[want])
    return () => window.clearTimeout(due)
  }, [want, shown, inOpening])

  return <Note key={shown ?? 'none'} id={shown} leaving={leaving} inOpening={inOpening} onPress={over} />
}

interface NoteProps {
  id: NoteId | null
  leaving: boolean
  inOpening: boolean
  onPress: (id: NoteId) => void
}

function Note({ id, leaving, inOpening, onPress }: NoteProps) {
  const card = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [tick, setTick] = useState(false)
  // It crawls in once. Hidden for want of room and then shown again, it is simply there.
  const [came, setCame] = useState(false)
  if (spot && !came) setCame(true)
  const look = id && lookOf(id)

  // Placed from the real things on the page, and placed again whenever they or the screen move.
  const last = useRef('')
  useLayoutEffect(() => {
    if (!id || leaving) return
    const place = () => {
      const height = card.current?.offsetHeight
      if (!height) return
      if (id === 'finish') setTick(!!document.querySelector('.board-leaf > .board-round'))
      const found = measure(id, lookOf(id), height, inOpening)
      if (!found || found.key === last.current) return
      last.current = found.key
      setSpot(found.find())
    }
    last.current = ''
    place()
    const often = window.setInterval(place, 200)
    window.addEventListener('resize', place)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    return () => {
      window.clearInterval(often)
      window.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
    }
  }, [id, leaving, inOpening])

  // Now and then, resting, it stretches a little. Never to a beat.
  const [stretch, setStretch] = useState(false)
  useEffect(() => {
    if (!id || still()) return
    let next: number
    const later = (ms: number) => {
      next = window.setTimeout(() => {
        setStretch(true)
        next = window.setTimeout(() => {
          setStretch(false)
          later(7000 + Math.random() * 11000)
        }, 1900)
      }, ms)
    }
    later(9000 + Math.random() * 8000)
    return () => window.clearTimeout(next)
  }, [id])

  const text = id === 'finish' && tick ? TICK : id ? TEXT[id] : ''
  // It crawls in from the end its back is to.
  const from = look ? (look.face === 'down' ? look.width - look.snail - 4 : 4) - look.dx : 0

  return (
    <div className="snail-layer">
      <svg width="0" height="0" aria-hidden="true">
        <filter id="snail-torn" x="-5%" y="-10%" width="110%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".05 .06" numOctaves="3" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <p className="snail-said" aria-live="polite">
        {came && !leaving ? text : ''}
      </p>
      {id && look && (
        <div
          className={`snail-note${came ? ' came' : ''}${spot ? ' here' : ''}${leaving ? ' going' : ''}`}
          data-note={id}
          style={{ width: look.width, fontSize: look.size, transform: spot ? `translate(${spot.x}px, ${spot.y}px)` : undefined }}
        >
          <div className="snail-card" ref={card} style={{ rotate: `${look.turn}deg` }}>
            <div className="snail-fold">
              <p aria-hidden="true">{text}</p>
              <button
                type="button"
                className="snail-away"
                aria-label="Put this note away"
                // The keyboard, and whatever was being written, stay where they are.
                onPointerDown={(e) => e.preventDefault()}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onPress(id)}
              />
            </div>
          </div>
          <div
            className="snail-crawl"
            style={{ left: look.dx, top: look.sink - look.snail * ASPECT[look.face], width: look.snail, '--from': `${from}px` } as CSSProperties}
          >
            <img
              className={stretch ? 'stretch' : ''}
              src={`art/snail/${look.face}.webp`}
              alt=""
              draggable={false}
              style={{ '--bright': look.bright, transformOrigin: look.face === 'down' ? '100% 100%' : '0 100%' } as CSSProperties}
            />
          </div>
        </div>
      )}
    </div>
  )
}
