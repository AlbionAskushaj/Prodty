import type { Camera, View } from './camera'
import type { SizeBook } from './measure'
import { estimateSize } from './measure'
import type { Box, Point, Thing } from './types'

/** One map cell. */
export const CELL = 800
/** Room the sheet keeps around the things on it. */
export const SHEET_MARGIN = 1200

/** The unturned box in world units, scale applied. */
export function boxOf(thing: Thing, sizes: SizeBook): Box {
  const size = sizes.get(thing.id) ?? estimateSize(thing)
  return { x: thing.x, y: thing.y, w: size.w * thing.scale, h: size.h * thing.scale }
}

export function bounds(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const b of boxes) {
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y)
    x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Boxes that only share an edge do not intersect. */
export function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** Whether `inner` lies wholly inside `outer`. */
export function within(inner: Box, outer: Box): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h
}

export function contains(box: Box, p: Point): boolean {
  return p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h
}

export function centre(box: Box): Point {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 }
}

/** The world the view shows, grown on every side by `grow` times the view's size. */
export function viewBox(cam: Camera, view: View, grow = 0): Box {
  const w = view.w / cam.z
  const h = view.h / cam.z
  return { x: cam.x - w * grow, y: cam.y - h * grow, w: w * (1 + grow * 2), h: h * (1 + grow * 2) }
}

/** The sheet only grows: things plus a margin, joined with what it was, edges pushed out to whole cells. */
export function sheetFor(content: Box | null, current: Box): Box {
  if (!content) return current
  const x0 = Math.floor(Math.min(current.x, content.x - SHEET_MARGIN) / CELL) * CELL
  const y0 = Math.floor(Math.min(current.y, content.y - SHEET_MARGIN) / CELL) * CELL
  const x1 = Math.ceil(Math.max(current.x + current.w, content.x + content.w + SHEET_MARGIN) / CELL) * CELL
  const y1 = Math.ceil(Math.max(current.y + current.h, content.y + content.h + SHEET_MARGIN) / CELL) * CELL
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** The upright box round a box turned by `deg` degrees about its middle: what a person sees it fill. */
export function turnedBounds(box: Box, deg: number): Box {
  if (!deg) return box
  const r = (deg * Math.PI) / 180
  const cos = Math.abs(Math.cos(r))
  const sin = Math.abs(Math.sin(r))
  const w = box.w * cos + box.h * sin
  const h = box.w * sin + box.h * cos
  const c = centre(box)
  return { x: c.x - w / 2, y: c.y - h / 2, w, h }
}

/** Where a line from the box's centre toward a point leaves the box. */
export function edgePoint(box: Box, toward: Point): Point {
  const c = centre(box)
  const dx = toward.x - c.x
  const dy = toward.y - c.y
  if (dx === 0 && dy === 0) return c
  const tx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx)
  const ty = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy)
  const t = Math.min(tx, ty)
  return { x: c.x + dx * t, y: c.y + dy * t }
}

/** Ids of the others whose centres lie inside the area. */
export function carried(area: Box, others: { id: string; box: Box }[]): string[] {
  return others.filter(o => contains(area, centre(o.box))).map(o => o.id)
}
