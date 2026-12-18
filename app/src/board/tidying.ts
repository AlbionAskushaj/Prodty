import type { Patch } from './doc'
import { boxOf, centre, contains, turnedBounds } from './geometry'
import { loopBounds, round2 } from './ink'
import type { SizeBook } from './measure'
import { tidy, TIDY_GAP } from './tidy'
import type { Box, Thing, ThingKind } from './types'

/** What tidying arranges. Ink, string and areas stay where they are. */
const TIDYABLE: ReadonlySet<ThingKind> = new Set<ThingKind>(['card', 'writing', 'checklist', 'picture', 'link', 'timer'])

/** Less than this is rounding, not a move: positions are kept to 0.01, so tidying twice would otherwise find 0.01 to do. */
const MOVE_LEAST = 0.02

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
 * Areas are kept clear of as drawn (`loopBounds`), not by their box; what counts as inside one stays the box.
 * An area that would not hold its things once tidied is left as it is, and named in `crowded`: tidying
 * never takes a thing out of its area, and a second tidy never finds more to do. Each group also keeps
 * its tidy gap from what it does not tidy: the outside group from every area and every other thing, an
 * area's group from the areas inside it and the groups already laid, a selection from the things not picked.
 */
export function planTidy(things: Thing[], picked: ReadonlySet<string> | null, sizes: SizeBook, room = Infinity): TidyPlan {
  const every = things.filter(tidyable)
  const seen = new Map<string, Box>(every.map((t) => [t.id, turnedBounds(boxOf(t, sizes), t.turn)]))
  const standing = every.filter((t) => !picked || picked.has(t.id))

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
  // Where things end up (or stay): what a later group has to keep clear of.
  const final = new Map(seen)
  const settled = new Set<string>()
  // Smallest area first, so what lies inside a smaller area is laid before the larger one's rows come near it.
  for (const key of [...areas.map((a) => a.id), '']) {
    const group = groups.get(key)
    if (!group) continue
    const ids = new Set(group.map((t) => t.id))
    const area = areas.find((a) => a.id === key)
    if (group.length >= 2) {
      // A row in an area stops at the area's right edge and carries on below, so it does not run out of its loop.
      const left = Math.min(...group.map((t) => seen.get(t.id)!.x))
      const width = area ? area.box.x + area.box.w - left : room
      // What stays put and must be kept clear of. A selection is the person's own choice and keeps to the
      // things that are not picked; an area keeps off the areas inside it and off what is settled; the rest of the board keeps off every area and every other thing.
      let obstacles: Box[]
      if (picked) obstacles = every.filter((t) => !ids.has(t.id)).map((t) => final.get(t.id)!)
      else if (area) {
        const inside = (o: Box) => o.x >= area.box.x && o.y >= area.box.y && o.x + o.w <= area.box.x + area.box.w && o.y + o.h <= area.box.y + area.box.h
        obstacles = [...areas.filter((o) => o.id !== key && inside(o.box)).map((o) => loopBounds(o.box)), ...[...settled].map((id) => final.get(id)!)]
      } else obstacles = [...areas.map((o) => loopBounds(o.box)), ...every.filter((t) => !ids.has(t.id)).map((t) => final.get(t.id)!)]
      const spot = tidy(group.map((t) => ({ id: t.id, box: seen.get(t.id)! })), TIDY_GAP, width, obstacles)
      if (area && !group.every((t) => {
        const b = seen.get(t.id)!
        return contains(area.box, { x: spot[t.id].x + b.w / 2, y: spot[t.id].y + b.h / 2 })
      })) {
        crowded.push(area.id)
      } else {
        for (const t of group) {
          const was = seen.get(t.id)!
          const dx = spot[t.id].x - was.x
          const dy = spot[t.id].y - was.y
          final.set(t.id, { ...was, x: spot[t.id].x, y: spot[t.id].y })
          if (Math.abs(dx) < MOVE_LEAST && Math.abs(dy) < MOVE_LEAST) continue
          patches[t.id] = { x: round2(t.x + dx), y: round2(t.y + dy) }
        }
      }
    }
    for (const id of ids) settled.add(id)
  }
  return { patches, crowded }
}
