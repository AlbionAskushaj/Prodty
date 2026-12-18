import { describe, expect, it } from 'vitest'
import { centredOn, frameOf, fromMap, MAP_H, MAP_W, toMap, viewRect } from './minimap'
import { FIRST_SHEET } from './types'

describe('small map', () => {
  it('draws the whole sheet inside the map, in the middle', () => {
    const f = frameOf(FIRST_SHEET)
    const tl = toMap(f, { x: FIRST_SHEET.x, y: FIRST_SHEET.y })
    const br = toMap(f, { x: FIRST_SHEET.x + FIRST_SHEET.w, y: FIRST_SHEET.y + FIRST_SHEET.h })
    expect(tl.x).toBeGreaterThanOrEqual(0)
    expect(tl.y).toBeGreaterThanOrEqual(0)
    expect(br.x).toBeLessThanOrEqual(MAP_W)
    expect(br.y).toBeLessThanOrEqual(MAP_H)
    expect(tl.x + br.x).toBeCloseTo(MAP_W, 5)
    expect(tl.y + br.y).toBeCloseTo(MAP_H, 5)
  })

  it('a point on the map is the world point it stands for, and back', () => {
    const f = frameOf({ x: -800, y: 0, w: 2400, h: 1600 })
    const p = { x: 123, y: 456 }
    const back = fromMap(f, toMap(f, p))
    expect(back.x).toBeCloseTo(p.x, 6)
    expect(back.y).toBeCloseTo(p.y, 6)
  })

  it('the view is a rectangle the size of the screen over the zoom, at the camera', () => {
    const f = frameOf(FIRST_SHEET)
    const r = viewRect(f, { x: 0, y: 0, z: 0.5 }, { w: 1000, h: 600 })
    expect(r.w).toBeCloseTo(2000 * f.s, 6)
    expect(r.h).toBeCloseTo(1200 * f.s, 6)
    const o = toMap(f, { x: 0, y: 0 })
    expect([r.x, r.y]).toEqual([o.x, o.y])
  })

  it('centring puts the point in the middle of the screen', () => {
    const cam = centredOn({ x: 0, y: 0, z: 2 }, { w: 800, h: 400 }, { x: 1000, y: 500 })
    expect(cam).toEqual({ x: 800, y: 400, z: 2 })
  })
})
