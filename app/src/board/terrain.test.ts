import { describe, expect, it } from 'vitest'
import { CELL } from './geometry'
import { cellsIn, terrainCell } from './terrain'
import type { TerrainCell } from './terrain'

const SEED = 20261217

/** Every number in a path, in order. Paths use absolute commands only, so they alternate x, y. */
function numbers(d: string): number[] {
  return (d.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|NaN|-?Infinity/gi) ?? []).map(Number)
}

function allWithin(d: string, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = numbers(d)
  for (let i = 0; i + 1 < n.length; i += 2) {
    if (n[i] < x0 || n[i] > x1 || n[i + 1] < y0 || n[i + 1] > y1) return false
  }
  return true
}

const PATHS = ['trees', 'peaks', 'shore', 'waves', 'trails', 'rivers'] as const
const sample = (seed: number, from: number, to: number): TerrainCell[] => {
  const out: TerrainCell[] = []
  for (let cy = from; cy <= to; cy++) for (let cx = from; cx <= to; cx++) out.push(terrainCell(seed, cx, cy))
  return out
}

describe('terrainCell', () => {
  it('the same seed and cell always draw the same land', () => {
    const a = terrainCell(SEED, 3, -2)
    terrainCell(SEED, 4, -2)
    terrainCell(SEED, 3, -1)
    terrainCell(7, 3, -2)
    expect(terrainCell(SEED, 3, -2)).toEqual(a)
  })

  it('different seeds draw different land', () => {
    const a = sample(1, -2, 2).map((c) => JSON.stringify(c))
    const b = sample(2, -2, 2).map((c) => JSON.stringify(c))
    expect(a).not.toEqual(b)
    expect(terrainCell(1, 0, 0)).not.toEqual(terrainCell(2, 0, 0))
  })

  it('every cell has something inked', () => {
    for (const c of sample(SEED, -5, 5)) {
      expect(PATHS.some((k) => c[k].length > 0), `cell ${c.cx},${c.cy}`).toBe(true)
    }
  })

  it('all four kinds of land turn up', () => {
    const kinds = new Set<string>()
    const counts: Record<string, number> = {}
    for (let i = 0; i < 200; i++) {
      const f = terrainCell(SEED, i % 20, Math.floor(i / 20)).feature
      kinds.add(f)
      counts[f] = (counts[f] ?? 0) + 1
    }
    expect([...kinds].sort()).toEqual(['forest', 'mountains', 'open', 'water'])
    // roughly the 40 / 25 / 15 / 20 split, with room for chance
    expect(counts.forest).toBeGreaterThan(50)
    expect(counts.water).toBeLessThan(60)
  })

  it('no path contains NaN or Infinity', () => {
    for (const c of sample(SEED, -5, 5)) {
      for (const k of PATHS) expect(c[k]).not.toMatch(/NaN|Infinity/)
    }
  })

  it('uses only absolute move, line and curve commands', () => {
    for (const c of sample(SEED, -3, 3)) {
      for (const k of PATHS) expect(c[k]).not.toMatch(/[^MLQCZ0-9.,\s-]/)
    }
  })

  it('a cell\'s own feature stays inside the cell', () => {
    for (const seed of [SEED, 1, 2, 3, 99]) {
      for (const c of sample(seed, -20, 19)) {
        const x0 = c.cx * CELL, y0 = c.cy * CELL
        for (const k of ['trees', 'peaks', 'shore', 'waves'] as const) {
          if (!allWithin(c[k], x0, y0, x0 + CELL, y0 + CELL)) throw new Error(`${k} leaves cell ${c.cx},${c.cy} of seed ${seed}`)
        }
      }
    }
  })

  it('trails and rivers reach no further than the next cell', () => {
    for (const c of sample(SEED, -5, 5)) {
      const x0 = c.cx * CELL - CELL, y0 = c.cy * CELL - CELL
      for (const k of ['trails', 'rivers'] as const) {
        expect(allWithin(c[k], x0, y0, x0 + 3 * CELL, y0 + 3 * CELL), `${k} in ${c.cx},${c.cy}`).toBe(true)
      }
    }
  })

  it('draws lines in about 45% of the places they could go', () => {
    const cells = sample(SEED, -10, 10)
    const withLine = cells.filter((c) => c.trails || c.rivers).length
    expect(withLine / cells.length).toBeGreaterThan(0.5)
    expect(withLine / cells.length).toBeLessThan(0.9)
  })

  it('keeps each cell modest in size', () => {
    for (const c of sample(SEED, -5, 5)) {
      const size = PATHS.reduce((n, k) => n + c[k].length, 0)
      expect(size).toBeLessThan(6000)
    }
  })
})

describe('cellsIn', () => {
  it('cellsIn covers a box', () => {
    const cells = cellsIn({ x: -10, y: -10, w: 820, h: 20 })
    const key = (c: { cx: number; cy: number }) => `${c.cx},${c.cy}`
    expect(cells.map(key).sort()).toEqual(['-1,-1', '-1,0', '0,-1', '0,0', '1,-1', '1,0'])
  })

  it('does not take in a cell the box only touches', () => {
    expect(cellsIn({ x: 0, y: 0, w: 800, h: 800 })).toEqual([{ cx: 0, cy: 0 }])
  })
})
