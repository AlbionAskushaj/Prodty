import type { Camera, View } from './camera'
import type { Box, Point } from './types'

/** The small map's size on the screen, border included. */
export const MAP_W = 180
export const MAP_H = 140
/** Bare paper kept round the sheet's outline, in map pixels. */
const MAP_PAD = 8

/** How the sheet sits in the small map: `s` map pixels to a world unit, from the top-left (ox, oy). */
export interface Frame { s: number; ox: number; oy: number }

/** The sheet, as large as it can be drawn, in the middle of the map. */
export function frameOf(sheet: Box, w = MAP_W, h = MAP_H, pad = MAP_PAD): Frame {
  const s = Math.min((w - pad * 2) / sheet.w, (h - pad * 2) / sheet.h)
  return { s, ox: (w - sheet.w * s) / 2 - sheet.x * s, oy: (h - sheet.h * s) / 2 - sheet.y * s }
}

export const toMap = (f: Frame, p: Point): Point => ({ x: p.x * f.s + f.ox, y: p.y * f.s + f.oy })
export const fromMap = (f: Frame, p: Point): Point => ({ x: (p.x - f.ox) / f.s, y: (p.y - f.oy) / f.s })

/** The part of the sheet the screen shows, in map pixels. */
export function viewRect(f: Frame, cam: Camera, view: View): Box {
  const tl = toMap(f, { x: cam.x, y: cam.y })
  return { x: tl.x, y: tl.y, w: (view.w / cam.z) * f.s, h: (view.h / cam.z) * f.s }
}

/** The camera that has a world point in the middle of the screen, at the zoom it has now. */
export function centredOn(cam: Camera, view: View, p: Point): Camera {
  return { x: p.x - view.w / (2 * cam.z), y: p.y - view.h / (2 * cam.z), z: cam.z }
}
