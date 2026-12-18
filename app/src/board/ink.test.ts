import { describe, expect, it } from 'vitest'
import { canFasten, loopBounds, readTap, loopPath, PEN, stringEnds, stringPath, strokeBox, strokeIn, strokePath, thin, turnedEdge, shiftString } from './ink'
import type { Box, Point, Thing } from './types'

/** Every number in an SVG path, in order. */
const numbers = (d: string) => (d.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g) ?? []).map(Number)
/** The points a path passes through: the pairs after each command letter's numbers. */
const pairs = (d: string): Point[] => {
  const n = numbers(d)
  const out: Point[] = []
  for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i], y: n[i + 1] })
  return out
}

describe('ink', () => {
  it('thin keeps the first and last points and drops crowded ones', () => {
    // A line of points 0.5 apart, then one far point.
    const points: number[] = []
    for (let i = 0; i <= 10; i++) points.push(i * 0.5, 0, 0.5)
    points.push(20, 0, 0.7)
    const out = thin(points, 1.5)
    expect(out.length % 3).toBe(0)
    expect(out.slice(0, 3)).toEqual([0, 0, 0.5])
    expect(out.slice(-3)).toEqual([20, 0, 0.7])
    // Kept points stand at least 1.5 apart, save the last, which is always kept.
    for (let i = 3; i < out.length - 3; i += 3) expect(Math.hypot(out[i] - out[i - 3], out[i + 1] - out[i - 2])).toBeGreaterThanOrEqual(1.5)
    expect(out.length / 3).toBeLessThan(points.length / 3)
    // A single point stays a single point.
    expect(thin([4, 5, 0.5], 1.5)).toEqual([4, 5, 0.5])
    expect(thin([], 1.5)).toEqual([])
  })

  it('strokePath is a closed path of finite numbers', () => {
    const points: number[] = []
    for (let i = 0; i < 40; i++) points.push(i * 6, Math.sin(i / 4) * 30, 0.5)
    for (const real of [false, true]) {
      const d = strokePath(points, real)
      expect(d.startsWith('M')).toBe(true)
      expect(d.trim().endsWith('Z')).toBe(true)
      const n = numbers(d)
      expect(n.length).toBeGreaterThan(10)
      expect(n.every(Number.isFinite)).toBe(true)
      expect(d).not.toMatch(/NaN|Infinity/)
    }
  })

  it('a single point still makes a path', () => {
    const d = strokePath([30, 40, 0.5], false)
    expect(d.startsWith('M')).toBe(true)
    expect(d.trim().endsWith('Z')).toBe(true)
    const p = pairs(d)
    expect(p.length).toBeGreaterThan(2)
    // A dot round the point, about the pen's size.
    for (const q of p) expect(Math.hypot(q.x - 30, q.y - 40)).toBeLessThanOrEqual(PEN.size)
    expect(d).not.toMatch(/NaN|Infinity/)
  })

  it('strokeBox bounds every point', () => {
    const points = [10, 20, 0.5, -30, 45, 0.5, 80, -5, 0.9]
    const box = strokeBox(points)
    for (let i = 0; i < points.length; i += 3) {
      expect(points[i]).toBeGreaterThan(box.x)
      expect(points[i]).toBeLessThan(box.x + box.w)
      expect(points[i + 1]).toBeGreaterThan(box.y)
      expect(points[i + 1]).toBeLessThan(box.y + box.h)
    }
    // And the ink drawn round them: every point of the outline is inside too.
    for (const q of pairs(strokePath(points, true))) {
      expect(q.x).toBeGreaterThanOrEqual(box.x)
      expect(q.x).toBeLessThanOrEqual(box.x + box.w)
      expect(q.y).toBeGreaterThanOrEqual(box.y)
      expect(q.y).toBeLessThanOrEqual(box.y + box.h)
    }
  })

  it('stringPath starts at a and ends at b', () => {
    const a = { x: 10, y: 20 }
    const b = { x: 310, y: 120 }
    const p = pairs(stringPath(a, b))
    expect(p[0]).toEqual(a)
    expect(p[p.length - 1]).toEqual(b)
    // The curve's control point stands off the straight line by 8% of the length.
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    expect(Math.hypot(p[1].x - mid.x, p[1].y - mid.y)).toBeCloseTo(length * 0.08, 5)
    expect(stringPath(a, a)).not.toMatch(/NaN/)
  })

  it('loopBounds holds every point of loopPath, for any seed, and is not far from tight', () => {
    for (const b of [{ x: 100, y: 50, w: 600, h: 300 }, { x: 0, y: 0, w: 200, h: 900 }, { x: -50, y: -50, w: 120, h: 90 }, { x: 400, y: 0, w: 500, h: 400 }] as Box[]) {
      const g = loopBounds(b)
      let reach = 0
      for (let seed = 0; seed < 40; seed++) {
        for (const q of pairs(loopPath(b, seed))) {
          expect(q.x, `x seed ${seed}`).toBeGreaterThanOrEqual(g.x - 0.01)
          expect(q.x).toBeLessThanOrEqual(g.x + g.w + 0.01)
          expect(q.y).toBeGreaterThanOrEqual(g.y - 0.01)
          expect(q.y).toBeLessThanOrEqual(g.y + g.h + 0.01)
          reach = Math.max(reach, q.x - b.x - b.w)
        }
      }
      // The loop does get near the bounds, so they are not a loose guess.
      expect(reach).toBeGreaterThan((g.x + g.w - b.x - b.w) * 0.8)
    }
  })

  it('loopPath is the same for the same seed and encloses the box', () => {
    const box: Box = { x: 100, y: 50, w: 600, h: 300 }
    expect(loopPath(box, 7)).toBe(loopPath(box, 7))
    expect(loopPath(box, 7)).not.toBe(loopPath(box, 8))
    const d = loopPath(box, 7)
    expect(d.startsWith('M')).toBe(true)
    expect(d.trim().endsWith('Z')).toBe(true)
    // Each curve bulges out from the line between its ends, so if the polygon through the points on the
    // curve holds the box's corners and middle, so does the loop. Tried on wide, tall and small boxes.
    for (const [b, seed] of [[box, 7], [{ x: 0, y: 0, w: 200, h: 900 }, 3], [{ x: -50, y: -50, w: 120, h: 90 }, 11]] as [Box, number][]) {
      const onCurve = pairs(loopPath(b, seed)).filter((_, i) => i % 2 === 0)
      const inside = (q: Point) => {
        let hit = false
        for (let i = 0, j = onCurve.length - 1; i < onCurve.length; j = i++) {
          const pi = onCurve[i], pj = onCurve[j]
          if ((pi.y > q.y) !== (pj.y > q.y) && q.x < ((pj.x - pi.x) * (q.y - pi.y)) / (pj.y - pi.y) + pi.x) hit = !hit
        }
        return hit
      }
      for (const q of [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x, y: b.y + b.h }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x + b.w / 2, y: b.y + b.h / 2 }]) expect(inside(q)).toBe(true)
    }
    const p = pairs(d)
    // But not far out: it hugs the box, a fifth of its size at most.
    for (const q of p) {
      expect(q.x).toBeGreaterThan(box.x - box.w * 0.2)
      expect(q.x).toBeLessThan(box.x + box.w * 1.2)
      expect(q.y).toBeGreaterThan(box.y - box.h * 0.2)
      expect(q.y).toBeLessThan(box.y + box.h * 1.2)
    }
  })
})

