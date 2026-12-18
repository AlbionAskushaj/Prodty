import type { Patch } from './doc'
import { boxOf, centre, contains, turnedBounds } from './geometry'
import { round2 } from './ink'
import type { SizeBook } from './measure'
import { tidy, TIDY_GAP } from './tidy'
import type { Box, Thing, ThingKind } from './types'

/** What tidying arranges. Ink, string and areas stay where they are. */
const TIDYABLE: ReadonlySet<ThingKind> = new Set<ThingKind>(['card', 'writing', 'checklist', 'picture', 'link', 'timer'])

const tidyable = (t: Thing) => !t.fallen && TIDYABLE.has(t.kind)

/** Whether there are two or more things for tidying to arrange. */
export const canTidy = (things: Thing[]): boolean => things.filter(tidyable).length >= 2

/** What tidying would do: the moves, and the areas whose things it left alone for want of room. */
export interface TidyPlan {
  patches: Record<string, Patch>
  /** Ids of areas too small to hold their things once tidied. Their things are not moved. */
  crowded: string[]
}

/**
 * The moves that tidy things up, as patches: only for what moves, and only x and y, so a thing's turn
 * and scale are never touched. Each thing is placed by the upright box a person sees it fill, turned
 * or not. With `picked`, those things are one group. With null, the whole board: the things inside
 * each area are a group of their own (the smallest area round a thing's middle is its area), and the
 * things outside every area another, so nothing is tidied out of its area sideways. An area's rows
 * wrap at its right edge, and everywhere else at `room`, so a heap spreads into rows a screen can show.
 * An area that would not hold its things once tidied is left as it is, and named in `crowded`: tidying
 * never takes a thing out of its area, and a second tidy never finds more to do.
 */
export function planTidy(things: Thing[], picked: ReadonlySet<string> | null, sizes: SizeBook, room = Infinity): TidyPlan {
  const standing = things.filter((t) => tidyable(t) && (!picked || picked.has(t.id)))
  const seen = new Map<string, Box>(standing.map((t) => [t.id, turnedBounds(boxOf(t, sizes), t.turn)]))

  const groups = new Map<string, Thing[]>()
  const areas = things
    .filter((t) => t.kind === 'area' && !t.fallen)
    .map((t) => ({ id: t.id, box: boxOf(t, sizes) }))
    .sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)
  if (picked) groups.set('', standing)
  else {
    for (const t of standing) {
      const mid = centre(seen.get(t.id)!)
      const key = areas.find((a) => contains(a.box, mid))?.id ?? ''
      groups.set(key, [...(groups.get(key) ?? []), t])
    }
  }

  const patches: Record<string, Patch> = {}
  const crowded: string[] = []
  for (const [key, group] of groups) {
    if (group.length < 2) continue
    // A row in an area stops at the area's right edge and carries on below, so it does not run out of its loop.
    const area = areas.find((a) => a.id === key)
    const left = Math.min(...group.map((t) => seen.get(t.id)!.x))
    const width = area ? area.box.x + area.box.w - left : room
    const spot = tidy(group.map((t) => ({ id: t.id, box: seen.get(t.id)! })), TIDY_GAP, width)
    if (area && !group.every((t) => {
      const b = seen.get(t.id)!
      return contains(area.box, { x: spot[t.id].x + b.w / 2, y: spot[t.id].y + b.h / 2 })
    })) {
      crowded.push(area.id)
      continue
    }
    for (const t of group) {
      const was = seen.get(t.id)!
      const dx = spot[t.id].x - was.x
      const dy = spot[t.id].y - was.y
      if (Math.abs(dx) < 0.005 && Math.abs(dy) < 0.005) continue
      patches[t.id] = { x: round2(t.x + dx), y: round2(t.y + dy) }
    }
  }
  return { patches, crowded }
}
