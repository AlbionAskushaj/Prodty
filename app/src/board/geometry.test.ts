import { describe, it, expect } from 'vitest'
import { FIRST_SHEET, type Thing } from './types'
import { createSizeBook, estimateSize } from './measure'
import {
  CELL, SHEET_MARGIN, boxOf, bounds, intersects, contains, centre, viewBox, sheetFor, edgePoint, carried, within,
} from './geometry'

const base = { x: 100, y: 200, w: 300, scale: 1, turn: 0, layer: 0, color: 'plain' as const, by: 'me', at: '2026-12-17T00:00:00Z' }
const card = (id: string, text: string, extra: object = {}): Thing => ({ ...base, id, kind: 'card', text, ...extra }) as Thing

describe('geometry', () => {
  it('sheetFor only grows', () => {
    expect(sheetFor(null, FIRST_SHEET)).toEqual(FIRST_SHEET)
    // content reaches x 3000, plus the margin is 4200, rounded out to 4800
    const grown = sheetFor({ x: 2900, y: 0, w: 100, h: 100 }, FIRST_SHEET)
    expect(grown.x).toBe(FIRST_SHEET.x)
    expect(grown.x + grown.w).toBe(4800)
    expect((grown.x + grown.w) % CELL).toBe(0)
    expect(grown.y).toBe(FIRST_SHEET.y)
    expect(grown.h).toBe(FIRST_SHEET.h)
    // small content inside the sheet never shrinks it
    expect(sheetFor({ x: 0, y: 0, w: 10, h: 10 }, FIRST_SHEET)).toEqual(FIRST_SHEET)
    // growing to the left and up lands on multiples of CELL too
    const up = sheetFor({ x: -2000, y: -2500, w: 10, h: 10 }, FIRST_SHEET)
    expect(up.x).toBe(-3200)
    // -2500 less the margin is -3700, pushed out to -4000
    expect(up.y).toBe(-4000)
    expect(Math.abs(up.x % CELL)).toBe(0)
    expect(Math.abs(up.y % CELL)).toBe(0)
    expect(SHEET_MARGIN).toBe(1200)
  })

  it('edgePoint lies on the box edge', () => {
    const box = { x: 0, y: 0, w: 200, h: 100 }
    expect(edgePoint(box, { x: 1000, y: 50 })).toEqual({ x: 200, y: 50 })
    expect(edgePoint(box, { x: 100, y: -900 })).toEqual({ x: 100, y: 0 })
    const diag = edgePoint(box, { x: 300, y: 150 })
    // from centre (100, 50) toward (300, 150): leaves through the right edge at y 100
    expect(diag.x).toBeCloseTo(200, 9)
    expect(diag.y).toBeCloseTo(100, 9)
    expect(edgePoint(box, { x: 100, y: 50 })).toEqual({ x: 100, y: 50 })
  })

  it('carried picks things by their centres', () => {
    const area = { x: 0, y: 0, w: 500, h: 500 }
    const ids = carried(area, [
      { id: 'in', box: { x: 100, y: 100, w: 100, h: 100 } },
      { id: 'overlapsButCentreOut', box: { x: 400, y: 100, w: 400, h: 100 } },
      { id: 'centreIn', box: { x: 300, y: 300, w: 400, h: 100 } },
      { id: 'out', box: { x: 900, y: 900, w: 10, h: 10 } },
    ])
    expect(ids).toEqual(['in', 'centreIn'])
  })

  it('viewBox grows by a share of the view', () => {
    const cam = { x: 100, y: 50, z: 2 }
    const view = { w: 800, h: 400 }
    expect(viewBox(cam, view)).toEqual({ x: 100, y: 50, w: 400, h: 200 })
    // grow 0.25 adds a quarter of 400 by 200 on each side
    expect(viewBox(cam, view, 0.25)).toEqual({ x: 0, y: 0, w: 600, h: 300 })
  })

  it('bounds, intersects, contains and centre do the plain things', () => {
    expect(bounds([])).toBeNull()
    expect(bounds([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: -5, w: 10, h: 10 }])).toEqual({ x: 0, y: -5, w: 30, h: 15 })
    expect(intersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(true)
    expect(intersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 })).toBe(false)
    expect(contains({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 5 })).toBe(true)
    expect(contains({ x: 0, y: 0, w: 10, h: 10 }, { x: 11, y: 5 })).toBe(false)
    expect(centre({ x: 10, y: 20, w: 30, h: 40 })).toEqual({ x: 25, y: 40 })
  })

  it('boxOf uses the measured size when there is one, and applies scale', () => {
    const sizes = createSizeBook()
    const t = card('a', 'hello', { scale: 2 })
    // estimate: width 300, 60 high at least
    expect(boxOf(t, sizes)).toEqual({ x: 100, y: 200, w: 600, h: 120 })
    sizes.set('a', { w: 300, h: 90 })
    expect(boxOf(t, sizes)).toEqual({ x: 100, y: 200, w: 600, h: 180 })
  })
})

describe('within', () => {
  it('is true only when the whole box lies inside the other', () => {
    const outer = { x: 0, y: 0, w: 100, h: 100 }
    expect(within({ x: 10, y: 10, w: 80, h: 80 }, outer)).toBe(true)
    expect(within({ x: 0, y: 0, w: 100, h: 100 }, outer)).toBe(true)
    expect(within({ x: 50, y: 50, w: 80, h: 10 }, outer)).toBe(false)
    expect(within({ x: -1, y: 10, w: 10, h: 10 }, outer)).toBe(false)
  })
})

describe('measure', () => {
  it('remembers sizes by id', () => {
    const book = createSizeBook()
    expect(book.get('x')).toBeUndefined()
    book.set('x', { w: 10, h: 20 })
    expect(book.get('x')).toEqual({ w: 10, h: 20 })
  })

  it('estimates each kind', () => {
    expect(estimateSize(card('a', 'hi'))).toEqual({ w: 300, h: 60 })
    // 100 characters is 3 lines of 40, 28 each
    expect(estimateSize(card('a', 'x'.repeat(100)))).toEqual({ w: 300, h: 84 })
    expect(estimateSize({ ...base, id: 'w', kind: 'writing', text: 'x'.repeat(200) } as Thing)).toEqual({ w: 300, h: 140 })
    const list = { ...base, id: 'c', kind: 'checklist', title: 't', items: [{ id: '1', text: 'a', done: false }, { id: '2', text: 'b', done: true }] } as Thing
    expect(estimateSize(list)).toEqual({ w: 300, h: 128 })
    expect(estimateSize({ ...base, id: 'p', kind: 'picture', pictureId: 'p', h: 180, caption: '' } as Thing)).toEqual({ w: 300, h: 180 })
    expect(estimateSize({ ...base, id: 's', kind: 'stroke', h: 50, points: [] } as Thing)).toEqual({ w: 300, h: 50 })
    expect(estimateSize({ ...base, id: 'a', kind: 'area', h: 400, name: 'n' } as Thing)).toEqual({ w: 300, h: 400 })
    expect(estimateSize({ ...base, id: 'l', kind: 'link', url: 'u', title: 't' } as Thing)).toEqual({ w: 240, h: 120 })
    expect(estimateSize({ ...base, id: 't', kind: 'timer', minutes: 5, endsAt: null } as Thing)).toEqual({ w: 140, h: 170 })
    const end = { x: 0, y: 0 }
    expect(estimateSize({ ...base, id: 'g', kind: 'string', from: end, to: end } as Thing)).toEqual({ w: 0, h: 0 })
  })
})
