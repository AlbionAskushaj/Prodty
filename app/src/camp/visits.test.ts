import { describe, expect, it } from 'vitest'
import camp from '../data/camp.json'
import type { Task } from '../state/types'
import { chromeHeight, frame } from './light'
import { dayOf, lineUp, pinTag, settled, spokenName, tagLines, tagPapers, tagRoom } from './visits'
import type { Box } from './visits'

const done = (id: string, closedAt: string, title = id): Task => ({ id, title, treeId: 't', createdAt: closedAt, closedAt, status: 'done' })
const days = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => done(id, `2026-12-0${7 - i}T12:00:00Z`))

describe('who is in the valley', () => {
  it('shows everything finished before the camp was opened', () => {
    expect([...settled(days, 0, [])].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  })

  it('holds back the newest while its ember is in flight, and leaves out what is still open', () => {
    const open: Task = { id: 'z', title: 'z', treeId: 't', createdAt: '2026-12-09T12:00:00Z', status: 'open' }
    expect(settled([open, ...days], 2, []).has('a')).toBe(false)
    expect(settled([open, ...days], 2, []).has('b')).toBe(false)
    expect(settled([open, ...days], 2, []).size).toBe(5)
  })

  it('holds back what landed while a tree was open, so it can still be seen arriving', () => {
    expect(settled(days, 0, ['c']).has('c')).toBe(false)
    expect(settled(days, 0, ['c']).size).toBe(6)
  })

  it('lets them in in the order they landed, each once, and never again', () => {
    expect(lineUp([], ['x', 'y'], new Set())).toEqual(['x', 'y'])
    expect(lineUp(['y'], ['x', 'y', 'x'], new Set())).toEqual(['y', 'x'])
    expect(lineUp([], ['x', 'y'], new Set(['x']))).toEqual(['y'])
  })
})

describe('what a tag says', () => {
  it("writes the day by the person's own clock", () => {
    expect(dayOf('2026-12-03T23:30:00Z', 'UTC')).toBe('3 December')
    expect(dayOf('2026-12-03T23:30:00Z', 'Asia/Tokyo')).toBe('4 December')
    expect(dayOf('2026-12-03T01:30:00Z', 'America/Los_Angeles')).toBe('2 December')
    expect(dayOf(undefined)).toBe('')
    expect(dayOf('nonsense')).toBe('')
  })

  it('lists three and says how many more', () => {
    expect(tagLines(days).lines.map((l) => l.id)).toEqual(['a', 'b', 'c'])
    expect(tagLines(days).more).toBe('and 4 more')
    expect(tagLines(days.slice(0, 3)).more).toBe('')
    expect(tagLines(days.slice(0, 4)).more).toBe('and 1 more')
  })

  it('names a neighbour for a screen reader', () => {
    expect(spokenName({ animal: 'owl', brought: [done('1', '2026-12-03T12:00:00Z', 'Dentist')] })).toBe('Owl, brought: Dentist, 3 December')
    expect(spokenName({ animal: 'owl', brought: days })).toMatch(/; and 4 more$/)
  })
})

const hit = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1

describe('where they are', () => {
  it.each(['wide', 'phone'] as const)('no animal in the %s camp stands on a sign, a leaf or Taper, or right on another', (name) => {
    const plan = camp.layouts[name]
    const letter = name === 'wide' ? 21 : 16
    const him = plan.taper.resting
    // His coat, without the empty corners of his picture.
    const taper = { x: him.x + him.w * 0.24, y: him.y, w: him.w * 0.42, h: him.h * 0.92 }
    const trees = [...Object.entries(plan.trees), ['nearOak', plan.nearOak] as const]
    const clear = trees.flatMap(([, t]) => [
      { what: 'sign', x: t.sign.x - letter * 2.2, y: t.sign.y + 8, w: letter * 4.4, h: letter * 1.9 },
      ...t.leaves.map((l) => ({ what: 'leaf', x: l.x - plan.leaf * 0.4, y: l.y + 2, w: plan.leaf * 0.8, h: plan.leaf * 0.8 })),
    ])
    const animals = Object.entries(plan.animals)
    const wrong = animals.flatMap(([animal, a], i) => [
      ...[...clear, { what: 'taper', ...taper }].filter((c) => hit(a, c)).map((c) => `${animal} on ${c.what} ${c.x} ${c.y}`),
      ...animals
        .slice(i + 1)
        .filter(([, b]) => {
          const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
          const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
          return w > 0 && h > 0 && w * h > 0.2 * Math.min(a.w * a.h, b.w * b.h)
        })
        .map(([b]) => `${animal} on ${b}`),
    ])
    expect(wrong).toEqual([])
  })

  it.each([
    ['wide', 1],
    ['wide', 2],
    ['wide', 6],
    ['phone', 1],
    ['phone', 2],
    ['phone', 6],
  ] as const)('in the %s camp with %i trees every animal can be seen and pressed', (name, count) => {
    const { trees, nearOak, animals } = camp.layouts[name]
    const planted = count === 6 ? Object.values(trees) : [nearOak, ...(count === 2 ? [trees.willow] : [])]
    const wrong = Object.entries(animals).flatMap(([animal, a]) => {
      const x = a.x + a.w / 2
      const y = a.y + a.h / 2
      // The same box and rounded shape a tree is pressed by (.v-touch).
      const under = planted.some((t) => {
        if (Math.round(t.y) < a.z) return false
        const parts = [t.still, ...t.crowns]
        const left = Math.min(...parts.map((p) => p.x))
        const right = Math.max(...parts.map((p) => p.x + p.w))
        const top = Math.min(...parts.map((p) => p.y))
        const w = (right - left) * 0.8
        const h = (t.still.y + t.still.h - top) * 0.95
        const across = Math.abs(x - (left + right) / 2) / (w / 2)
        const middle = top + (t.still.y + t.still.h - top) * 0.03 + h * 0.5
        return across < 1 && Math.abs(y - middle) < h / 2 && across ** 2 + (Math.min(y - middle, 0) / (h / 2)) ** 2 < 1
      })
      return [...(under ? [`${animal} is under a tree`] : []), ...(a.hidden > 0.25 ? [`${animal} is ${a.hidden} hidden`] : [])]
    })
    expect(wrong).toEqual([])
  })

  it.each([
    [1440, 900, 'wide'],
    [1920, 1080, 'wide'],
    [2560, 1080, 'wide'],
    [1024, 768, 'wide'],
    [844, 390, 'wide'],
    [768, 1024, 'phone'],
    [390, 844, 'phone'],
    [375, 667, 'phone'],
  ] as const)('at %i by %i every animal and the longest tag it can have is inside the window', (w, h, name) => {
    const view = frame(name, w, h)
    const room = tagRoom(view, chromeHeight(name, h))
    const size = Math.max(16 / view.scale, name === 'wide' ? 19 : 16)
    const long = days.map((t) => ({ ...t, title: 'Return the library books and pay the small fine at the desk' }))
    for (const a of Object.values(camp.layouts[name].animals)) {
      expect(a.x).toBeGreaterThanOrEqual(view.left)
      expect(a.x + a.w).toBeLessThanOrEqual(view.left + view.width)
      expect(a.y).toBeGreaterThanOrEqual(view.top)
      const tag = pinTag(a, tagPapers(long, size), room, [])
      expect(tag.x).toBeGreaterThanOrEqual(room.x)
      expect(tag.x + tag.w).toBeLessThanOrEqual(room.x + room.w + 0.01)
      expect(tag.y).toBeGreaterThanOrEqual(room.y)
      expect(tag.y + tag.h).toBeLessThanOrEqual(room.y + room.h + 0.01)
      expect(hit(tag, a)).toBe(false)
    }
  })

  it('covers neither Taper nor two signs when there is anywhere else', () => {
    const room = { x: 0, y: 0, w: 390, h: 600 }
    const papers = tagPapers(days, 16)
    const animal = { x: 210, y: 480, w: 40, h: 50 }
    const taper = { x: 120, y: 500, w: 90, h: 100, is: 'taper' as const }
    const signs = [270, 350, 420, 540].map((y) => ({ x: 290, y, w: 90, h: 35, is: 'sign' as const }))
    const tag = pinTag(animal, papers, room, [taper, ...signs])
    expect(hit(tag, taper)).toBe(false)
    expect(signs.filter((s) => hit(tag, s)).length).toBeLessThan(2)
  })

  it('flips a tag to the side with room', () => {
    const room = { x: 0, y: 0, w: 390, h: 600 }
    const tag = [{ w: 150, h: 60, rows: 2, cut: 0 }]
    expect(pinTag({ x: 10, y: 300, w: 40, h: 40 }, tag, room, []).side).toBe('right')
    expect(pinTag({ x: 340, y: 300, w: 40, h: 40 }, tag, room, []).side).toBe('left')
  })
})
