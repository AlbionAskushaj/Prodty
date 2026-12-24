/**
 * One board where it hangs: its rope, its parchment, its title and a glimpse of what is on it.
 * The button keeps still so it can be pressed; only what is drawn inside it sways.
 */
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Task } from '../state/types'
import { Glimpse, wrapLines } from './Glimpse'
import { MattersSign } from './Lantern'
import type { BoardHandlers } from './pointing'
import { Rope, tiedTo } from './Rope'
import { PARCH, parchUrl } from './stag'
import type { Hung, Light, Peek, Sheet, Size } from './types'

/** What the tree knows of one board. */
export interface Look {
  peek: Peek | null
  progress: { done: number; total: number } | null
}

/** The painted sheet behind a board. A change of light fades the new one in over the old. */
function Paper({ sheet, light, w, h }: { sheet: Sheet; light: Light; w: number; h: number }) {
  const [lights, setLights] = useState<Light[]>([light])
  if (lights[lights.length - 1] !== light) setLights([lights[lights.length - 1], light])
  const out = PARCH[sheet].pad * w
  const style = { left: -out, top: -out, width: w + out * 2, height: h + out * 2 }
  return (
    <>
      {lights.map((l, i) => (
        <img key={l} className={i ? 'paper paper-arrive' : 'paper'} style={style} src={parchUrl(sheet, l)} alt="" draggable={false} />
      ))}
    </>
  )
}

/** Gold laid into the parchment itself, to its torn edges, on a board that matters. */
function GoldWash({ sheet, light, w, h }: { sheet: Sheet; light: Light; w: number; h: number }) {
  const out = PARCH[sheet].pad * w
  const mask = `url(${parchUrl(sheet, light)})`
  return <span className="gold-wash" style={{ left: -out, top: -out, width: w + out * 2, height: h + out * 2, maskImage: mask, WebkitMaskImage: mask }} aria-hidden="true" />
}

/** The rope above a knot: up to its bough, or to the board it is tied beneath. */
export function Ropes({ hung, host, size }: { hung: Hung; host?: Hung; size: Size }) {
  const thick = size === 'wide' ? 3.2 : 2.4
  let ropes: string[]
  let turns: string[] = []
  if (host) {
    const left = host.x - PARCH[host.sheet].knot * host.w
    const from = Math.max(left + host.w * 0.2, Math.min(left + host.w * 0.8, hung.x)) - hung.x
    const up = Math.min(-4, host.y + host.h * 0.9 - hung.y)
    ropes = [`M0 6Q${from * 0.5 + hung.turn} ${up * 0.5} ${from} ${up}`]
  } else if (hung.bough) {
    ;({ ropes, turns } = tiedTo(hung.bough.x - hung.x, hung.bough.y - hung.y, hung.bough.wood))
  } else return null
  return (
    <svg className="ropes" style={{ left: hung.x, top: hung.y }} width="1" height="1" fill="none" strokeLinecap="butt" aria-hidden="true">
      {ropes.map((d) => (
        <Rope key={d} d={d} width={thick} />
      ))}
      <g strokeLinecap="round">
        {turns.map((d) => (
          <Rope key={d} d={d} width={thick} />
        ))}
      </g>
    </svg>
  )
}

interface HangingProps {
  hung: Hung
  host?: Hung
  task: Task
  look: Look
  light: Light
  size: Size
  /** Screen pixels to one scene unit. */
  scale: number
  order: number
  /** It has swung close: the board itself steps out, what is tied to it stays. */
  away: boolean
  handlers: BoardHandlers
  /** The menu key or Shift+F10 was pressed on it. */
  onMenu: (board: DOMRect) => void
  /** The head's name tag, which goes where the board goes. */
  children?: ReactNode
  /** Just finished: gilded for a moment, then lowered out of sight. */
  onTucked?: () => void
}

/** How long a finished board stays gilded while its ember flies, and how long it takes to go down. */
const GILDED_MS = 2200
const LOWER_MS = 900

