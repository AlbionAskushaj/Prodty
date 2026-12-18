import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { clearFrame, toScreen } from './camera'
import type { Camera, View } from './camera'
import { centre, intersects, viewBox, within } from './geometry'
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
/** Its top beside him, under his top: level with his lantern. Above him, its gap from his head. */
const SCRAP_TOP = LANTERN.y - 10
const ABOVE_GAP = 8
/** Its size until it has been measured. */
const SCRAP_SIZE = { w: SCRAP_W, h: 90 }
/** Where his scrap lies on the paper, in the order it is tried. */
export type ScrapSide = 'left' | 'right' | 'above'
const SIDES: ScrapSide[] = ['left', 'right', 'above']

const START_GAP = 140
const FOLLOW_GAP = 60
const FOLLOW_FROM = 700
const EMPTY_START: Point = { x: -180, y: 120 }
/** When there is no room beside the notes, he stands this far under them. */
const UNDER_GAP = 60
/** He stands with his top a little above the top of what he is beside, so his lantern is level with it. */
const LIFT = 20
const GLIDE_MS = 700
/** How long after a change to the thing being written its new size is read. */
const GROWN_AFTER_MS = 250
/** How high each of his two small bobs lifts him, in world units. */
const BOB = 7
/** Under this zoom his words are too small to read on the paper, so they show above his line. */
const READABLE_ZOOM = 0.5

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export const taperBox = (at: Point): Box => ({ x: at.x, y: at.y, w: TAPER_W, h: TAPER_H })

const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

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

/** Where he could stand beside a box, in the order tried: to its left, to its right, under its left corner. None off the sheet. */
export function spotsBeside(box: Box, gap: number, sheet: Box): Point[] {
  const y = box.y - LIFT
  const all = [{ x: box.x - gap - TAPER_W, y }, { x: box.x + box.w + gap, y }, { x: box.x, y: box.y + box.h + gap }]
  return all.filter((p) => within(taperBox(p), sheet))
}

/** Spots all over `frame` (world units), nearest `from` first: the last places to look. */
export function spotsAcross(frame: Box, from: Point): Point[] {
  const out: Point[] = []
  const dx = Math.max(TAPER_W / 2, frame.w / 12)
  const dy = Math.max(TAPER_H / 4, frame.h / 10)
  for (let y = frame.y; y + TAPER_H <= frame.y + frame.h; y += dy) for (let x = frame.x; x + TAPER_W <= frame.x + frame.w; x += dx) out.push({ x, y })
  return out.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
}

/** How much of `things` a box covers, in world units squared. */
const covering = (box: Box, things: Box[]) => things.reduce((sum, t) => sum + overlapArea(box, t), 0)

/**
 * Where he stands: the first of `spots` inside `frame` (the clear part of the screen, in world units)
 * that is on none of the person's things. With none such, the one covering least of them, a spot inside
 * the frame always before one outside it; the earlier on a tie.
 */
export function freeSpot(spots: Point[], things: Box[], frame: Box): Point {
  let best = spots[0]
  let rank = [Infinity, Infinity]
  for (const p of spots) {
    const box = taperBox(p)
    const inside = within(box, frame)
    const covered = covering(box, things)
    if (inside && covered === 0) return p
    const r = [inside ? 0 : 1, covered]
    if (r[0] < rank[0] || (r[0] === rank[0] && r[1] < rank[1])) {
      best = p
      rank = r
    }
  }
  return best
}

/**
 * When the thing being written has grown: if it now meets him, the first of `spots` that is on no
 * thing and inside `frame`; null when it does not meet him, or when no such spot is free, so he stays.
 */
export function stepAside(at: Point, grown: Box, spots: Point[], things: Box[], frame: Box): Point | null {
  if (!intersects(taperBox(at), grown)) return null
  const to = freeSpot(spots, things, frame)
  const box = taperBox(to)
  return to && within(box, frame) && covering(box, things) === 0 ? to : null
}

