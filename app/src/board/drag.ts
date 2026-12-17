import { intersects } from './geometry'
import type { Box, Point } from './types'

/** Smaller than this a thing is too small to find again. */
export const MIN_SCALE = 0.2
/** Narrower than this a line of words is a letter wide. */
export const MIN_WIDTH = 80
const SNAP = 15

export type Corner = 'nw' | 'ne' | 'sw' | 'se'
export type Side = 'w' | 'e'

/**
 * A new scale and place for a thing whose world box is `box`, its corner dragged to `pointer`.
 * The scale follows how far the pointer reaches along the diagonal from the opposite corner, which stays put.
 */
export function scaleFromCorner(box: Box, corner: Corner, pointer: Point, scale: number): { x: number; y: number; scale: number } {
  const west = corner === 'nw' || corner === 'sw'
  const north = corner === 'nw' || corner === 'ne'
  const kept = { x: west ? box.x + box.w : box.x, y: north ? box.y + box.h : box.y }
  const dx = west ? -box.w : box.w
  const dy = north ? -box.h : box.h
  const along = ((pointer.x - kept.x) * dx + (pointer.y - kept.y) * dy) / (dx * dx + dy * dy || 1)
  const next = Math.max(MIN_SCALE, scale * along)
  const ratio = next / scale
  const w = box.w * ratio
  const h = box.h * ratio
  return { x: west ? kept.x - w : kept.x, y: north ? kept.y - h : kept.y, scale: next }
}

/** Smaller than this an area cannot hold anything. */
const MIN_AREA = 80

/** A new box for an area whose corner is dragged to `pointer`: width and height change freely, the opposite corner stays put. */
export function resizeFromCorner(box: Box, corner: Corner, pointer: Point): Box {
  const west = corner === 'nw' || corner === 'sw'
  const north = corner === 'nw' || corner === 'ne'
  const kept = { x: west ? box.x + box.w : box.x, y: north ? box.y + box.h : box.y }
  const w = Math.max(MIN_AREA, west ? kept.x - pointer.x : pointer.x - kept.x)
  const h = Math.max(MIN_AREA, north ? kept.y - pointer.y : pointer.y - kept.y)
  return { x: west ? kept.x - w : kept.x, y: north ? kept.y - h : kept.y, w, h }
}

/** A new wrap width (before scaling) and place for a side dragged to `pointer`. The other side stays put. */
export function widthFromSide(box: Box, side: Side, pointer: Point, scale: number): { x: number; w: number } {
  if (side === 'e') return { x: box.x, w: Math.max(MIN_WIDTH, (pointer.x - box.x) / scale) }
  const east = box.x + box.w
  const w = Math.max(MIN_WIDTH, (east - pointer.x) / scale)
  return { x: east - w * scale, w }
}

/** Degrees, 0 with the handle straight up from the centre and 90 to its right. */
export function turnTo(centre: Point, pointer: Point, snap: boolean): number {
  const deg = (Math.atan2(pointer.x - centre.x, centre.y - pointer.y) * 180) / Math.PI
  // Rounding can give -0, which is still straight up.
  return snap ? Math.round(deg / SNAP) * SNAP || 0 : deg
}

/** Every thing the marquee touches, in the order given. A marquee drawn backwards is the same box. */
export function inMarquee(marquee: Box, things: { id: string; box: Box }[]): string[] {
  const area = {
    x: Math.min(marquee.x, marquee.x + marquee.w),
    y: Math.min(marquee.y, marquee.y + marquee.h),
    w: Math.abs(marquee.w),
    h: Math.abs(marquee.h),
  }
  return things.filter((t) => intersects(area, t.box)).map((t) => t.id)
}

/** A point turned by `deg` degrees about `about`, clockwise on the screen as CSS turns. */
export function turnAbout(p: Point, about: Point, deg: number): Point {
  const r = (deg * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  const dx = p.x - about.x
  const dy = p.y - about.y
  return { x: about.x + dx * cos - dy * sin, y: about.y + dx * sin + dy * cos }
}

/**
 * How far to shift a thing's box so a turned thing keeps the point it is dragged from still on the
 * screen. The box changed from `was` to `now` about its own middle; `still` is a point of the unturned
 * box that the change kept in place.
 */
export function keepTurned(was: Box, now: Box, still: Point, deg: number): Point {
  const before = turnAbout(still, { x: was.x + was.w / 2, y: was.y + was.h / 2 }, deg)
  const after = turnAbout(still, { x: now.x + now.w / 2, y: now.y + now.h / 2 }, deg)
  return { x: before.x - after.x, y: before.y - after.y }
}