const base = { scale: 1, turn: 0, layer: 1, color: 'plain' as const, by: 'me', at: '' }

describe('string', () => {
  it('fastens to cards, writing, checklists, pictures, links and timers only', () => {
    for (const kind of ['card', 'writing', 'checklist', 'picture', 'link', 'timer'] as const) expect(canFasten(kind)).toBe(true)
    for (const kind of ['stroke', 'string', 'area'] as const) expect(canFasten(kind)).toBe(false)
  })

  it('an end on a turned box meets its turned edge', () => {
    const box = { x: 0, y: 0, w: 200, h: 100 }
    // Unturned: straight right meets the right side.
    expect(turnedEdge(box, 0, { x: 500, y: 50 })).toEqual({ x: 200, y: 50 })
    // Turned a quarter: the box stands 100 wide and 200 tall about its middle, so right meets x 150.
    const p = turnedEdge(box, 90, { x: 500, y: 50 })
    expect(p.x).toBeCloseTo(150, 6)
    expect(p.y).toBeCloseTo(50, 6)
  })

  it('ends meet the edges of the things they are fastened to, and free ends stay put', () => {
    const boxes: Record<string, Box> = { a: { x: 0, y: 0, w: 100, h: 100 }, b: { x: 400, y: 0, w: 100, h: 100 } }
    const find = (id: string) => (boxes[id] ? { box: boxes[id], turn: 0 } : null)
    const s = { from: { thing: 'a', x: 50, y: 50 }, to: { thing: 'b', x: 450, y: 50 } }
    expect(stringEnds(s, find)).toEqual({ a: { x: 100, y: 50 }, b: { x: 400, y: 50 } })
    const free = { from: { thing: 'a', x: 50, y: 50 }, to: { x: 50, y: 400 } }
    expect(stringEnds(free, find)).toEqual({ a: { x: 50, y: 100 }, b: { x: 50, y: 400 } })
    // Fastened to something that is not standing: not drawn.
    expect(stringEnds({ from: { thing: 'gone', x: 0, y: 0 }, to: { x: 9, y: 9 } }, find)).toBeNull()
  })

  it('moving a string moves its free ends only', () => {
    const s = { from: { thing: 'a', x: 50, y: 50 }, to: { x: 10, y: 20 } }
    expect(shiftString(s, 5, -5)).toEqual({ from: { thing: 'a', x: 50, y: 50 }, to: { x: 15, y: 15 } })
  })
})

