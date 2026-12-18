import { describe, expect, it } from 'vitest'
import { intersects } from './geometry'
import { tidy } from './tidy'
import type { Box } from './types'

/** A small seeded generator, so the random boxes are the same on every run. */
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

/** Twelve boxes heaped on one another in a space too small for them. */
function pile(seed: number): { id: string; box: Box }[] {
  const rand = seeded(seed)
  return Array.from({ length: 12 }, (_, i) => ({
    id: `t${i}`,
    box: { x: Math.round(rand() * 300), y: Math.round(rand() * 200), w: 80 + Math.round(rand() * 220), h: 40 + Math.round(rand() * 160) },
  }))
}

const moved = (things: { id: string; box: Box }[], to: Record<string, { x: number; y: number }>) => things.map((t) => ({ id: t.id, box: { ...t.box, ...to[t.id] } }))
const SEEDS = [1, 2, 3, 7, 42, 99, 2024, 31337]

describe('tidy', () => {
  it('nothing overlaps afterwards', () => {
    for (const seed of SEEDS) {
      const after = moved(pile(seed), tidy(pile(seed)))
      for (let i = 0; i < after.length; i++) for (let j = i + 1; j < after.length; j++) expect(intersects(after[i].box, after[j].box), `seed ${seed}: ${after[i].id} and ${after[j].id}`).toBe(false)
    }
  })

  it('keeps reading order', () => {
    for (const seed of SEEDS) {
      const before = pile(seed)
      const after = moved(before, tidy(before))
      // The order a person reads them in: top to bottom by row, then left to right.
      const reading = (things: { id: string; box: Box }[]) => {
        const rows: { id: string; box: Box }[][] = []
        let bottom = -Infinity
        for (const t of [...things].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)) {
          if (rows.length > 0 && t.box.y < bottom) {
            rows[rows.length - 1].push(t)
            bottom = Math.max(bottom, t.box.y + t.box.h)
          } else {
            rows.push([t])
            bottom = t.box.y + t.box.h
          }
        }
        return rows.flatMap((row) => row.sort((a, b) => a.box.x - b.box.x).map((t) => t.id))
      }
      expect(reading(after)).toEqual(reading(before))
    }
  })

  it("keeps the group's top-left corner", () => {
    for (const seed of SEEDS) {
      const before = pile(seed)
      const after = moved(before, tidy(before))
      const corner = (things: { box: Box }[]) => ({ x: Math.min(...things.map((t) => t.box.x)), y: Math.min(...things.map((t) => t.box.y)) })
      expect(corner(after)).toEqual(corner(before))
    }
  })

  it('tidying twice changes nothing more', () => {
    for (const seed of SEEDS) {
      const once = moved(pile(seed), tidy(pile(seed)))
      expect(tidy(once)).toEqual(Object.fromEntries(once.map((t) => [t.id, { x: t.box.x, y: t.box.y }])))
    }
  })

  it('one thing alone does not move', () => {
    expect(tidy([{ id: 'a', box: { x: 40, y: 70, w: 200, h: 100 } }])).toEqual({ a: { x: 40, y: 70 } })
    expect(tidy([])).toEqual({})
  })

  it('leaves the gap between neighbours, and takes a different gap when told', () => {
    const two = [{ id: 'a', box: { x: 0, y: 0, w: 100, h: 50 } }, { id: 'b', box: { x: 10, y: 10, w: 100, h: 50 } }]
    expect(tidy(two)).toEqual({ a: { x: 0, y: 0 }, b: { x: 132, y: 0 } })
    expect(tidy(two, 10)).toEqual({ a: { x: 0, y: 0 }, b: { x: 110, y: 0 } })
  })

  it('stacks a second row under the first when heights do not overlap', () => {
    const rows = [{ id: 'a', box: { x: 0, y: 0, w: 100, h: 50 } }, { id: 'b', box: { x: 0, y: 200, w: 100, h: 80 } }, { id: 'c', box: { x: 300, y: 210, w: 100, h: 30 } }]
    expect(tidy(rows)).toEqual({ a: { x: 0, y: 0 }, b: { x: 0, y: 82 }, c: { x: 132, y: 82 } })
  })

  it('carries on in another row when a row would run wider than the room it is given', () => {
    const three = [{ id: 'a', box: { x: 0, y: 0, w: 100, h: 50 } }, { id: 'b', box: { x: 10, y: 5, w: 100, h: 80 } }, { id: 'c', box: { x: 20, y: 10, w: 100, h: 50 } }]
    expect(tidy(three, 32, 250)).toEqual({ a: { x: 0, y: 0 }, b: { x: 132, y: 0 }, c: { x: 0, y: 112 } })
    // Still tidy, and tidy once is tidy for good.
    const once = moved(three, tidy(three, 32, 250))
    expect(tidy(once, 32, 250)).toEqual(Object.fromEntries(once.map((t) => [t.id, { x: t.box.x, y: t.box.y }])))
    // A box wider than the room still stands somewhere.
    expect(tidy([{ id: 'w', box: { x: 5, y: 5, w: 900, h: 20 } }], 32, 100)).toEqual({ w: { x: 5, y: 5 } })
  })

  it('steps right, past boxes that stay where they are, and keeps the gap from them', () => {
    const two = [{ id: 'a', box: { x: 0, y: 0, w: 100, h: 50 } }, { id: 'b', box: { x: 10, y: 10, w: 100, h: 50 } }]
    const wall: Box = { x: 200, y: -20, w: 80, h: 200 }
    expect(tidy(two, 32, Infinity, [wall])).toEqual({ a: { x: 0, y: 0 }, b: { x: 312, y: 0 } })
    // Obstacles are optional, and none means no change.
    expect(tidy(two, 32, Infinity, [])).toEqual(tidy(two))
  })
})

