import { describe, expect, it } from 'vitest'
import { intersects, turnedBounds } from './geometry'
import { loopBounds } from './ink'
import { createSizeBook } from './measure'
import { canTidy, planTidy } from './tidying'
import type { Thing } from './types'

const base = { scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '' }
const card = (id: string, x: number, y: number, extra: object = {}) => ({ ...base, id, kind: 'card', x, y, w: 200, text: '', ...extra }) as Thing
const area = (id: string, x: number, y: number, w: number, h: number) => ({ ...base, id, kind: 'area', x, y, w, h, name: id }) as Thing
const ink = (id: string, x: number, y: number) => ({ ...base, id, kind: 'stroke', x, y, w: 50, h: 50, points: [] }) as Thing

function sized(...things: Thing[]) {
  const sizes = createSizeBook()
  for (const t of things) if (t.kind === 'card') sizes.set(t.id, { w: 200, h: 100 })
  return sizes
}
const placed = (things: Thing[], patches: Record<string, { x?: number; y?: number }>) => things.map((t) => ({ ...t, ...patches[t.id] }))

describe('turnedBounds', () => {
  it('is the box itself when unturned, and the box round the corners when turned', () => {
    expect(turnedBounds({ x: 0, y: 0, w: 200, h: 100 }, 0)).toEqual({ x: 0, y: 0, w: 200, h: 100 })
    const sq = turnedBounds({ x: 0, y: 0, w: 100, h: 100 }, 45)
    expect(sq.w).toBeCloseTo(141.42, 1)
    expect(sq.x).toBeCloseTo(-20.71, 1)
  })
})