describe('strokeIn', () => {
  const stroke = (extra: object = {}): Thing =>
    ({ ...base, id: 's', kind: 'stroke', x: 100, y: 100, w: 200, h: 200, points: [0, 0, 0.5, 200, 0, 0.5, 200, 200, 0.5, 0, 200, 0.5, 0, 0, 0.5], ...extra }) as Thing
  it('a box touches a stroke only where its ink is', () => {
    // Inside the loop, away from the ink: not touched.
    expect(strokeIn(stroke(), { x: 150, y: 150, w: 100, h: 100 })).toBe(false)
    // Over a corner of the ink.
    expect(strokeIn(stroke(), { x: 90, y: 90, w: 20, h: 20 })).toBe(true)
    // Scale is taken into account.
    expect(strokeIn(stroke({ scale: 2 }), { x: 490, y: 490, w: 20, h: 20 })).toBe(true)
  })
})

describe('readTap', () => {
  const stroke = { ...base, id: 's', kind: 'stroke', x: 0, y: 0, w: 10, h: 10, points: [] } as Thing
  const area = { ...base, id: 'a', kind: 'area', x: 0, y: 0, w: 100, h: 100, name: 'Chapter One' } as Thing
  const byId = new Map([['s', stroke], ['a', area]])

  it('far out, ink pressed over an area\'s name means the area, yet the ink acted on stays wordless', () => {
    const read = readTap(byId, 's', 'a')
    expect(read.tapped?.id).toBe('a')
    // With Shift or Select more the ink is what gets picked, so a second tap must never edit it.
    expect(read.wordless).toBe(true)
  })

  it('an area tapped for itself is not wordless', () => {
    expect(readTap(byId, 'a', null).wordless).toBe(false)
  })
})
