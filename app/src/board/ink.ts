import { getStroke } from 'perfect-freehand'
import { turnAbout } from './drag'
import { centre, edgePoint, intersects } from './geometry'
import type { Box, Point, StringEnd, Thing, ThingKind } from './types'

/** The pen: a fine nib that swells and thins a little, as ink from a dip pen does. */
export const PEN = { size: 5, thinning: 0.55, smoothing: 0.5, streamline: 0.45 }

/** Points drawn without a real pen all carry this pressure; the nib then follows the speed instead. */
export const NO_PRESSURE = 0.5

/** What a string can be tied to. Ink, areas and other strings are not things to tie to. */
const FASTENS: ReadonlySet<ThingKind> = new Set<ThingKind>(['card', 'writing', 'checklist', 'picture', 'link', 'timer'])
export const canFasten = (kind: ThingKind): boolean => FASTENS.has(kind)

/**
 * A tap on thing `id`, with `named` the area whose name lies under the finger far out. `tapped` is what
 * the tap means when it flies. `wordless` is read from `id`, the thing picked or edited when it does not
 * fly: ink pressed over a name, with Shift or Select more, is still ink.
 */
export function readTap(byId: ReadonlyMap<string, Thing>, id: string, named: string | null): { tapped: Thing | undefined; wordless: boolean } {
  const acted = byId.get(id)
  return { tapped: byId.get(named ?? id), wordless: acted?.kind === 'stroke' || acted?.kind === 'string' }
}

/** Kinds that lie loose on the paper: they never push a new thing aside. */
export const LOOSE: ReadonlySet<ThingKind> = new Set<ThingKind>(['stroke', 'string', 'area'])

export const round2 = (n: number) => Math.round(n * 100) / 100

/** Drops triples closer than `minGap` to the one kept before; always keeps the first and last. */
export function thin(points: number[], minGap: number): number[] {
  if (points.length <= 3) return points.slice()
  const out = points.slice(0, 3)
  for (let i = 3; i < points.length - 3; i += 3) {
    const k = out.length - 3
    if (Math.hypot(points[i] - out[k], points[i + 1] - out[k + 1]) >= minGap) out.push(points[i], points[i + 1], points[i + 2])
  }
  out.push(...points.slice(-3))
  return out
}

/** The outline perfect-freehand draws round the points, as [x, y] pairs. */
function outline(points: number[], realPressure: boolean): number[][] {
  const input: number[][] = []
  for (let i = 0; i + 2 < points.length; i += 3) input.push([points[i], points[i + 1], points[i + 2]])
  return getStroke(input, { ...PEN, simulatePressure: !realPressure, last: true })
}

/** A closed SVG path from perfect-freehand's outline, its corners smoothed with quadratic curves. */
export function strokePath(points: number[], realPressure: boolean): string {
  const o = outline(points, realPressure).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
  if (o.length < 3) {
    // Nothing to outline: a round dot of the pen's size where the point is.
    const x = points[0] ?? 0
    const y = points[1] ?? 0
    const r = PEN.size / 2
    return `M ${round2(x - r)} ${round2(y)} A ${r} ${r} 0 1 0 ${round2(x + r)} ${round2(y)} A ${r} ${r} 0 1 0 ${round2(x - r)} ${round2(y)} Z`
  }
  const parts = [`M ${round2(o[0][0])} ${round2(o[0][1])} Q`]
  for (let i = 0; i < o.length; i++) {
    const [x0, y0] = o[i]
    const [x1, y1] = o[(i + 1) % o.length]
    parts.push(`${round2(x0)} ${round2(y0)} ${round2((x0 + x1) / 2)} ${round2((y0 + y1) / 2)}`)
  }
  parts.push('Z')
  return parts.join(' ')
}

/** The box round the points with room for the ink drawn over them. */
export function strokeBox(points: number[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i + 1 < points.length; i += 3) {
    x0 = Math.min(x0, points[i]); y0 = Math.min(y0, points[i + 1])
    x1 = Math.max(x1, points[i]); y1 = Math.max(y1, points[i + 1])
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 }
  // The widest the nib swells is under the pen's whole size each side.
  const pad = PEN.size
  return { x: Math.floor(x0 - pad), y: Math.floor(y0 - pad), w: Math.ceil(x1 - x0 + pad * 2) + 1, h: Math.ceil(y1 - y0 + pad * 2) + 1 }
}

/** Whether any of a stroke's ink, as it stands on the paper, crosses the box. */
export function strokeIn(thing: Thing, box: Box): boolean {
  if (thing.kind !== 'stroke') return false
  const p = thing.points
  const c = centre({ x: thing.x, y: thing.y, w: thing.w * thing.scale, h: thing.h * thing.scale })
  const at = (i: number) => turnAbout({ x: thing.x + p[i] * thing.scale, y: thing.y + p[i + 1] * thing.scale }, c, thing.turn)
  const grown = { x: box.x - PEN.size / 2, y: box.y - PEN.size / 2, w: box.w + PEN.size, h: box.h + PEN.size }
  let last = at(0)
  if (p.length <= 3) return intersects(grown, { x: last.x, y: last.y, w: 0.01, h: 0.01 })
  for (let i = 3; i + 1 < p.length; i += 3) {
    const next = at(i)
    if (segmentInBox(last, next, grown)) return true
    last = next
  }
  return false
}