describe('planTidy', () => {
  it('moves a pile of cards apart, and leaves ink, strings and areas where they are', () => {
    const things = [card('a', 0, 0), card('b', 10, 10), card('c', 20, 20), ink('i', 5, 5), area('r', -50, -50, 900, 600)]
    const { patches } = planTidy(things, null, sized(...things))
    expect(Object.keys(patches).sort()).toEqual(['b', 'c'])
    const after = placed(things, patches).filter((t) => t.kind === 'card')
    for (let i = 0; i < after.length; i++) for (let j = i + 1; j < after.length; j++) expect(intersects({ x: after[i].x, y: after[i].y, w: 200, h: 100 }, { x: after[j].x, y: after[j].y, w: 200, h: 100 })).toBe(false)
  })

  it('tidies by what a person sees: turned and scaled things do not overlap and keep their turn and scale', () => {
    const things = [card('a', 0, 0, { turn: 40 }), card('b', 20, 10, { turn: -25, scale: 1.5 }), card('c', 30, 30)]
    const sizes = sized(...things)
    const { patches } = planTidy(things, null, sizes)
    for (const p of Object.values(patches)) expect(Object.keys(p).sort()).toEqual(['x', 'y'])
    const after = placed(things, patches)
    const seen = after.map((t) => turnedBounds({ x: t.x, y: t.y, w: 200 * t.scale, h: 100 * t.scale }, t.turn))
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) expect(intersects(seen[i], seen[j])).toBe(false)
  })

  it('tidies the things in each area as their own group, and the rest as another, so none leaves its area', () => {
    const things = [
      area('north', 0, 0, 700, 400), card('n1', 20, 20), card('n2', 40, 40),
      area('south', 0, 1000, 700, 400), card('s1', 20, 1020), card('s2', 40, 1040),
      card('o1', 3000, 0), card('o2', 3010, 10),
    ]
    const { patches } = planTidy(things, null, sized(...things))
    const after = Object.fromEntries(placed(things, patches).map((t) => [t.id, t]))
    // Each group keeps its own top-left.
    expect([after.n1.x, after.n1.y]).toEqual([20, 20])
    expect([after.s1.x, after.s1.y]).toEqual([20, 1020])
    expect([after.o1.x, after.o1.y]).toEqual([3000, 0])
    expect(after.n2.y).toBeLessThan(400)
    expect(after.s2.y).toBeGreaterThan(1000)
    expect(after.o2.x).toBeGreaterThan(3000)
  })

  it('wraps the rows of an area at its right edge, so a row does not run out of the loop', () => {
    const things = [area('r', 0, 0, 500, 700), card('a', 20, 20), card('b', 40, 40), card('c', 60, 60)]
    const { patches } = planTidy(things, null, sized(...things))
    const after = Object.fromEntries(placed(things, patches).map((t) => [t.id, t]))
    expect(after.b.x + 200).toBeLessThanOrEqual(500)
    expect(after.c.x).toBe(20)
    expect(after.c.y).toBeGreaterThan(after.a.y)
  })

  it('wraps rows outside areas at the room it is given', () => {
    const things = [card('a', 0, 0), card('b', 10, 10), card('c', 20, 20)]
    const { patches } = planTidy(things, null, sized(...things), 450)
    const after = Object.fromEntries(placed(things, patches).map((t) => [t.id, t]))
    expect(after.b.x).toBe(232)
    expect(after.c.x).toBe(0)
    expect(after.c.y).toBe(132)
  })

  it('leaves an area alone, and says so, when its things would not fit inside it once tidied', () => {
    const things = [area('r', 0, 0, 500, 200), card('a', 20, 20), card('b', 40, 40), card('c', 60, 60)]
    const plan = planTidy(things, null, sized(...things))
    expect(plan.patches).toEqual({})
    expect(plan.crowded).toEqual(['r'])
  })

  it('tidies a selection as one group, whatever it spans, and ignores what is not tidyable in it', () => {
    const things = [card('a', 0, 0), card('b', 10, 10), card('c', 2000, 2000), ink('i', 5, 5)]
    const { patches } = planTidy(things, new Set(['a', 'b', 'i']), sized(...things))
    expect(Object.keys(patches)).toEqual(['b'])
  })

  it('does not touch fallen things, and changes nothing for what is already clear', () => {
    const things = [card('a', 0, 0), card('b', 232, 0)]
    expect(planTidy(things, null, sized(...things)).patches).toEqual({})
    const fallen = [card('a', 0, 0), card('b', 10, 10, { fallen: { by: 'me', at: '' } })]
    expect(planTidy(fallen, null, sized(...fallen)).patches).toEqual({})
  })

  it('canTidy needs two things that can be tidied', () => {
    expect(canTidy([card('a', 0, 0)])).toBe(false)
    expect(canTidy([card('a', 0, 0), ink('i', 0, 0)])).toBe(false)
    expect(canTidy([card('a', 0, 0), card('b', 0, 0)])).toBe(true)
  })

  /** Every standing tidyable thing as it would lie once the plan is applied, as a box. */
  const afterBoxes = (things: Thing[], patches: Record<string, { x?: number; y?: number }>) =>
    placed(things, patches).filter((t) => t.kind === 'card').map((t) => ({ id: t.id, x: t.x, y: t.y, w: 200, h: 100 }))

  it('keeps loose things off an area and off its things, whatever lies above and to the left of it', () => {
    const things = [area('r', 400, 0, 500, 400), card('n1', 420, 20), card('l1', 0, 0), card('l2', 10, 10), card('l3', 20, 20)]
    const sizes = sized(...things)
    const { patches } = planTidy(things, null, sizes)
    const boxes = afterBoxes(things, patches)
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(intersects(boxes[i], boxes[j]), `${boxes[i].id} on ${boxes[j].id}`).toBe(false)
    for (const b of boxes.filter((b) => b.id.startsWith('l'))) expect(intersects(b, { x: 400, y: 0, w: 500, h: 400 }), `${b.id} in the area`).toBe(false)
    // The gap to the area is the tidy gap at least.
    for (const b of boxes.filter((b) => b.id.startsWith('l'))) expect(b.x + b.w + 32 <= 400 || b.x >= 900 + 32, `${b.id} at ${b.x}`).toBe(true)
  })

  it('keeps loose things clear of the area as drawn, by the tidy gap, not only of its box', () => {
    const things = [area('r', 400, 0, 500, 400), card('n1', 420, 20), card('l1', 0, 0), card('l2', 10, 10), card('l3', 20, 20)]
    const { patches } = planTidy(things, null, sized(...things))
    const drawn = loopBounds({ x: 400, y: 0, w: 500, h: 400 })
    for (const b of afterBoxes(things, patches).filter((b) => b.id.startsWith('l'))) {
      expect(intersects({ x: b.x - 32 + 0.01, y: b.y - 32 + 0.01, w: b.w + 64 - 0.02, h: b.h + 64 - 0.02 }, drawn), `${b.id} at ${b.x},${b.y}`).toBe(false)
    }
  })

  it('keeps a larger area\'s things clear of the smaller area inside it as drawn', () => {
    const things = [area('big', 0, 0, 1000, 800), area('small', 50, 50, 300, 200), card('s1', 60, 60), card('b1', 400, 20), card('b2', 30, 270)]
    const { patches } = planTidy(things, null, sized(...things))
    const drawn = loopBounds({ x: 50, y: 50, w: 300, h: 200 })
    for (const b of afterBoxes(things, patches).filter((b) => b.id.startsWith('b'))) {
      expect(intersects({ x: b.x - 32 + 0.01, y: b.y - 32 + 0.01, w: b.w + 64 - 0.02, h: b.h + 64 - 0.02 }, drawn), `${b.id} at ${b.x},${b.y}`).toBe(false)
    }
  })

  it('keeps a larger area\'s things off a smaller area inside it', () => {
    const things = [
      area('big', 0, 0, 1000, 800), area('small', 50, 50, 300, 200), card('s1', 60, 60),
      card('b1', 400, 20), card('b2', 30, 270),
    ]
    const sizes = sized(...things)
    const { patches, crowded } = planTidy(things, null, sizes)
    expect(crowded).toEqual([])
    const boxes = afterBoxes(things, patches)
    for (const b of boxes.filter((b) => b.id.startsWith('b'))) expect(intersects(b, { x: 50, y: 50, w: 300, h: 200 }), `${b.id} on the small area`).toBe(false)
  })

  it('tidying twice, with areas on the board, changes nothing more', () => {
    for (const things of [
      [area('r', 400, 0, 500, 400), card('n1', 420, 20), card('l1', 0, 0), card('l2', 10, 10), card('l3', 20, 20)],
      [area('big', 0, 0, 1000, 800), area('small', 50, 50, 300, 200), card('s1', 60, 60), card('b1', 400, 20), card('b2', 30, 270), card('o1', 3000, 0), card('o2', 3010, 10)],
    ]) {
      const sizes = sized(...things)
      const once = placed(things, planTidy(things, null, sizes, 1100).patches)
      expect(planTidy(once, null, sizes, 1100).patches).toEqual({})
    }
  })

  it('a selection steps past things that are not picked, and never moves them', () => {
    const things = [card('a', 0, 0), card('b', 10, 10), card('c', 232, 0)]
    const { patches } = planTidy(things, new Set(['a', 'b']), sized(...things))
    expect(Object.keys(patches)).toEqual(['b'])
    expect(patches.b.x).toBe(232 + 232)
  })
})

