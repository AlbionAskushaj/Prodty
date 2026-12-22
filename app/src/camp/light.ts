import type { TreeColor } from '../state/types'
import camp from '../data/camp.json'

/** The rules of the valley that do not depend on how it is drawn. */

export type LayoutName = 'wide' | 'phone'
export type Kind = keyof typeof camp.layouts.wide.trees

const KIND_OF: Record<TreeColor, Kind> = {
  rust: 'oak',
  moss: 'willow',
  gold: 'birch',
  teal: 'pine',
  rose: 'cherry',
  violet: 'wisteria',
}

/** A tree's colour decides what kind of tree it is, and each kind has one place of its own. */
export function kindOf(color: TreeColor): Kind {
  return KIND_OF[color] ?? 'oak'
}

const WINDOWS_AT = [40, 100, 200, 350, 550, 800]

/** How many cottage windows have been lit by somebody moving back in: 0 to 6. */
export function windowsLit(embers: number): number {
  return WINDOWS_AT.filter((at) => embers >= at).length
}

/** The light as painted in the pictures is the light of this many embers. */
const PAINTED_AT = 420
const rise = (embers: number) => 470 + 22 * Math.sqrt(Math.max(embers, 0))

/** How far the light reaches, where 1 is the reach the pictures were painted with. Only ever grows with embers. */
export function reachOf(embers: number): number {
  return rise(embers) / rise(PAINTED_AT)
}

/** How dark something still is, 0 to 1, at a distance measured in the painted light's own radius. */
export function darkness(embers: number, distance: number): number {
  return Math.min(Math.max((distance / reachOf(embers) - 1.25) / 2.2, 0), 1)
}

export function pickLayout(width: number, height: number): LayoutName {
  return width < height ? 'phone' : 'wide'
}

/** How much of the bottom the bar and his words sit over, in screen pixels. */
function chromeHeight(name: LayoutName, height: number): number {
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
