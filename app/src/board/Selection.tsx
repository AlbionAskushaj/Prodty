import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, JSX, PointerEvent as ReactPointerEvent } from 'react'
import { toScreen } from './camera'
import type { Camera } from './camera'
import { useBoardRef } from './context'
import type { Patch } from './doc'
import { keepTurned, resizeFromCorner, scaleFromCorner, turnAbout, turnTo, widthFromSide } from './drag'
import type { Corner, Side } from './drag'
import { centre, intersects } from './geometry'
import { setterScale } from './timer'
import { AreaIcon, FallIcon, TidyIcon, ToBackIcon, ToFrontIcon, TurnIcon } from './icons'
import { LOOSE } from './ink'
import type { BoardColor, Box, Point, Thing } from './types'

type Handle = Corner | Side | 'turn' | 'from' | 'to'
/** A string's two ends as drawn. */
type Ends = { a: Point; b: Point }

/** Kinds whose width is where their words wrap, so they have side handles. */
const WRAPS = new Set<Thing['kind']>(['writing', 'card', 'checklist', 'link'])
/** Matches the dashed outline's offset round a picked thing, before scaling. */
const OUTLINE = 7
/** Half of the 44 px a handle takes to touch. */
const REACH = 22
/** How far above the top edge the turn handle stands, on screen. */
const STALK = 34
/** The bar keeps clear of the board's own buttons along the top and bottom. */
const EDGE = 64
const GAP = 10
/** A kettle's setter: its gap below the kettle and its own height, in the kettle's own units. */
const SETTER_GAP = 30
const SETTER_H = 176
/** The bar keeps this far in from the tool column, and from the edge. */
const SIDE = 8

const COLORS: { color: BoardColor; name: string }[] = [
  { color: 'plain', name: 'Plain' },
  { color: 'gold', name: 'Gold' },
  { color: 'rust', name: 'Rust' },
  { color: 'moss', name: 'Moss' },
]
const CURSORS: Record<Handle, string> = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', w: 'ew-resize', e: 'ew-resize', turn: 'grab', from: 'move', to: 'move' }

const tidy = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places

/**
 * Where each handle of one thing sits on the screen, its outline turned with it. A string has a handle
 * only at a free end; an area's corners change its width and height, and it does not turn.
 */
function handlesOf(thing: Thing, box: Box, cam: Camera, ends: Ends | null): { name: Handle; at: Point }[] {
  if (thing.kind === 'string') {
    if (!ends) return []
    const out: { name: Handle; at: Point }[] = []
    if (!thing.from.thing) out.push({ name: 'from', at: toScreen(cam, ends.a) })
    if (!thing.to.thing) out.push({ name: 'to', at: toScreen(cam, ends.b) })
    return out
  }
  const pad = OUTLINE * thing.scale
  const g = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }
  const c = centre(box)
  const screen = (p: Point) => toScreen(cam, turnAbout(p, c, thing.turn))
  const out: { name: Handle; at: Point }[] = [
    { name: 'nw', at: screen({ x: g.x, y: g.y }) },
    { name: 'ne', at: screen({ x: g.x + g.w, y: g.y }) },
    { name: 'sw', at: screen({ x: g.x, y: g.y + g.h }) },
    { name: 'se', at: screen({ x: g.x + g.w, y: g.y + g.h }) },
  ]
  if (WRAPS.has(thing.kind)) {
    out.push({ name: 'w', at: screen({ x: g.x, y: c.y }) }, { name: 'e', at: screen({ x: g.x + g.w, y: c.y }) })
  }
  if (thing.kind === 'area') return out
  // Straight up from the middle of the top edge, as the thing is turned.
  const top = screen({ x: c.x, y: g.y })
  const r = (thing.turn * Math.PI) / 180
  out.push({ name: 'turn', at: { x: top.x + Math.sin(r) * STALK, y: top.y - Math.cos(r) * STALK } })
  return out
}

