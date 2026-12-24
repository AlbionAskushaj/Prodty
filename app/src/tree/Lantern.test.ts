import { describe, expect, it } from 'vitest'
import { BACK_LINES, byBoard, clearest, onScreen, tellOnce } from './Lantern'
import { PLACES } from './places'

const memory = () => {
  const kept = new Map<string, string>()
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
}

describe('tellOnce', () => {
  it('waits for three boards, then says it once and never again', () => {
    const kept = memory()
    expect(tellOnce(2, kept)).toBe(false)
    expect(tellOnce(3, kept)).toBe(true)
    expect(tellOnce(8, kept)).toBe(false)
  })
  it('keeps quiet where nothing can be remembered', () => {
    expect(
      tellOnce(5, {
        getItem: () => {
          throw new Error('refused')
        },
        setItem: () => {},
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

describe('his words', () => {
  it('has a line of its own for every place, with no long dash', () => {
    expect(Object.keys(BACK_LINES).sort()).toEqual(Object.keys(PLACES).sort())
    expect(new Set(Object.values(BACK_LINES)).size).toBe(6)
    expect(Object.values(BACK_LINES).join('')).not.toMatch(/[—–]/)
  })
})