export function Hanging({ hung, host, task, look, light, size, scale, order, away, handlers, onMenu, onTucked, children }: HangingProps) {
  const [lowering, setLowering] = useState(false)
  const tucked = useRef(onTucked)
  useEffect(() => {
    tucked.current = onTucked
  })
  const leaving = !!onTucked
  useEffect(() => {
    if (!leaving) return
    const lower = window.setTimeout(() => setLowering(true), GILDED_MS)
    const gone = window.setTimeout(() => tucked.current?.(), GILDED_MS + LOWER_MS)
    return () => {
      window.clearTimeout(lower)
      window.clearTimeout(gone)
    }
  }, [leaving])

  const { w, h, big, sheet } = hung
  const paper = PARCH[sheet]
  const wide = size === 'wide'
  // Titles are never smaller than 16 px on a wide screen or 15 on a phone, however the scene is scaled.
  const type = big ? Math.max(wide ? 23 : 18, (wide ? 21 : 17.5) / scale) : Math.max(wide ? 16.5 : 15.2, (wide ? 16.4 : 15.2) / scale)
  // A short sheet needs all of its paper: title first, then what is due and how far along.
  const top = paper.top * h - (big ? 2 : wide && (task.due || look.progress) ? 4.5 : 1)
  const width = paper.width * w
  const room = h * (big ? 0.94 : 0.975) - top
  const count = look.progress ? `${look.progress.done} of ${look.progress.total}` : ''
  let meta = [task.due, count].filter(Boolean)
  const lineHigh = type * (big ? 1.04 : 1)
  // Counted a little wide: a line too few would push what is under the title off its paper.
  const needs = wrapLines(task.title, width, type * (big ? 1 : 1.07))
  /** The second line at a given size: how tall it is, and how many lines of title it leaves. */
  const second = (font: number) => {
    // What is due and how far along share a line where there is width for both.
    const rows = meta.length === 2 && wrapLines(meta.join('  '), width, font) > 1 ? 2 : meta.length ? 1 : 0
    const under = rows * font * 1.08
    return { small: font, under, most: Math.max(1, Math.floor((room - under + 3) / lineHigh)) }
  }
  let fitted = second(Math.max(type * 0.8, (wide ? 14 : 13.5) / scale))
  // Where that would cut the title short, it gives a little.
  if (fitted.most < needs) fitted = second(12.5 / scale)
  // A long name on a small board comes before the rest, which the close-up still tells.
  if (!big && fitted.most < needs) {
    meta = []
    fitted = second(12.5 / scale)
  }
  const { small, under, most } = fitted
  const lines = Math.min(most, needs)
  const left = h * (big ? 0.915 : 0.93) - top - lines * lineHigh - under - 3
  const row = Math.max(13.5, 12.4 / scale)
  const bare = !look.peek && !look.progress

  const swing = {
    '--turn': `${hung.turn * 0.7}deg`,
    '--swing': `${(host ? 0.8 : 0.55) + (order % 3) * 0.15}deg`,
    animationDuration: `${2.7 + ((order * 0.37) % 2.1)}s`,
    animationDelay: `${-order * 1.13}s`,
    transformOrigin: `${paper.knot * w}px 0`,
  } as CSSProperties

  return (
    <div data-hang={task.id} className={`hang${host ? ' tied' : ''}${task.matters ? ' matters' : ''}${onTucked ? ' gilded' : ''}${lowering ? ' lowering' : ''}`}>
      <Ropes hung={hung} host={host} size={size} />
      {/* In the hand, its rope comes loose and trails. */}
      <svg className="ropes trail" style={{ left: hung.x, top: hung.y }} width="1" height="1" fill="none" strokeLinecap="round" aria-hidden="true">
        <Rope d="M0 5C-7 -9 10 -20 3 -34S-2 -50 5 -56" width={wide ? 3.2 : 2.4} />
      </svg>
      <button
        type="button"
        className="leaf-tag"
        data-task={task.id}
        style={{ left: hung.x - paper.knot * w, top: hung.y, width: w, height: h }}
        {...handlers}
        onKeyDown={(e) => {
          if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return
          e.preventDefault()
          onMenu(e.currentTarget.getBoundingClientRect())
        }}
      >
        <span className={`sway${away ? ' away' : ''}`} style={swing}>
          {onTucked && <span className="halo" aria-hidden="true" />}
          <Paper sheet={sheet} light={light} w={w} h={h} />
          {task.matters && <GoldWash sheet={sheet} light={light} w={w} h={h} />}
          <span className={`writing${bare ? ' bare' : ''}`} style={{ left: paper.left * w, width, top, height: room, fontSize: type, lineHeight: big ? 1.04 : 1 }}>
            <span className="title" style={{ WebkitLineClamp: most }}>
              {task.title}
            </span>
            {meta.length > 0 && (
              <span className="meta" style={{ fontSize: small }}>
                {task.due && <span className="tag-due">{task.due}</span>}
                {count && <span className="tag-progress">{count}</span>}
              </span>
            )}
            {look.peek && left >= 9 && (
              <span className="glimpse" aria-hidden="true">
                <Glimpse peek={look.peek} width={width - (big ? 8 : 4)} height={Math.min(left, big ? 110 : 34)} big={big} readable={big && width >= 105} row={row} />
              </span>
            )}
          </span>
          {onTucked &&
            [4, 96, 18, 82, -3, 60, 102].map((x, i) => (
              <i key={x} className="gild-spark" style={{ left: `${x}%`, top: `${[30, 24, 97, 92, 68, 101, 60][i]}%`, animationDelay: `${-i * 0.63}s` }} aria-hidden="true" />
            ))}
          {task.matters && <MattersSign style={{ width: 27 / scale, height: 27 / scale, right: -7 / scale, top: h * 0.2 - 12 / scale }} />}
        </span>
        {task.matters && <span className="said">, matters</span>}
      </button>
      {children}
    </div>
  )
}
