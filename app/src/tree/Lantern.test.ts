import { describe, expect, it } from 'vitest'
import { around, BACK_LINES, byBoard, byPointer, clearest, hidden, onScreen, tellOnce } from './Lantern'
import { PLACES } from './places'

const memory = () => {
  const kept = new Map<string, string>()
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
}

describe('tellOnce', () => {
  it('waits for three boards, then says it once and never again', () => {
    const kept = memory()
    expect(tellOnce(2, () => kept)).toBe(false)
    expect(tellOnce(3, () => kept)).toBe(true)
    expect(tellOnce(8, () => kept)).toBe(false)
  })
  it('keeps quiet, and does not fail, where the site may keep nothing', () => {
    expect(
      tellOnce(5, () => {
        throw new Error('refused')
      }),
    ).toBe(false)
  })
})

describe('where the lantern floats', () => {
  const phone = { w: 390, h: 844 }
  it('stays whole on the screen', () => {
    for (const at of [{ x: -50, y: -50 }, { x: 900, y: 2000 }]) {
      const to = onScreen(at, 46, phone)
      expect(to.x - 23).toBeGreaterThanOrEqual(0)
      expect(to.x + 23).toBeLessThanOrEqual(390)
      expect(to.y).toBeGreaterThan(0)
      expect(to.y).toBeLessThan(844)
    }
  })
  const touched = { left: 100, top: 230, right: 200, bottom: 300 }
  it('goes under the board that was touched', () => {
    expect(clearest(byBoard(touched, 46), 46, phone, [touched]).y).toBeGreaterThan(300)
  })
  it('goes elsewhere when another board is under it', () => {
    const below = { left: 40, top: 305, right: 280, bottom: 420 }
    const at = clearest(byBoard(touched, 46), 46, phone, [touched, below])
    expect(at.x - 23 >= touched.right || at.x + 23 <= touched.left || at.y < touched.top).toBe(true)
  })
})

describe('leaving names readable', () => {
  const phone = { w: 390, h: 844 }
  const wall = [{ left: 0, top: 100, right: 390, bottom: 500 }]
  it('finds clear wood further off when there is none close by', () => {
    const to = { x: 200, y: 300 }
    expect(hidden(clearest(around(to, 46, phone), 46, phone, wall), 46, wall)).toBe(0)
  })
  it('rests well below a mouse, and to the other side of a board that is there', () => {
    const p = { x: 500, y: 300 }
    const wide = { w: 1440, h: 900 }
    expect(clearest(byPointer(p, 66), 66, wide, []).y - p.y).toBeGreaterThan(100)
    const taken = [{ left: 520, top: 300, right: 700, bottom: 520 }]
    expect(clearest(byPointer(p, 66), 66, wide, taken).x).toBeLessThan(p.x)
  })
})

describe('his words', () => {
  it('has a line of its own for every place, with no long dash', () => {
    expect(Object.keys(BACK_LINES).sort()).toEqual(Object.keys(PLACES).sort())
    expect(new Set(Object.values(BACK_LINES)).size).toBe(6)
    expect(Object.values(BACK_LINES).join('')).not.toMatch(/[—–]/)
  })
})
