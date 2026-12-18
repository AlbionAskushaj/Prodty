import type { Box, Point } from './types'

/** (x, y) is the world point at the view's top-left corner; z is the zoom. */
export interface Camera { x: number; y: number; z: number }
export interface View { w: number; h: number }

// Low enough that a phone can see the whole first sheet at once.
export const MIN_ZOOM = 0.05
export const MAX_ZOOM = 4

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export function toScreen(cam: Camera, p: Point): Point {
  return { x: (p.x - cam.x) * cam.z, y: (p.y - cam.y) * cam.z }
}

export function toWorld(cam: Camera, s: Point): Point {
  return { x: s.x / cam.z + cam.x, y: s.y / cam.z + cam.y }
}

export function panBy(cam: Camera, dxScreen: number, dyScreen: number): Camera {
  return { x: cam.x - dxScreen / cam.z, y: cam.y - dyScreen / cam.z, z: cam.z }
}

/** `at` is in screen pixels; the world point under it stays under it. */
export function zoomAt(cam: Camera, at: Point, factor: number): Camera {
  const z = clamp(cam.z * factor, MIN_ZOOM, MAX_ZOOM)
  const world = toWorld(cam, at)
  return { x: world.x - at.x / z, y: world.y - at.y / z, z }
}

export function fit(box: Box, view: View, pad = 80, maxZoom = 1): Camera {
  const room = Math.min((view.w - pad * 2) / box.w, (view.h - pad * 2) / box.h)
  const z = clamp(Math.min(room, maxZoom), MIN_ZOOM, MAX_ZOOM)
  return {
    x: box.x + box.w / 2 - view.w / (2 * z),
    y: box.y + box.h / 2 - view.h / (2 * z),
    z,
  }
}

/** The centre of the view may reach the sheet's edge, never go past it. */
export function clampToSheet(cam: Camera, sheet: Box, view: View): Camera {
  const halfW = view.w / (2 * cam.z)
  const halfH = view.h / (2 * cam.z)
  const ux = cam.x + halfW
  const uy = cam.y + halfH
  const cx = clamp(ux, sheet.x, sheet.x + sheet.w)
  const cy = clamp(uy, sheet.y, sheet.y + sheet.h)
  // Compare centres, not corners: adding and taking away halfW can round, and a camera that did not move must stay the same object.
  if (cx === ux && cy === uy) return cam
  return { x: cx - halfW, y: cy - halfH, z: cam.z }
}

// How far to slide along one axis, in screen pixels, so [lo, hi] sits inside [from, to]
function slide(lo: number, hi: number, from: number, to: number): number {
  if (hi - lo > to - from) return lo - from
  if (lo < from) return lo - from
  if (hi > to) return hi - to
  return 0
}

/** `visible` is in screen pixels (the part of the view not under the keyboard). Pans only, by the least amount. */
export function keepInView(cam: Camera, box: Box, visible: Box, margin = 24): Camera {
  const tl = toScreen(cam, { x: box.x, y: box.y })
  const dx = slide(tl.x, tl.x + box.w * cam.z, visible.x + margin, visible.x + visible.w - margin)
  const dy = slide(tl.y, tl.y + box.h * cam.z, visible.y + margin, visible.y + visible.h - margin)
  if (dx === 0 && dy === 0) return cam
  return { x: cam.x + dx / cam.z, y: cam.y + dy / cam.z, z: cam.z }
}

/**
 * What the controls keep for themselves at each edge of the view, in screen pixels: the leaf's buttons
 * along the top, the tool column down a wide screen's left, the small map and zoom buttons down its
 * right, and his line (with a phone's round buttons) along the bottom.
 */
const CONTROLS_ROOM = {
  wide: { top: 64, left: 150, right: 204, bottom: 64 },
  phone: { top: 68, left: 12, right: 12, bottom: 64 },
}

/** The part of the view no control covers, in screen pixels. What is meant to be seen goes inside it. */
export function clearFrame(view: View, wide: boolean): Box {
  const room = wide ? CONTROLS_ROOM.wide : CONTROLS_ROOM.phone
  return {
    x: room.left,
    y: room.top,
    w: Math.max(0, view.w - room.left - room.right),
    h: Math.max(0, view.h - room.top - room.bottom),
  }
}

/** As `fit`, but into the clear part of the view, so nothing framed lies under a control. */
export function fitClear(box: Box, view: View, wide: boolean, pad: number, maxZoom: number): Camera {
  const f = clearFrame(view, wide)
  const cam = fit(box, { w: f.w, h: f.h }, pad, maxZoom)
  return { ...cam, x: cam.x - f.x / cam.z, y: cam.y - f.y / cam.z }
}

/** Zoom moves on a log scale so a glide feels even. */
export function between(a: Camera, b: Camera, t: number): Camera {
  if (t <= 0) return { ...a }
  if (t >= 1) return { ...b }
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z * Math.pow(b.z / a.z, t),
  }
}

export function worldTransform(cam: Camera): string {
  return `translate(${-cam.x * cam.z}px, ${-cam.y * cam.z}px) scale(${cam.z})`
}
