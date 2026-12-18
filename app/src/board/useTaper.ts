import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { clearFrame, toScreen } from './camera'
import type { Camera, View } from './camera'
import { centre, viewBox, within } from './geometry'
import type { SizeBook } from './measure'
import type { Motion } from './motion'
import { contentOf, extentOf } from './strings'
import type { Box, Point } from './types'
import type { BoardSnapshot } from './view'

/** His height in world units, and his width as his picture (455 by 900) has it. */
export const TAPER_H = 200
export const TAPER_W = Math.round((TAPER_H * 455) / 900)
/** The flame in his lantern, from his top-left: where an ember lands and his light is centred. */
export const LANTERN = { x: TAPER_W * 0.6, y: TAPER_H * 0.17 }
/** His two pools of lighter paper, by radius. */
export const POOLS = [240, 150]
/** The scrap beside him, at its widest, in world units, and its gap from him. */
export const SCRAP_W = 260
export const SCRAP_GAP = 10

const START_GAP = 140
const FOLLOW_GAP = 60
const FOLLOW_FROM = 700
const EMPTY_START: Point = { x: -180, y: 120 }
/** When there is no room beside the notes, he stands this far under them. */
const UNDER_GAP = 60
/** He stands with his top a little above the top of what he is beside, so his lantern is level with it. */
const LIFT = 20
const GLIDE_MS = 700
/** How high each of his two small bobs lifts him, in world units. */
const BOB = 7
/** Under this zoom his words are too small to read on the paper, so they show above his line. */
const READABLE_ZOOM = 0.5

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export const taperBox = (at: Point): Box => ({ x: at.x, y: at.y, w: TAPER_W, h: TAPER_H })

/** Beside a box: `gap` to its left, or to its right when the left would be off the sheet. */
export function taperBeside(box: Box, gap: number, sheet: Box): Point {
  const y = box.y - LIFT
  const left = box.x - gap - TAPER_W
  return left < sheet.x ? { x: box.x + box.w + gap, y } : { x: left, y }
}

/** Where he stands when the board opens: beside the notes, or a set spot on an empty board. */
export function taperStart(notes: Box | null, sheet: Box): Point {
  return notes ? taperBeside(notes, START_GAP, sheet) : EMPTY_START
}

/** Whether all of him is inside `clear`, a box in screen pixels. */
export function seenIn(at: Point, cam: Camera, clear: Box): boolean {
  const tl = toScreen(cam, at)
  return within({ x: tl.x, y: tl.y, w: TAPER_W * cam.z, h: TAPER_H * cam.z }, clear)
}

/**
 * He is always in the first view. Beside the notes if that is in it; on a narrow screen, where it is not,
 * under the notes' left corner; failing both, the left-middle of the clear part of the view.
 */
export function firstSpot(start: Point, notes: Box | null, cam: Camera, clear: Box): Point {
  if (seenIn(start, cam, clear)) return start
  const under = notes ? { x: notes.x, y: notes.y + notes.h + UNDER_GAP } : null
  return under && seenIn(under, cam, clear) ? under : comeInSpot(cam, clear)
}

/** A thing just added or finished pulls him over when it is far from him, or he is not wholly in `view`. */
export function shouldFollow(at: Point, thing: Box, view: Box): boolean {
  const me = taperBox(at)
  const a = centre(me)
  const b = centre(thing)
  return Math.hypot(a.x - b.x, a.y - b.y) > FOLLOW_FROM || !within(me, view)
}

/** The left-middle of the part of the view the controls leave clear, as a world point for his top-left. */
export function comeInSpot(cam: Camera, clear: Box): Point {
  return { x: cam.x + (clear.x + 24) / cam.z, y: cam.y + (clear.y + clear.h / 2) / cam.z - TAPER_H / 2 }
}

/**
 * Where his words go: on the paper beside him while all of him is on screen and they can be read,
 * otherwise above his line. Beside him they go to his left, or his right when the left would run off
 * the clear part of the view.
 */
export function scrapPlace(at: Point, cam: Camera, view: View, clear: Box): { place: 'world' | 'line'; side: 'left' | 'right' } {
  const place = cam.z >= READABLE_ZOOM && within(taperBox(at), viewBox(cam, view)) ? 'world' : 'line'
  const left = toScreen(cam, at).x - (SCRAP_W + SCRAP_GAP) * cam.z
  return { place, side: left < clear.x ? 'right' : 'left' }
}

interface TaperParts {
  motion: Motion
  latest: RefObject<BoardSnapshot>
  sizes: SizeBook
  view: { cam: Camera; w: number; h: number }
  wide: boolean
}

