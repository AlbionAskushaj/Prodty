import { describe, expect, it } from 'vitest'
import { createSizeBook } from './measure'
import { stepOff } from './placing'
import type { Box, Thing } from './types'

const card = (id: string, x: number, y: number, extra: Partial<Thing> = {}): Thing =>
  ({ id, kind: 'card', x, y, w: 240, text: '', scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '', ...extra }) as Thing

const centred = (cx: number, cy: number, w: number, h: number): Box => ({ x: cx - w / 2, y: cy - h / 2, w, h })

/** True when the new box leaves the corner patch of `other` wholly uncovered. */
const cornerClear = (b: Box, other: Box, patch = 48) =>
  b.x >= other.x + patch || b.y >= other.y + patch || b.x + b.w <= other.x || b.y + b.h <= other.y

describe('stepOff', () => {
  it('stays put when nothing is there', () => {
    const sizes = createSizeBook()
    expect(stepOff({ x: 10, y: 20, w: 240, h: 80 }, [card('a', 600, 600)], sizes)).toEqual({ x: 10, y: 20 })
  })

  it('steps off a thing of the same size at the same spot', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 240, h: 80 })
    const spot = stepOff({ x: 0, y: 0, w: 240, h: 80 }, [card('a', 0, 0)], sizes)
    expect(spot.x).toBeGreaterThan(0)
    expect(spot.x % 24).toBe(0)
    expect(spot.y - 0).toBe(spot.x - 0)
  })

  it('a taller checklist centred on a card steps until the card still shows', () => {
    const sizes = createSizeBook()
    // A card centred on (100, 100), measured.
    const under = centred(100, 100, 240, 80)
    sizes.set('a', { w: under.w, h: under.h })
    const start = centred(100, 100, 260, 160)
    const spot = stepOff(start, [card('a', under.x, under.y)], sizes)
    expect(cornerClear({ ...start, ...spot }, under)).toBe(true)
    expect((spot.x - start.x) % 24).toBe(0)
  })

  it('reads sizes from the size book, scale applied', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 100, h: 50 })
    // At scale 3 the thing reaches 300 × 150, so its corner is under a box starting at (0, 0).
    const start = { x: 0, y: 0, w: 260, h: 160 }
    const spot = stepOff(start, [card('a', 0, 0, { scale: 3 })], sizes)
    expect(spot).not.toEqual({ x: 0, y: 0 })
  })

  it('does not count fallen things', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 240, h: 80 })
    const fallen = card('a', 0, 0, { fallen: { by: 'me', at: '' } })
    expect(stepOff({ x: 0, y: 0, w: 240, h: 80 }, [fallen], sizes)).toEqual({ x: 0, y: 0 })
  })

  it('keeps every corner clear among several things', () => {
    const sizes = createSizeBook()
    const things = [card('a', 0, 0), card('b', 280, 30), card('c', 120, 40)]
    for (const t of things) sizes.set(t.id, { w: 240, h: 110 })
    const start = centred(240, 90, 260, 160)
    const spot = stepOff(start, things, sizes)
    const placed = { ...start, ...spot }
    for (const t of things) expect(cornerClear(placed, { x: t.x, y: t.y, w: 240, h: 110 })).toBe(true)
  })
})