/** The clear part of the screen at a camera, in world units. */
export function worldFrame(cam: Camera, clear: Box): Box {
  return { x: cam.x + clear.x / cam.z, y: cam.y + clear.y / cam.z, w: clear.w / cam.z, h: clear.h / cam.z }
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

/** His scrap's box on the paper, on one side of him. */
export function scrapBox(at: Point, side: ScrapSide, size: { w: number; h: number }): Box {
  if (side === 'left') return { x: at.x - SCRAP_GAP - size.w, y: at.y + SCRAP_TOP, ...size }
  if (side === 'right') return { x: at.x + TAPER_W + SCRAP_GAP, y: at.y + SCRAP_TOP, ...size }
  // Above, it starts at his left edge and reaches over his shoulder, away from the side the tools are on.
  return { x: at.x, y: at.y - ABOVE_GAP - size.h, ...size }
}

/**
 * Which side of him his scrap lies on, all in world terms: the first of left, right and above that is
 * inside the clear part of the view and on none of `things`. With none such, the one that covers least,
 * a side inside the clear part always before one outside it (under the tools, or off the screen).
 */
export function scrapSide(at: Point, size: { w: number; h: number }, clear: Box, things: Box[]): ScrapSide {
  let best: ScrapSide = SIDES[0]
  let rank = [Infinity, Infinity]
  for (const side of SIDES) {
    const box = scrapBox(at, side, size)
    const inside = within(box, clear)
    const covered = covering(box, things)
    if (covered === 0 && inside) return side
    const r = [inside ? 0 : 1, covered]
    if (r[0] < rank[0] || (r[0] === rank[0] && r[1] < rank[1])) {
      best = side
      rank = r
    }
  }
  return best
}

/**
 * Where his words go: on the paper beside him while all of him is on screen and they can be read,
 * otherwise above his line. On the paper they keep off the person's things and the controls.
 */
export function scrapPlace(at: Point, cam: Camera, view: View, clear: Box, size = SCRAP_SIZE, things: Box[] = []): { place: 'world' | 'line'; side: ScrapSide } {
  const place = cam.z >= READABLE_ZOOM && within(taperBox(at), viewBox(cam, view)) ? 'world' : 'line'
  return { place, side: scrapSide(at, size, worldFrame(cam, clear), things) }
}

interface TaperParts {
  motion: Motion
  latest: RefObject<BoardSnapshot>
  /** The board now: his scrap keeps off its things. */
  snap: BoardSnapshot
  sizes: SizeBook
  view: { cam: Camera; w: number; h: number }
  wide: boolean
}

export interface Taper {
  api: { comeIntoView(): Promise<void> }
  /** After a tidy: he steps beside what was tidied if he stands on a thing or out of sight where the camera will be. */
  tidied(bounds: Box, cam: Camera): void
  /** The thing being written grew to `box`: he steps aside if it now meets him and a free spot exists. */
  grew(box: Box, sheet: Box): void
  /** The two elements his glide moves: his light, and him with his scrap. */
  pools: RefObject<HTMLDivElement | null>
  body: RefObject<HTMLDivElement | null>
  /** Where his scrap is put when it lies on the paper. */
  slot: HTMLDivElement | null
  setSlot(el: HTMLDivElement | null): void
  place: 'world' | 'line'
  side: ScrapSide
  /** The scrap tells him its size on the paper. */
  scrapSized(size: { w: number; h: number }): void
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
export function useTaper({ motion, latest, snap, sizes, view, wide }: TaperParts): Taper {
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

  // The person's things, as he keeps off them. Read when he moves, never per camera frame.
  const things = useMemo(() => snap.things.flatMap((t) => (t.fallen ? [] : (extentOf(t, snap.byId, sizes) ?? []))), [snap, sizes])
  const standing = useRef(things)
  useLayoutEffect(() => {
    standing.current = things
  })
  /** The places to look, in order: `spots`, then where he comes into view, then all over the clear frame. */
  const candidates = useCallback(
    (spots: Point[], cam: Camera) => {
      const clear = clearFrame(motion.size(), isWide.current)
      const frame = worldFrame(cam, clear)
      const come = comeInSpot(cam, clear)
      return { list: [...spots, come, ...spotsAcross(frame, spots[0] ?? come)], frame }
    },
    [motion],
  )
  /** Where to stand, looking first at `spots`. */
  const choose = useCallback(
    (spots: Point[], cam: Camera) => {
      const { list, frame } = candidates(spots, cam)
      return freeSpot(list, standing.current, frame)
    },
    [candidates],
  )
  const onAThing = (p: Point) => standing.current.some((t) => intersects(taperBox(p), t))

  const follow = useCallback(
    (box: Box, sheet: Box) => {
      if (shouldFollow(at.current, box, viewBox(motion.get(), motion.size()))) void glide(choose(spotsBeside(box, FOLLOW_GAP, sheet), motion.get()))
    },
    [motion, glide, choose],
  )

  const api = useMemo(
    () => ({
      comeIntoView() {
        const cam = motion.get()
        const clear = clearFrame(motion.size(), isWide.current)
        return seenIn(at.current, cam, clear) && !onAThing(at.current) && !arrived.current ? Promise.resolve() : glide(choose([], cam))
      },
    }),
    [motion, glide, choose],
  )

  // A tidy moves the things under him; he looks once they have moved.
  const afterTidy = useRef<{ bounds: Box; cam: Camera } | null>(null)
  const tidied = useCallback((bounds: Box, cam: Camera) => {
    afterTidy.current = { bounds, cam }
  }, [])
  useEffect(() => {
    const was = afterTidy.current
    if (!was) return
    afterTidy.current = null
    const frame = worldFrame(was.cam, clearFrame(motion.size(), isWide.current))
    const me = taperBox(at.current)
    if (!onAThing(at.current) && within(me, frame)) return
    void glide(choose(spotsBeside(was.bounds, FOLLOW_GAP, latest.current.meta.sheet), was.cam))
  }, [things, motion, glide, choose, latest])

  // The card being written has grown. Its new size may not be in `standing` yet, so it is counted here.
  const grew = useCallback(
    (box: Box, sheet: Box) => {
      const { list, frame } = candidates(spotsBeside(box, FOLLOW_GAP, sheet), motion.get())
      const to = stepAside(at.current, box, list, [...standing.current, box], frame)
      if (to) void glide(to)
    },
    [candidates, motion, glide],
  )

  const goTo = useCallback(() => {
    const cam = motion.get()
    const size = motion.size()
    const clear = clearFrame(size, isWide.current)
    const z = cam.z < READABLE_ZOOM ? 1 : cam.z
    const c = centre(taperBox(at.current))
    void motion.fly({ x: c.x - (clear.x + clear.w / 2) / z, y: c.y - (clear.y + clear.h / 2) / z, z })
  }, [motion])

  // Worked out as he moves, as things change and as the camera settles: never per camera frame.
  const [scrapSize, setScrapSize] = useState(SCRAP_SIZE)
  const scrapSized = useCallback((s: { w: number; h: number }) => setScrapSize((p) => (Math.abs(p.w - s.w) < 2 && Math.abs(p.h - s.h) < 2 ? p : s)), [])
  const { place, side } = scrapPlace(spot, view.cam, view, clearFrame(view, wide), scrapSize, things)
  return { api, tidied, pools, body, slot, setSlot, place, side, scrapSized, goTo, follow, grew }
}

/** What the person adds, or finishes editing, is what he goes to; and what they are writing, if it grows onto him. */
export function useTaperFollow(follow: Taper['follow'], snap: BoardSnapshot, editing: string | null, sizes: SizeBook, grew: Taper['grew']): void {
  // A card's new height is measured after it is drawn, so its growth is read a moment after typing
  // pauses, and only a step taller than last read counts, so he does not hop on every key.
  const lastHeight = useRef<{ id: string; h: number } | null>(null)
  useEffect(() => {
    if (!editing) {
      lastHeight.current = null
      return
    }
    const later = window.setTimeout(() => {
      const thing = snap.byId.get(editing)
      const box = thing && !thing.fallen ? extentOf(thing, snap.byId, sizes) : null
      if (!box) return
      const was = lastHeight.current
      lastHeight.current = { id: editing, h: box.h }
      if (was?.id === editing && box.h > was.h + 1) grew(box, snap.meta.sheet)
    }, GROWN_AFTER_MS)
    return () => clearTimeout(later)
  }, [snap, editing, sizes, grew])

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