export interface Taper {
  api: { comeIntoView(): Promise<void> }
  /** The two elements his glide moves: his light, and him with his scrap. */
  pools: RefObject<HTMLDivElement | null>
  body: RefObject<HTMLDivElement | null>
  /** Where his scrap is put when it lies on the paper. */
  slot: HTMLDivElement | null
  setSlot(el: HTMLDivElement | null): void
  place: 'world' | 'line'
  side: 'left' | 'right'
  /** Flies the camera to him. */
  goTo(): void
  /** He goes beside a thing the person added or finished, when it is far from him or he is out of sight. */
  follow(box: Box, sheet: Box): void
}

/**
 * Where he stands on the board. It is the screen's own, never part of the board: not kept, not undone,
 * not a thing. He is moved by transform, two elements and nothing else, so the things are never redrawn
 * for him.
 */
export function useTaper({ motion, latest, sizes, view, wide }: TaperParts): Taper {
  // Where he is drawn this frame, and where he stands or is going, for what is worked out on render.
  const [spot, setSpot] = useState<Point>(() => taperStart(contentOf(latest.current, sizes), latest.current.meta.sheet))
  const at = useRef(spot)
  const pools = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const frame = useRef(0)
  const arrived = useRef<(() => void) | null>(null)
  const isWide = useRef(wide)
  useLayoutEffect(() => {
    isWide.current = wide
  })

  const paint = useCallback((p: Point, bob = 0) => {
    at.current = p
    if (pools.current) pools.current.style.transform = `translate(${p.x}px, ${p.y}px)`
    if (body.current) body.current.style.transform = `translate(${p.x}px, ${p.y - bob}px)`
  }, [])
  // The first view has been chosen by now: he steps into it, without a glide.
  useLayoutEffect(() => {
    const first = firstSpot(at.current, contentOf(latest.current, sizes), motion.get(), clearFrame(motion.size(), isWide.current))
    paint(first)
    setSpot(first)
  }, [paint, latest, sizes, motion])

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current)
    const done = arrived.current
    arrived.current = null
    done?.()
  }, [])
  useEffect(() => stop, [stop])

  /** Resolves when he arrives, or when another glide takes over. */
  const glide = useCallback(
    (to: Point) =>
      new Promise<void>((resolve) => {
        stop()
        setSpot(to)
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          paint(to)
          resolve()
          return
        }
        const from = at.current
        const t0 = performance.now()
        arrived.current = resolve
        const step = (now: number) => {
          const t = Math.min(1, (now - t0) / GLIDE_MS)
          const e = easeInOut(t)
          // Two small bobs on the way.
          paint({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }, BOB * Math.abs(Math.sin(t * Math.PI * 2)))
          if (t < 1) frame.current = requestAnimationFrame(step)
          else stop()
        }
        frame.current = requestAnimationFrame(step)
      }),
    [paint, stop],
  )

  const follow = useCallback(
    (box: Box, sheet: Box) => {
      if (shouldFollow(at.current, box, viewBox(motion.get(), motion.size()))) void glide(taperBeside(box, FOLLOW_GAP, sheet))
    },
    [motion, glide],
  )

  const api = useMemo(
    () => ({
      comeIntoView() {
        const cam = motion.get()
        const clear = clearFrame(motion.size(), isWide.current)
        return seenIn(at.current, cam, clear) && !arrived.current ? Promise.resolve() : glide(comeInSpot(cam, clear))
      },
    }),
    [motion, glide],
  )

  const goTo = useCallback(() => {
    const cam = motion.get()
    const size = motion.size()
    const clear = clearFrame(size, isWide.current)
    const z = cam.z < READABLE_ZOOM ? 1 : cam.z
    const c = centre(taperBox(at.current))
    void motion.fly({ x: c.x - (clear.x + clear.w / 2) / z, y: c.y - (clear.y + clear.h / 2) / z, z })
  }, [motion])

  const { place, side } = scrapPlace(spot, view.cam, view, clearFrame(view, wide))
  return { api, pools, body, slot, setSlot, place, side, goTo, follow }
}

/** What the person adds, or finishes editing, is what he goes to. */
export function useTaperFollow(follow: Taper['follow'], snap: BoardSnapshot, editing: string | null, sizes: SizeBook): void {
  const known = useRef(new Set(snap.things.map((t) => t.id)))
  const wasEditing = useRef(editing)
  useEffect(() => {
    const added = snap.things.filter((t) => !known.current.has(t.id))
    known.current = new Set(snap.things.map((t) => t.id))
    const finished = wasEditing.current !== editing ? wasEditing.current : null
    wasEditing.current = editing
    const thing = added[added.length - 1] ?? (finished ? snap.byId.get(finished) : undefined)
    const box = thing && !thing.fallen ? extentOf(thing, snap.byId, sizes) : null
    if (box) follow(box, snap.meta.sheet)
  }, [snap, editing, sizes, follow])
}
