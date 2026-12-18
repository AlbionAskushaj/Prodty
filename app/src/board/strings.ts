import { boxOf, bounds, intersects } from './geometry'
import type { Patch } from './doc'
import { canFasten, round2, shiftString, stringEnds, strokeIn } from './ink'
import type { SizeBook } from './measure'
import type { Box, Point, Thing } from './types'
import type { BoardSnapshot } from './view'

export type StringThing = Extract<Thing, { kind: 'string' }>
/** A string's two ends as drawn. */
export type Ends = { a: Point; b: Point }
/** Things being carried, and how far in world units. */
export type Carry = { ids: Set<string>; offset: Point } | null

/**
 * Where a string's ends are drawn now: each tied end at its thing's edge, as the thing is drawn
 * (reshaped, or carried by `carry`), and the string's own free ends carried with it. Null while a
 * thing it is tied to is not standing.
 */
export function endsOf(s: StringThing, byId: Map<string, Thing>, sizes: SizeBook, shape?: (t: Thing) => Thing, carry?: Carry): Ends | null {
  const by = (id: string) => (carry?.ids.has(id) ? carry.offset : null)
  const own = by(s.id)
  const line = own ? shiftString(s, own.x, own.y) : s
  return stringEnds(line, (id) => {
    const t = byId.get(id)
    if (!t || t.fallen || !canFasten(t.kind)) return null
    const drawn = shape ? shape(t) : t
    const box = boxOf(drawn, sizes)
    const o = by(id)
    return { box: o ? { ...box, x: box.x + o.x, y: box.y + o.y } : box, turn: drawn.turn }
  })
}

export const lineBox = ({ a, b }: Ends): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(1, Math.abs(a.x - b.x)), h: Math.max(1, Math.abs(a.y - b.y)) })

/** Where a thing lies in the world. A string has no box of its own: it is the box round its ends. */
export function extentOf(t: Thing, byId: Map<string, Thing>, sizes: SizeBook): Box | null {
  if (t.kind !== 'string') return boxOf(t, sizes)
  const ends = endsOf(t, byId, sizes)
  return ends ? lineBox(ends) : null
}

export function contentOf(snap: BoardSnapshot, sizes: SizeBook): Box | null {
  return bounds(snap.things.flatMap((t) => extentOf(t, snap.byId, sizes) ?? []))
}

/** Moved by world units. A string's free ends move with it; an end tied to a thing stays tied. */
export function movedBy(t: Thing, dx: number, dy: number): Patch {
  const at = { x: round2(t.x + dx), y: round2(t.y + dy) }
  return t.kind === 'string' ? { ...at, ...shiftString(t, dx, dy) } : at
}

/**
 * Whether a marquee takes a thing. Ink counts only where its ink is, and an area only when the marquee
 * reaches its edge, so sweeping round a few cards inside a loop does not take the loop as well.
 */
export function caught(t: Thing, m: Box, box: Box): boolean {
  if (!intersects(m, box)) return false
  if (t.kind === 'stroke') return strokeIn(t, m)
  if (t.kind === 'area') return !(m.x > box.x && m.y > box.y && m.x + m.w < box.x + box.w && m.y + m.h < box.y + box.h)
  return true
}
