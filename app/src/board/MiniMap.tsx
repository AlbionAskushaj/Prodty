import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { JSX, PointerEvent as ReactPointerEvent } from 'react'
import type { Camera } from './camera'
import { CompassIcon } from './icons'
import { centredOn, frameOf, fromMap, MAP_H, MAP_W, toMap, viewRect } from './minimap'
import type { Frame } from './minimap'
import type { SizeBook } from './measure'
import { endsOf, extentOf } from './strings'
import type { StringThing } from './strings'
import type { BoardColor, Box, Thing } from './types'
import type { BoardSnapshot } from './view'

/** The board's own colours, as the canvas needs them. */
const PAPER = '#e9d2a0'
const SEPIA = '#3a2a1c'
const MARK: Record<BoardColor, string> = { plain: SEPIA, gold: '#e3b548', rust: '#c8532c', moss: '#6f7d3c' }
/** A mark is never smaller than this, so every thing can be found. */
const LEAST = 3
/** Sizes are measured as things are drawn, after the things themselves change; this catches them. */
const REDRAW_AFTER_MS = 400

interface MiniMapProps {
  snap: BoardSnapshot
  sheet: Box
  sizes: SizeBook
  /** Trails the camera by a moment; the rectangle also follows it directly while the map is dragged. */
  view: { cam: Camera; w: number; h: number }
  camera: { get(): Camera; set(cam: Camera): void }
  onArea(id: string): void
  onHome(): void
}

/** Draws the sheet and a small mark for each thing. Only called when things change, never for the camera. */
function drawMarks(canvas: HTMLCanvasElement, snap: BoardSnapshot, frame: Frame, sheet: Box, sizes: SizeBook) {
  const ratio = window.devicePixelRatio || 1
  if (canvas.width !== MAP_W * ratio) {
    canvas.width = MAP_W * ratio
    canvas.height = MAP_H * ratio
  }
  const c = canvas.getContext('2d')
  if (!c) return
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, MAP_W, MAP_H)
  const tl = toMap(frame, sheet)
  c.fillStyle = PAPER
  c.fillRect(tl.x, tl.y, sheet.w * frame.s, sheet.h * frame.s)
  c.lineWidth = 1
  c.strokeStyle = SEPIA
  c.strokeRect(tl.x + 0.5, tl.y + 0.5, sheet.w * frame.s - 1, sheet.h * frame.s - 1)

  // Areas first, as on the paper, so what is inside them shows over them.
  const ordered = [...snap.things.filter((t) => t.kind === 'area'), ...snap.things.filter((t) => t.kind !== 'area')]
  for (const t of ordered) {
    if (t.kind === 'string') {
      const ends = endsOf(t as StringThing, snap.byId, sizes)
      if (!ends) continue
      const a = toMap(frame, ends.a)
      const b = toMap(frame, ends.b)
      c.globalAlpha = 0.6
      c.strokeStyle = SEPIA
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(b.x, b.y)
      c.stroke()
      continue
    }
    const box = extentOf(t, snap.byId, sizes)
    if (!box) continue
    const p = toMap(frame, box)
    const w = Math.max(LEAST, box.w * frame.s)
    const h = Math.max(LEAST - 1, box.h * frame.s)
    if (t.kind === 'area') {
      c.globalAlpha = 0.55
      c.strokeStyle = SEPIA
      c.strokeRect(p.x + 0.5, p.y + 0.5, w - 1, h - 1)
    } else {
      c.globalAlpha = t.kind === 'stroke' ? 0.45 : 0.9
      c.fillStyle = MARK[t.color]
      c.fillRect(p.x, p.y, w, h)
    }
  }
  c.globalAlpha = 1
}

/**
 * The small map at the bottom right of a wide screen: the sheet, a mark for each thing, and the part
 * you are looking at. Pressing or dragging on it moves the view there; the compass flies back to your
 * notes; area names above it fly to the area. The marks are drawn only when things change, and the
 * view's rectangle is moved with a transform.
 */
export function MiniMap({ snap, sheet, sizes, view, camera, onArea, onHome }: MiniMapProps): JSX.Element {
  const frame = useMemo(() => frameOf(sheet), [sheet])
  const canvas = useRef<HTMLCanvasElement>(null)
  const rect = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const dragging = useRef<number | null>(null)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    drawMarks(el, snap, frame, sheet, sizes)
    const later = window.setTimeout(() => drawMarks(el, snap, frame, sheet, sizes), REDRAW_AFTER_MS)
    return () => clearTimeout(later)
  }, [snap, frame, sheet, sizes])

  const place = (cam: Camera, w: number, h: number) => {
    const el = rect.current
    if (!el) return
    const r = viewRect(frame, cam, { w, h })
    el.style.width = `${r.w}px`
    el.style.height = `${r.h}px`
    el.style.transform = `translate(${r.x}px, ${r.y}px)`
  }
  useLayoutEffect(() => place(view.cam, view.w, view.h))

  const go = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = surface.current?.getBoundingClientRect()
    if (!r) return
    const at = fromMap(frame, { x: e.clientX - r.left, y: e.clientY - r.top })
    const next = centredOn(camera.get(), view, at)
    camera.set(next)
    // The board's own view trails the camera; the rectangle follows at once.
    place(camera.get(), view.w, view.h)
  }
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragging.current = e.pointerId
    go(e)
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current === e.pointerId) go(e)
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current === e.pointerId) dragging.current = null
  }

  // The wheel scrolls the list, and does not move the paper behind it.
  const list = useRef<HTMLUListElement>(null)
  const hasAreas = snap.things.some((t) => t.kind === 'area' && t.name.trim() !== '')
  useEffect(() => {
    const el = list.current
    if (!el) return
    const keep = (e: WheelEvent) => e.stopPropagation()
    el.addEventListener('wheel', keep)
    return () => el.removeEventListener('wheel', keep)
  }, [hasAreas])

  // Named areas, by name. A long list scrolls inside its own few rows, never up the whole screen.
  const areas = snap.things
    .filter((t): t is Thing & { kind: 'area' } => t.kind === 'area' && t.name.trim() !== '')
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <div className="board-control board-minimap" role="group" aria-label="Small map">
      {areas.length > 0 && (
        <ul ref={list} className="board-minimap-areas" aria-label="Areas">
          {areas.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onArea(a.id)}>
                {a.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="board-minimap-frame">
        <div
          ref={surface}
          className="board-minimap-surface"
          style={{ width: MAP_W, height: MAP_H }}
          aria-label="Press or drag to move the view"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <canvas ref={canvas} aria-hidden="true" style={{ width: MAP_W, height: MAP_H }} />
          <div ref={rect} className="board-minimap-view" aria-hidden="true" />
        </div>
        <button type="button" className="board-minimap-compass" aria-label="Compass: fly to my notes" title="Back to my notes" onClick={onHome}>
          <CompassIcon />
        </button>
      </div>
    </div>
  )
}