/** The screen box round some things as they are drawn, turned. */
function screenBounds(things: Thing[], extent: (t: Thing) => Box, cam: Camera): Box | null {
  const xs: number[] = []
  const ys: number[] = []
  for (const t of things) {
    const box = extent(t)
    const c = centre(box)
    for (const p of [{ x: box.x, y: box.y }, { x: box.x + box.w, y: box.y }, { x: box.x, y: box.y + box.h }, { x: box.x + box.w, y: box.y + box.h }]) {
      const s = toScreen(cam, turnAbout(p, c, t.turn))
      xs.push(s.x)
      ys.push(s.y)
    }
  }
  if (xs.length === 0) return null
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** The new shape of a thing whose handle has been dragged to a world point. */
function reshape(handle: Handle, thing: Thing, box: Box, pointer: Point, snap: boolean): Patch {
  const c = centre(box)
  if (handle === 'from' || handle === 'to') return { [handle]: { x: tidy(pointer.x), y: tidy(pointer.y) } }
  if (handle === 'turn') return { turn: tidy(turnTo(c, pointer, snap), 1) }
  if (thing.kind === 'area' && handle !== 'w' && handle !== 'e') {
    // The handle stands out on the outline, beyond the corner; the corner itself is that far in from the pointer.
    const pad = OUTLINE * thing.scale
    const corner = { x: pointer.x + (handle === 'nw' || handle === 'sw' ? pad : -pad), y: pointer.y + (handle === 'nw' || handle === 'ne' ? pad : -pad) }
    const next = resizeFromCorner(box, handle, corner)
    return { x: tidy(next.x), y: tidy(next.y), w: tidy(next.w / thing.scale, 1), h: tidy(next.h / thing.scale, 1) }
  }
  // The pointer as the unturned thing sees it.
  const p = turnAbout(pointer, c, -thing.turn)
  if (handle === 'w' || handle === 'e') {
    const next = widthFromSide(box, handle, p, thing.scale)
    const now = { x: next.x, y: box.y, w: next.w * thing.scale, h: box.h }
    const still = { x: handle === 'e' ? box.x : box.x + box.w, y: c.y }
    const shift = keepTurned(box, now, still, thing.turn)
    return { x: tidy(next.x + shift.x), y: tidy(box.y + shift.y), w: tidy(next.w, 1) }
  }
  const next = scaleFromCorner(box, handle, p, thing.scale)
  const ratio = next.scale / thing.scale
  const now = { x: next.x, y: next.y, w: box.w * ratio, h: box.h * ratio }
  const west = handle === 'nw' || handle === 'sw'
  const north = handle === 'nw' || handle === 'ne'
  const still = { x: west ? box.x + box.w : box.x, y: north ? box.y + box.h : box.y }
  const shift = keepTurned(box, now, still, thing.turn)
  return { x: tidy(next.x + shift.x), y: tidy(next.y + shift.y), scale: tidy(next.scale, 3) }
}

/**
 * Where the bar goes: above what is picked out, or below when there is no room, always on the screen.
 * It keeps clear of each box in `avoid` (the small map, Taper's line) by standing beside it or above it.
 */
function barSpot(around: Box, bar: { w: number; h: number }, view: { w: number; h: number }, left = SIDE, avoid: Box[] = []): Point {
  let x = Math.min(Math.max(around.x + around.w / 2 - bar.w / 2, left), Math.max(left, view.w - SIDE - bar.w))
  const above = around.y - GAP - bar.h
  const below = around.y + around.h + GAP
  const lowest = view.h - EDGE - bar.h
  let y: number
  if (above >= EDGE) y = above
  else if (below <= lowest) y = below
  // Taller than the screen: whichever side has more room, kept on the screen.
  else y = around.y - EDGE > lowest - around.y - around.h ? EDGE : lowest
  y = Math.min(Math.max(y, 8), Math.max(8, view.h - 8 - bar.h))
  for (const box of avoid) {
    if (!intersects({ x, y, w: bar.w, h: bar.h }, box)) continue
    const beside = box.x - SIDE - bar.w
    const over = box.y - GAP - bar.h
    if (beside >= left) x = beside
    else if (over >= EDGE) y = over
  }
  return { x, y }
}

interface SelectionProps {
  /** What is picked out, as it is drawn. */
  things: Thing[]
  view: { cam: Camera; w: number; h: number }
  /** Where a thing lies in the world: its box, or for a string the box round its two ends. */
  extent(t: Thing): Box
  /** A string's ends as drawn. */
  ends(t: Thing): Ends | null
  wide: boolean
  /** Handles and bar step aside while things are carried or words are written. */
  hidden: boolean
  selectMore: boolean
  marquee: { from: Point; to: Point } | null
  onSelectMore(): void
  /** A handle is being dragged: how the thing would look. Null puts it back as it was. */
  onShape(patches: Record<string, Patch> | null): void
  /** The handle is let go: one change to keep, and to undo. */
  onShaped(patches: Record<string, Patch>): void
  onColor(color: BoardColor): void
  onLayer(to: 'front' | 'back'): void
  onRemove(): void
  /** Draws a named loop round what is picked out. */
  onNameArea(): void
  /** Whether two or more of what is picked out can be tidied. */
  canTidy: boolean
  /** Arranges what is picked out into rows, only when asked. */
  onTidy(): void
}

/**
 * What is picked out: handles to scale, wrap and turn one thing, and a bar to colour, layer and
 * remove. Drawn over the paper in screen pixels, so they keep one size at every zoom.
 */
export function Selection(props: SelectionProps): JSX.Element {
  const { things, view, extent, ends, wide, hidden, selectMore, marquee } = props
  const board = useBoardRef()
  const barRef = useRef<HTMLDivElement>(null)
  const [bar, setBar] = useState({ w: wide ? 580 : 360, h: wide ? 48 : 98 })
  const dragging = useRef<{ handle: Handle; thing: Thing; box: Box; pointer: number } | null>(null)
  // Measured sizes change after the words rewrap; this hears of it and draws the handles again.
  const [, redraw] = useState(0)

  // The bar's own size, to keep it on the screen. It changes with what it holds.
  const showing = !hidden && things.length > 0
  useLayoutEffect(() => {
    const el = barRef.current
    if (!el) return
    const watch = new ResizeObserver(() => setBar((was) => (was.w === el.offsetWidth && was.h === el.offsetHeight ? was : { w: el.offsetWidth, h: el.offsetHeight })))
    watch.observe(el)
    return () => watch.disconnect()
  }, [showing, wide])

  const ids = things.map((t) => t.id).join(' ')
  useLayoutEffect(() => {
    if (!ids) return
    const watch = new ResizeObserver(() => redraw((n) => n + 1))
    for (const id of ids.split(' ')) {
      const el = document.querySelector(`[data-thing="${CSS.escape(id)}"]`)
      if (el) watch.observe(el)
    }
    return () => watch.disconnect()
  }, [ids])

  const one = things.length === 1 ? things[0] : null
  const handles = showing && one ? handlesOf(one, extent(one), view.cam, ends(one)) : []

  const grab = (handle: Handle) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!one || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragging.current = { handle, thing: one, box: extent(one), pointer: e.pointerId }
  }
  const pull = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragging.current
    if (!d || d.pointer !== e.pointerId) return
    const p = board.current.toWorld(e.clientX, e.clientY)
    props.onShape({ [d.thing.id]: reshape(d.handle, d.thing, d.box, p, e.shiftKey) })
  }
  const letGo = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragging.current
    if (!d || d.pointer !== e.pointerId) return
    dragging.current = null
    if (e.type !== 'pointerup') {
      props.onShape(null)
      return
    }
    const p = board.current.toWorld(e.clientX, e.clientY)
    const patch = reshape(d.handle, d.thing, d.box, p, e.shiftKey)
    const changed = Object.entries(patch).some(([key, value]) => d.thing[key as keyof Thing] !== value)
    if (changed) props.onShaped({ [d.thing.id]: patch })
    else props.onShape(null)
  }

  // Round the handles too, so the bar never covers one.
  const outline = showing ? screenBounds(things, extent, view.cam) : null
  let around = outline
  if (around && handles.length > 0) {
    const xs = handles.map((h) => h.at.x)
    const ys = handles.map((h) => h.at.y)
    const x = Math.min(around.x, ...xs) - REACH
    const y = Math.min(around.y, ...ys) - REACH
    around = { x, y, w: Math.max(around.x + around.w, ...xs) + REACH - x, h: Math.max(around.y + around.h, ...ys) + REACH - y }
  }
  // A resting kettle's setter hangs below it (30 px of gap, about 180 of paper), so the bar keeps clear of that too.
  if (around && one?.kind === 'timer' && one.endsAt === null) {
    const unit = view.cam.z * one.scale
    const hang = SETTER_GAP * unit + SETTER_H * unit * setterScale(view.cam.z, one.scale) + SIDE
    around = { ...around, h: around.h + hang }
  }
  // On a wide screen the tool column stands down the left edge, and the bar keeps clear of it.
  const column = wide ? document.querySelector('.board-tools')?.getBoundingClientRect() : null
  // And the small map at the bottom right, with its list of areas.
  const map = wide ? document.querySelector('.board-minimap')?.getBoundingClientRect() : null
  // And Taper's line along the bottom.
  const line = document.querySelector('.taper-line')?.getBoundingClientRect()
  const avoid = [map, line].flatMap((r) => (r ? [{ x: r.x, y: r.y, w: r.width, h: r.height }] : []))
  const spot = around ? barSpot(around, bar, view, column ? column.right + SIDE : SIDE, avoid) : null
  const shared = things.length > 0 && things.every((t) => t.color === things[0].color) ? things[0].color : null
  // The turn handle hangs on a thin line from the middle of the top edge.
  let stalk: { from: Point; to: Point } | null = null
  const turnHandle = handles.find((h) => h.name === 'turn')
  if (one && turnHandle) {
    const box = extent(one)
    const c = centre(box)
    stalk = { from: toScreen(view.cam, turnAbout({ x: c.x, y: box.y - OUTLINE * one.scale }, c, one.turn)), to: turnHandle.at }
  }

  // Ink, string and areas alone give a loop nothing to gather, so none is offered.
  const onlyLoose = things.every((t) => LOOSE.has(t.kind))
  const nameButton = onlyLoose ? null : (
    <button type="button" className="board-bar-button" aria-label="Name this area" onClick={props.onNameArea}>
      <AreaIcon />
      <span>Name this area</span>
    </button>
  )
  const tidyButton = props.canTidy && (
    <button type="button" className="board-bar-button" aria-label="Tidy" onClick={props.onTidy}>
      <TidyIcon />
      <span>Tidy</span>
    </button>
  )
  const removeButton = (
    <button type="button" className="board-bar-button" aria-label="Remove" onClick={props.onRemove}>
      <FallIcon />
      <span>Remove</span>
    </button>
  )
  const layerButtons = (
    <>
      <button type="button" className="board-bar-button" aria-label="To front" title="To front" onClick={() => props.onLayer('front')}>
        <ToFrontIcon />
        {wide && <span>To front</span>}
      </button>
      <button type="button" className="board-bar-button" aria-label="To back" title="To back" onClick={() => props.onLayer('back')}>
        <ToBackIcon />
        {wide && <span>To back</span>}
      </button>
    </>
  )

  return (
    <div className="board-picked">
      {marquee && (
        <div
          className="board-marquee"
          style={{
            left: Math.min(marquee.from.x, marquee.to.x),
            top: Math.min(marquee.from.y, marquee.to.y),
            width: Math.abs(marquee.to.x - marquee.from.x),
            height: Math.abs(marquee.to.y - marquee.from.y),
          }}
        />
      )}
      {stalk && (
        <svg className="board-stalk" aria-hidden="true">
          <line x1={stalk.from.x} y1={stalk.from.y} x2={stalk.to.x} y2={stalk.to.y} />
        </svg>
      )}
      {handles.map(({ name, at }) => (
        <div
          key={name}
          className={`board-handle ${name}`}
          data-handle={name}
          aria-hidden="true"
          style={{ left: at.x - REACH, top: at.y - REACH, cursor: CURSORS[name] }}
          onPointerDown={grab(name)}
          onPointerMove={pull}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        >
          {/* A side's mark stands along the thing's edge as it is turned. */}
          <i style={name === 'w' || name === 'e' ? ({ '--turn': `${one!.turn}deg` } as CSSProperties) : undefined}>{name === 'turn' && <TurnIcon />}</i>
        </div>
      ))}
      {showing && spot && (
        <div ref={barRef} className="board-bar" role="toolbar" aria-label="What is picked out" style={{ left: spot.x, top: spot.y }}>
          <div className="board-bar-row">
            {COLORS.map(({ color, name }) => (
              <button
                key={color}
                type="button"
                className={`board-dot ${color}`}
                aria-label={name}
                title={name}
                aria-pressed={shared === color}
                onClick={() => props.onColor(color)}
              />
            ))}
            <span className="board-bar-rule" aria-hidden="true" />
            {layerButtons}
            {wide && (
              <>
                <span className="board-bar-rule" aria-hidden="true" />
                {tidyButton}
                {nameButton}
                {removeButton}
              </>
            )}
          </div>
          {!wide && (
            <>
              <div className="board-bar-row">
                <button type="button" className="board-bar-button" aria-pressed={selectMore} onClick={props.onSelectMore}>
                  <span>Select more</span>
                </button>
                {props.canTidy ? tidyButton : nameButton}
                {!props.canTidy && removeButton}
              </div>
              {/* Tidy takes a place in the second row, so the others share a third: three would not fit a narrow screen. */}
              {props.canTidy && (
                <div className="board-bar-row">
                  {nameButton}
                  {removeButton}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
