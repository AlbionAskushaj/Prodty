import { describe, expect, it } from 'vitest'
import { createSizeBook } from './measure'
import { caught, contentOf, endsOf, extentOf, lineBox, movedBy } from './strings'
import type { StringThing } from './strings'
import type { Thing } from './types'

const base = { scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '' }
const card = (id: string, x: number, y: number, extra: object = {}) => ({ ...base, id, kind: 'card', x, y, w: 200, text: '', ...extra }) as Thing
const string = (id: string, from: object, to: object) => ({ ...base, id, kind: 'string', x: 0, y: 0, w: 0, from, to }) as Thing
const area = (id: string, x: number, y: number, w: number, h: number) => ({ ...base, id, kind: 'area', x, y, w, h, name: '' }) as Thing
const mapOf = (...things: Thing[]) => new Map(things.map((t) => [t.id, t]))

describe('strings', () => {
  it('a tied string runs between the edges of its two things', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 100, h: 100 })
    sizes.set('b', { w: 100, h: 100 })
    const a = card('a', 0, 0)
    const b = card('b', 300, 0)
    const s = string('s', { thing: 'a', x: 0, y: 0 }, { thing: 'b', x: 0, y: 0 })
    const ends = endsOf(s as StringThing, mapOf(a, b, s), sizes)
    expect(ends).toEqual({ a: { x: 100, y: 50 }, b: { x: 300, y: 50 } })
  })

  it('has no ends while a thing it is tied to has fallen', () => {
    const a = card('a', 0, 0, { fallen: { by: 'me', at: '' } })
    const s = string('s', { thing: 'a', x: 0, y: 0 }, { x: 50, y: 50 })
    expect(endsOf(s as StringThing, mapOf(a, s), createSizeBook())).toBeNull()
  })

  it('a carried thing draws its string ends at the carried place', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 100, h: 100 })
    const a = card('a', 0, 0)
    const s = string('s', { thing: 'a', x: 0, y: 0 }, { x: 500, y: 50 })
    const ends = endsOf(s as StringThing, mapOf(a, s), sizes, undefined, { ids: new Set(['a']), offset: { x: 0, y: 200 } })
    expect(ends?.a.y).toBeCloseTo(227.78, 1)
  })

  it('lineBox is never flat, and extentOf gives a string the box round its ends', () => {
    expect(lineBox({ a: { x: 5, y: 5 }, b: { x: 5, y: 5 } })).toEqual({ x: 5, y: 5, w: 1, h: 1 })
    const s = string('s', { x: 10, y: 20 }, { x: 110, y: 70 })
    expect(extentOf(s, mapOf(s), createSizeBook())).toEqual({ x: 10, y: 20, w: 100, h: 50 })
  })

  it('contentOf is the box round everything standing, and null for an empty board', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 100, h: 100 })
    sizes.set('b', { w: 100, h: 100 })
    const a = card('a', 0, 0)
    const b = card('b', 300, 400)
    expect(contentOf({ things: [a, b], byId: mapOf(a, b) } as never, sizes)).toEqual({ x: 0, y: 0, w: 400, h: 500 })
    expect(contentOf({ things: [], byId: new Map() } as never, sizes)).toBeNull()
  })

  it('movedBy moves a free string whole and leaves a tied end tied', () => {
    expect(movedBy(card('a', 10, 10), 5, -5)).toEqual({ x: 15, y: 5 })
    const s = string('s', { thing: 'a', x: 1, y: 1 }, { x: 20, y: 20 })
    expect(movedBy(s, 10, 10)).toMatchObject({ from: { thing: 'a', x: 1, y: 1 }, to: { x: 30, y: 30 } })
  })

  it('a marquee inside an area does not take the area, one that reaches its edge does', () => {
    const loop = area('r', 0, 0, 500, 500)
    const box = { x: 0, y: 0, w: 500, h: 500 }
    expect(caught(loop, { x: 100, y: 100, w: 50, h: 50 }, box)).toBe(false)
    expect(caught(loop, { x: -50, y: 100, w: 100, h: 50 }, box)).toBe(true)
    expect(caught(card('a', 0, 0), { x: 10, y: 10, w: 5, h: 5 }, { x: 0, y: 0, w: 100, h: 100 })).toBe(true)
    expect(caught(card('a', 0, 0), { x: 200, y: 200, w: 5, h: 5 }, { x: 0, y: 0, w: 100, h: 100 })).toBe(false)
  })
})
