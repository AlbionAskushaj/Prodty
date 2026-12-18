import { between, clampToSheet } from './camera'
import type { Camera, View } from './camera'
import { FIRST_SHEET } from './types'
import type { Box } from './types'

const VIEW_EVERY_MS = 120
const STILL_AFTER_MS = 150
export const FLY_MS = 450

/** How far past the screen things are kept drawn, as a share of the view. A wide screen's is already hundreds of pixels. */
export const cullMargin = (view: View): number => (view.w >= 760 ? 0.3 : 0.5)

/**
 * Whether the drawn set must be refreshed now: the camera has travelled half the margin (in screen
 * pixels, on either axis) since the view React last heard of, or the zoom has grown the view by as much.
 */
export function needsRefresh(told: Camera, cam: Camera, view: View, margin: number): boolean {
  const half = margin / 2
  if (Math.abs(cam.x - told.x) * cam.z > half * view.w) return true
  if (Math.abs(cam.y - told.y) * cam.z > half * view.h) return true
  const grown = Math.max(told.z / cam.z, cam.z / told.z)
  return grown - 1 > half
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** What the motion needs from the page. Passed in so it can run without one. */
export interface MotionParts {
  onView(view: { cam: Camera; w: number; h: number }): void
  onStill(cam: Camera): void
  /** The screen's size before the board has measured itself. */
  size: View
  frame(step: (now: number) => void): number
  cancelFrame(id: number): void
  now(): number
  reducedMotion(): boolean
}

/** The page the motion moves, once it is there. */
export interface Stage {
  paint(cam: Camera): void
  setMoving(on: boolean): void
}

export interface Motion {
  get(): Camera
  size(): View
  /** Every camera change comes through here, and through the sheet's edge. Quiet changes do not count as moving. */
  place(next: Camera, quiet?: boolean): void
  set(next: Camera): void
  /** Resolves when the glide ends, whether it reaches its end or something else moves the camera first. */
  fly(to: Camera, ms?: number): Promise<void>
  /** A finger or the mouse is holding the paper, so it is still moving even when it is still. */
  hold(on: boolean): void
  resize(size: View): void
  mount(stage: Stage): void
  setSheet(sheet: Box): void
  stop(): void
}

/**
 * The live camera. It is painted straight onto the page; React hears of it through
 * `onView`, at most every 120 ms while moving and once when movement ends.
 */
export function createMotion(parts: MotionParts): Motion {
  let stage: Stage | null = null
  let sheet: Box = FIRST_SHEET
  let cam: Camera = { x: 0, y: 0, z: 1 }
  let size: View = parts.size
  let viewTimer: ReturnType<typeof setTimeout> | 0 = 0
  let stillTimer: ReturnType<typeof setTimeout> | 0 = 0
  let flyFrame = 0
  // Ends the current glide's promise. Whatever cuts a glide short calls it, so nobody waits on it for ever.
  let finish: (() => void) | null = null
  let held = false
  let flying = false
  // The camera React was last told of.
  let told: Camera = cam

  const refresh = () => {
    clearTimeout(viewTimer)
    viewTimer = 0
    told = cam
    parts.onView({ cam, ...size })
  }
  const settle = () => {
    stillTimer = 0
    // A glide counts as moving from start to end, however far apart its frames fall.
    if (held || flying) return
    stage?.setMoving(false)
    refresh()
    parts.onStill(cam)
  }
  const stir = () => {
    stage?.setMoving(true)
    clearTimeout(stillTimer)
    stillTimer = setTimeout(settle, STILL_AFTER_MS)
    if (!viewTimer) viewTimer = setTimeout(refresh, VIEW_EVERY_MS)
  }
  const place = (next: Camera, quiet = false) => {
    const kept = clampToSheet(next, sheet, size)
    const moved = kept.x !== cam.x || kept.y !== cam.y || kept.z !== cam.z
    if (moved) {
      cam = kept
      stage?.paint(kept)
    }
    if (quiet) refresh()
    else if (moved) {
      stir()
      // Not only on the timer: a fast pan, coast or flight must not outrun what is drawn.
      if (needsRefresh(told, cam, size, cullMargin(size))) refresh()
    }
  }
  const stopFlying = () => {
    parts.cancelFrame(flyFrame)
    const done = finish
    finish = null
    done?.()
    if (!flying) return
    flying = false
    clearTimeout(stillTimer)
    stillTimer = setTimeout(settle, STILL_AFTER_MS)
  }
  const fly = (to: Camera, ms = FLY_MS) =>
    new Promise<void>((resolve) => {
      stopFlying()
      const from = cam
      if (ms <= 0 || parts.reducedMotion()) {
        place(to)
        resolve()
        return
      }
      const t0 = parts.now()
      flying = true
      finish = resolve
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / ms)
        place(between(from, to, easeInOut(t)))
        if (t < 1) flyFrame = parts.frame(step)
        else stopFlying()
      }
      flyFrame = parts.frame(step)
    })

  return {
    get: () => cam,
    size: () => size,
    place,
    fly,
    set(next) {
      stopFlying()
      place(next)
    },
    hold(on) {
      held = on
      clearTimeout(stillTimer)
      if (on) stage?.setMoving(true)
      else stillTimer = setTimeout(settle, STILL_AFTER_MS)
    },
    resize(next) {
      const was = size
      size = next
      // Keep the middle of the screen where it was.
      place({ x: cam.x + (was.w - next.w) / (2 * cam.z), y: cam.y + (was.h - next.h) / (2 * cam.z), z: cam.z }, true)
    },
    mount(next) {
      stage = next
      stage.paint(cam)
    },
    setSheet(next) {
      sheet = next
    },
    stop() {
      stopFlying()
      clearTimeout(viewTimer)
      // Leaving mid-movement still keeps where you were.
      if (stillTimer) parts.onStill(cam)
      clearTimeout(stillTimer)
    },
  }
}
