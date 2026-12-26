import camp from '../data/camp.json'
import type { PlaceName } from '../tree/places'
import type { Placed } from './visits'

/** The rules of the valley that do not depend on how it is drawn. */

export type LayoutName = 'wide' | 'phone'

const WINDOWS_AT = [40, 100, 200, 350, 550, 800]

/** How many cottage windows have been lit by somebody moving back in: 0 to 6. */
export function windowsLit(embers: number): number {
  return WINDOWS_AT.filter((at) => embers >= at).length
}

const rise = (embers: number) => 470 + 22 * Math.sqrt(Math.max(embers, 0))

/** How far the light reaches, where 1 is the first night's. Only ever grows with embers. */
export function reachOf(embers: number): number {
  return rise(embers) / rise(0)
}

/** How near the fire something stands, 1 at the fire and 0 from `span` reaches away: what brightens trees and animals. */
export function nearness(layout: LayoutName, embers: number, x: number, y: number, span: number): number {
  const { fire, reach } = camp.layouts[layout]
  const grown = reachOf(embers)
  return Math.max(0, 1 - Math.hypot((x - fire[0]) / (reach[0] * grown), (y - fire[1]) / (reach[1] * grown)) / span)
}

export interface Stand {
  /** Its picture, in scene units. */
  x: number
  y: number
  w: number
  h: number
  /** The middle of its foot, and the foot itself. */
  mid: number
  foot: number
  /** How much mist hangs over it. */
  mist: number
  /** Where its name hangs, and how big it is lettered. */
  sign: { x: number; y: number; size: number }
}

/**
 * Where a tree stands, by the order it was planted in. The first gets the best place. On a phone, one or two trees
 * stand nearer and larger.
 */
export function standOf(layout: LayoutName, index: number, count: number, place: PlaceName): Stand {
  const plan = camp.layouts[layout]
  const slots = 'few' in plan && count <= 2 ? plan.few : plan.slots
  const [mid, foot, width, mist] = slots[index]
  const look: { ratio: number; sign: number; slim?: boolean } = camp.places[place]
  const w = look.slim ? width * 0.86 : width
  const h = w * look.ratio
  // A small tree on a phone carries its name higher, so its foot and the trees behind are still seen.
  const down = layout === 'phone' && w < 120 ? 0.5 : look.sign
  const size = Math.max(plan.sign * (w / plan.slots[0][2]) ** 0.3, layout === 'wide' ? 15 : 12.5)
  return { x: mid - w / 2, y: foot - h, w, h, mid, foot, mist, sign: { x: mid, y: foot - h * (1 - down), size } }
}

/** How big a leaf hangs on a tree this wide, in scene units. */
export function leafSize(layout: LayoutName, width: number): number {
  const plan = camp.layouts[layout]
  return Math.max(plan.leaf * (width / plan.slots[0][2]) ** 0.45, layout === 'wide' ? 13 : 9)
}

/** The hills begin here: earned stars and constellations stay above it. */
const HILLS: Record<LayoutName, number> = { wide: 250, phone: 320 }

/** How much of the window, from the top, is sky to hang stars in, in screen pixels. */
export function skyHeight(layout: LayoutName, view: Pick<Camera, 'top' | 'scale'>): number {
  return Math.max((HILLS[layout] - view.top) * view.scale, 40)
}

export interface Drawn {
  x: number
  y: number
  w: number
  h: number
  src: string
  mirrored: boolean
  /** Where its eyes are, as shares of its own picture: [x, y, width]. */
  eyes: number[][]
}

/** Where each animal stands in a layout, as a box in scene units. */
export function animalsOf(layout: LayoutName): Record<Placed, Drawn> {
  return Object.fromEntries(
    Object.entries(camp.layouts[layout].animals).map(([name, [mid, foot, w, mirrored]]) => {
      const { ratio, eyes } = camp.animals[name as keyof typeof camp.animals]
      const h = w * ratio
      return [name, { x: mid - w / 2, y: foot - h, w, h, src: `art/camp/${name}.webp`, mirrored: !!mirrored, eyes }]
    }),
  ) as Record<Placed, Drawn>
}

export function pickLayout(width: number, height: number): LayoutName {
  return width < height ? 'phone' : 'wide'
}

/** How much of the bottom the bar and his words sit over, in screen pixels. */
export function chromeHeight(name: LayoutName, height: number): number {
  return Math.min(name === 'wide' ? 150 : 170, height * 0.3)
}

export interface Camera {
  scale: number
  /** The part of the scene in view, in scene units. The sky goes on for ever above; the ground never runs out. */
  left: number
  top: number
  width: number
  height: number
}

