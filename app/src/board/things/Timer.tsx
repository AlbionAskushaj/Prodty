import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { CSSProperties, JSX } from 'react'
import { clearFrame, keepInView } from '../camera'
import { useBoardRef } from '../context'
import { setTimer } from '../doc'
import { boiled, clampMinutes, label, MAX_MINUTES, MIN_MINUTES, minutesWords, PRESETS, remaining, timeNow } from '../timer'
import type { Thing } from '../types'

type TimerThing = Extract<Thing, { kind: 'timer' }>

// One clock for every kettle on the screen. It runs only while some kettle is going and the page is
// showing, and what each kettle reads is worked out from the time now, so a missed tick costs nothing.
let ticks = 0
const listeners = new Set<() => void>()
let handle: number | undefined
const bump = () => {
  ticks++
  listeners.forEach((l) => l())
}
const halt = () => {
  if (handle !== undefined) window.clearInterval(handle)
  handle = undefined
}
const run = () => {
  if (handle === undefined && listeners.size > 0 && !document.hidden) handle = window.setInterval(bump, 1000)
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) halt()
    else if (listeners.size > 0) {
      bump()
      run()
    }
  })
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  run()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) halt()
  }
}
const idle = () => () => {}
const readTicks = () => ticks

/** The kettle, drawn in ink. Steam rises only once it has boiled. */
function KettleArt({ steaming }: { steaming: boolean }): JSX.Element {
  return (
    <svg className="kettle-art" viewBox="0 -10 140 120" width="140" height="120" aria-hidden="true" focusable="false">
      <path className="kettle-band" d="M33 80H107" />
      <path className="kettle-handle" d="M104 52C130 50 132 86 106 86" />
      <path className="kettle-spout" d="M38 72C28 70 21 58 15 47L24 42C32 52 40 56 45 58Z" />
      <path className="kettle-body" d="M33 96C25 70 32 44 70 40C108 44 115 70 107 96Z" />
      <path className="kettle-lid" d="M51 41C56 33 84 33 89 41" />
      <circle className="kettle-knob" cx="70" cy="30" r="5" />
      <path className="kettle-base" d="M29 96H111" />
      {steaming && (
        <g className="kettle-steam">
          <path d="M60 22C53 14 66 8 59 -2" />
          <path d="M71 20C64 10 78 4 71 -8" />
          <path d="M82 22C75 14 88 8 81 -2" />
        </g>
      )}
    </svg>
  )
}

/** The small paper hung under a resting kettle: how long, and Start. */
function Setter({ thing }: { thing: TimerThing }): JSX.Element {
  const board = useBoardRef()
  const { id, minutes } = thing
  const change = (patch: { minutes?: number; endsAt?: number | null }) => {
    const b = board.current
    b.act(() => setTimer(b.doc, id, patch))
  }
  // A press here is the button's alone: it must not pick or edit the kettle behind it.
  const own = (e: { stopPropagation(): void }) => e.stopPropagation()
  return (
    <div className="kettle-setter" role="group" aria-label="Set the kettle">
      <div className="kettle-presets">
        {PRESETS.map((n) => (
          <button key={n} type="button" className="pill" aria-label={`${n} minutes`} aria-pressed={minutes === n} onClick={(e) => (own(e), change({ minutes: n }))} onDoubleClick={own}>
            {n}
          </button>
        ))}
      </div>
      <div className="kettle-steps">
        <button type="button" className="pill" aria-label="One minute less" disabled={minutes <= MIN_MINUTES} onClick={(e) => (own(e), change({ minutes: clampMinutes(minutes - 1) }))} onDoubleClick={own}>
          −
        </button>
        <p className="kettle-length" aria-live="polite">
          {minutesWords(minutes)}
        </p>
        <button type="button" className="pill" aria-label="One minute more" disabled={minutes >= MAX_MINUTES} onClick={(e) => (own(e), change({ minutes: clampMinutes(minutes + 1) }))} onDoubleClick={own}>
          +
        </button>
      </div>
      <button type="button" className="pill solid kettle-start" onClick={(e) => (own(e), change({ endsAt: timeNow() + minutes * 60000 }))} onDoubleClick={own}>
        Start
      </button>
    </div>
  )
}

/**
 * A kettle. Resting, it shows its length, and its setter while it is picked out. Going, it letters the
 * time left under it. Boiled, it steams and says so. Nothing here is ever late or owed: the end is a
 * time kept in the document, and a kettle found boiled on return is simply steaming.
 */
export function Timer({ thing, selected }: { thing: TimerThing; selected: boolean }): JSX.Element {
  const board = useBoardRef()
  const { id, minutes, endsAt } = thing
  const now = timeNow()
  const state = endsAt === null ? 'resting' : boiled(endsAt, now) ? 'boiled' : 'going'
  useSyncExternalStore(state === 'going' ? subscribe : idle, readTicks)

  // Opening the setter brings the whole slip into view, in the part of the screen the controls leave clear.
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (state !== 'resting' || !selected) return
    const slip = root.current?.querySelector('.kettle-setter')
    const area = root.current?.closest('.board')?.getBoundingClientRect()
    if (!root.current || !slip || !area) return
    const b = board.current
    const a = root.current.getBoundingClientRect()
    const r = slip.getBoundingClientRect()
    const from = b.toWorld(Math.min(a.left, r.left), Math.min(a.top, r.top))
    const to = b.toWorld(Math.max(a.right, r.right), Math.max(a.bottom, r.bottom))
    // Clear of the top buttons, the tools, the small map and the buttons at the foot.
    const f = clearFrame({ w: area.width, h: area.height }, b.wide)
    const visible = { x: area.left + f.x, y: area.top + f.y, w: f.w, h: f.h }
    const cam = b.camera.get()
    const next = keepInView(cam, { x: from.x, y: from.y, w: to.x - from.x, h: to.y - from.y }, visible)
    if (next !== cam) void b.camera.fly(next)
  }, [state, selected, board])

  const again = (e: { stopPropagation(): void }) => {
    e.stopPropagation()
    const b = board.current
    b.act(() => setTimer(b.doc, id, { endsAt: null }))
  }
  const left = remaining(endsAt, now)
  return (
    <div ref={root} className={`kettle ${state}`} style={{ '--ks': thing.scale } as CSSProperties}>
      <KettleArt steaming={state === 'boiled'} />
      {state === 'resting' && !selected && <p className="kettle-note">{minutesWords(minutes)}</p>}
      {state === 'going' && (
        <>
          <p className="kettle-time" role="timer">
            {label(left ?? 0)}
          </p>
          <button type="button" className="pill kettle-stop" onClick={again} onDoubleClick={(e) => e.stopPropagation()}>
            Stop
          </button>
        </>
      )}
      {state === 'boiled' && (
        <>
          <p className="kettle-time" role="status">
            Boiled
          </p>
          <button type="button" className="pill kettle-stop" onClick={again} onDoubleClick={(e) => e.stopPropagation()}>
            Set again
          </button>
        </>
      )}
      {state === 'resting' && selected && <Setter thing={thing} />}
    </div>
  )
}