/** Liang–Barsky: whether the segment from a to b passes through the box. */
function segmentInBox(a: Point, b: Point, box: Box): boolean {
  let t0 = 0, t1 = 1
  const dx = b.x - a.x, dy = b.y - a.y
  const edges: [number, number][] = [[-dx, a.x - box.x], [dx, box.x + box.w - a.x], [-dy, a.y - box.y], [dy, box.y + box.h - a.y]]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const t = q / p
    if (p < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 > t1) return false
  }
  return true
}

/** A gentle curve: its control point stands 8% of the length off to one side. */
export function stringPath(a: Point, b: Point): string {
  const dx = b.x - a.x, dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  const off = length * 0.08
  const c = length > 0 ? { x: (a.x + b.x) / 2 - (dy / length) * off, y: (a.y + b.y) / 2 + (dx / length) * off } : a
  return `M ${round2(a.x)} ${round2(a.y)} Q ${round2(c.x)} ${round2(c.y)} ${round2(b.x)} ${round2(b.y)}`
}

/** Where a line from a turned box's middle toward a point leaves it. */
export function turnedEdge(box: Box, turn: number, toward: Point): Point {
  const c = centre(box)
  if (!turn) return edgePoint(box, toward)
  return turnAbout(edgePoint(box, turnAbout(toward, c, -turn)), c, turn)
}

/** A thing a string end can find: its box as drawn, and its turn. */
export type Fastened = { box: Box; turn: number } | null

/**
 * The two ends as drawn: a fastened end meets its thing's edge, facing the other end; a free end is
 * its own point. Null when an end is fastened to a thing that is not standing, so the string is not drawn.
 */
export function stringEnds(s: { from: StringEnd; to: StringEnd }, find: (id: string) => Fastened): { a: Point; b: Point } | null {
  const fa = s.from.thing ? find(s.from.thing) : null
  const fb = s.to.thing ? find(s.to.thing) : null
  if ((s.from.thing && !fa) || (s.to.thing && !fb)) return null
  const anchorA = fa ? centre(fa.box) : { x: s.from.x, y: s.from.y }
  const anchorB = fb ? centre(fb.box) : { x: s.to.x, y: s.to.y }
  return {
    a: fa ? turnedEdge(fa.box, fa.turn, anchorB) : anchorA,
    b: fb ? turnedEdge(fb.box, fb.turn, anchorA) : anchorB,
  }
}

/** A string moved: its free ends move, and an end tied to a thing stays tied. */
export function shiftString(s: { from: StringEnd; to: StringEnd }, dx: number, dy: number): { from: StringEnd; to: StringEnd } {
  const move = (end: StringEnd): StringEnd => (end.thing ? end : { x: round2(end.x + dx), y: round2(end.y + dy) })
  return { from: move(s.from), to: move(s.to) }
}

/** A small seeded random, so a loop is drawn the same every time. */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Points round the loop. */
const LOOP_POINTS = 28
/** How square the loop is: 2 is an ellipse; higher hugs the box's corners more closely. */
const ROUNDNESS = 5

/** The most the wobble pushes a point out: each point swells by a share of up to this much. */
const LOOP_SWELL = 0.035
/** How far the loop's superellipse reaches from the middle, before the wobble, as half-width and half-height. */
function loopRadii(box: Box): { rx: number; ry: number } {
  const reach = 2 ** (1 / ROUNDNESS)
  return { rx: (box.w / 2) * reach + 6, ry: (box.h / 2) * reach + 6 }
}

/**
 * The box a loop drawn round `box` stays within, whatever its seed: the largest reach the wobble can give.
 * Anything this box does not meet is clear of the drawn line.
 */
export function loopBounds(box: Box): Box {
  const { rx, ry } = loopRadii(box)
  const c = centre(box)
  const ex = rx * (1 + LOOP_SWELL), ey = ry * (1 + LOOP_SWELL)
  return { x: c.x - ex, y: c.y - ey, w: ex * 2, h: ey * 2 }
}

/**
 * A slightly uneven closed loop around a box, as a pen would draw a region on a map. It passes
 * just outside the box's corners and swells and dips a little; the same seed gives the same loop.
 */
export function loopPath(box: Box, wobbleSeed: number): string {
  const rand = seeded(wobbleSeed)
  const c = centre(box)
  // A superellipse through the box's corners, then pushed out a little more by the wobble.
  const { rx, ry } = loopRadii(box)
  const start = rand() * Math.PI * 2
  const pts: Point[] = []
  for (let i = 0; i < LOOP_POINTS; i++) {
    const t = start + (i / LOOP_POINTS) * Math.PI * 2
    const cos = Math.cos(t), sin = Math.sin(t)
    const swell = 1 + rand() * LOOP_SWELL
    pts.push({
      x: c.x + Math.sign(cos) * Math.abs(cos) ** (2 / ROUNDNESS) * rx * swell,
      y: c.y + Math.sign(sin) * Math.abs(sin) ** (2 / ROUNDNESS) * ry * swell,
    })
  }
  // Smoothed through the midpoints, so every curve stays outside the box as its points do.
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const first = mid(pts[pts.length - 1], pts[0])
  const parts = [`M ${round2(first.x)} ${round2(first.y)}`]
  for (let i = 0; i < pts.length; i++) {
    const m = mid(pts[i], pts[(i + 1) % pts.length])
    parts.push(`Q ${round2(pts[i].x)} ${round2(pts[i].y)} ${round2(m.x)} ${round2(m.y)}`)
  }
  parts.push('Z')
  return parts.join(' ')
}