/** Frame the camp for a window of any shape: the trees and the fire in view, and never a bare edge. */
export function frame(name: LayoutName, width: number, height: number): Camera {
  const { ground, focus, size } = camp.layouts[name]
  const painted = size[1]
  const [groundLeft, groundRight, groundBottom] = ground
  const [focusLeft, focusTop, focusRight, focusBottom] = focus
  const chrome = chromeHeight(name, height)
  // Close enough that there is no gap at the sides, and no closer than leaves room for sky.
  const scale = Math.max(
    width / (groundRight - groundLeft),
    Math.min(width / (focusRight - focusLeft), (height - chrome) / (focusBottom - focusTop), height / 640),
  )
  const w = width / scale
  const h = height / scale
  const left = Math.min(Math.max((focusLeft + focusRight - w) / 2, groundLeft), groundRight - w)
  const spare = h - (focusBottom - focusTop) - chrome / scale
  // The fire stands clear of the bar. With height to spare, half goes below it until the ground is where it was painted.
  const clear = focusBottom + chrome / scale
  const bottom = Math.min(spare > 0 ? Math.max(clear, Math.min(painted, clear + spare / 2)) : clear + spare * 0.4, groundBottom)
  return { scale, left, top: bottom - h, width: w, height: h }
}

/**
 * Which of a tree's tasks get a place on it. With more tasks than places the open ones come first, but whatever was
 * finished last keeps its blossom, because an ember may be about to fly from it.
 */
export function onTheTree<T extends { id: string; status: string; closedAt?: string }>(tasks: T[], places: number): T[] {
  if (tasks.length <= places) return tasks
  const done = tasks.filter((t) => t.status !== 'open').sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
  const open = tasks.filter((t) => t.status === 'open')
  const blossoms = done.slice(0, Math.max(1, places - open.length))
  const chosen = new Set([...blossoms, ...open.slice(0, places - blossoms.length)].map((t) => t.id))
  return tasks.filter((t) => chosen.has(t.id))
}

/** Roughly how wide a line of the camp's lettering is, in letter heights. */
function lettersWide(text: string): number {
  let total = 0
  for (const c of text) total += /[mwMW]/.test(c) ? 0.82 : /[iltjfr' ]/.test(c) ? 0.32 : /[A-Z]/.test(c) ? 0.66 : 0.48
  return total
}

export interface Board {
  x: number
  y: number
  size: number
  /** The widest it may be. A name that still does not fit ends in an ellipsis; its number always shows. */
  width: number
}

/**
 * Hang the name boards so that none is cut off by the window and none covers another: long names are lettered
 * smaller, then cut short, in whatever room their neighbours leave.
 */
export function hangSigns(
  signs: { name: string; count: number; x: number; y: number; size?: number }[],
  view: Pick<Camera, 'left' | 'width' | 'scale'>,
  name: LayoutName,
): Board[] {
  const least = (name === 'wide' ? 14 : 12.5) / view.scale
  const size = signs.map((s) => Math.max(s.size ?? (name === 'wide' ? 20 : 15), least))
  const smallest = size.map((own) => Math.min(own, Math.max(own * 0.78, 12.5 / view.scale)))
  const natural = signs.map((s, i) => (lettersWide(s.name) + (s.count ? 0.42 + String(s.count).length * 0.5 : 0) + 1.7) * size[i])
  const width = natural.map((w, i) => Math.min(w, size[i] * (name === 'wide' ? 10 : 7.6)))
  const place = (i: number) =>
    Math.min(Math.max(signs[i].x, view.left + width[i] / 2 + 5), view.left + view.width - width[i] / 2 - 5)
  // Narrowing one can move it back from the edge, so go round until nothing changes any more.
  for (let round = 0; round < 6; round++) {
    for (let i = 0; i < signs.length; i++) {
      for (let j = i + 1; j < signs.length; j++) {
        const tall = Math.max(size[i], size[j])
        if (Math.abs(signs[i].y - signs[j].y) > tall * 2.5) continue
        const share = 2 * Math.abs(place(i) - place(j)) - tall * 0.8
        if (width[i] + width[j] <= share) continue
        const [small, large] = width[i] < width[j] ? [i, j] : [j, i]
        width[small] = Math.min(width[small], share / 2)
        width[large] = share - width[small]
      }
    }
  }
  return signs.map((s, i) => ({
    x: place(i),
    y: s.y,
    width: width[i],
    size: Math.max(smallest[i], Math.min(size[i], (size[i] * width[i]) / natural[i])),
  }))
}

/**
 * How far a sign can be pressed above and below the middle of its board, in scene units. Its board is small, so it is
 * given a fingertip's worth of height; an animal standing in that spare room wins it, and the sign takes it from the
 * other side instead.
 */
export function pressReach(
  board: Board,
  press: number,
  animals: { x: number; y: number; w: number; h: number }[],
): { up: number; down: number } {
  const half = (board.size * 1.73) / 2
  const spare = Math.max(press / 2 - half, 0)
  const middle = board.y + half
  let [above, below] = [Infinity, Infinity]
  for (const a of animals) {
    if (a.x > board.x + board.width / 2 || a.x + a.w < board.x - board.width / 2) continue
    if (a.y + a.h / 2 > middle) below = Math.min(below, Math.max(a.y - middle - half, 0))
    else above = Math.min(above, Math.max(middle - half - a.y - a.h, 0))
  }
  return {
    up: half + Math.min(above, spare + Math.max(spare - below, 0)),
    down: half + Math.min(below, spare + Math.max(spare - above, 0)),
  }
}
