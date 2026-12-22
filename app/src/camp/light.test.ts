import { describe, expect, it } from 'vitest'
import camp from '../data/camp.json'
import { TREE_COLORS } from '../state/store'
import { darkness, frame, hangSigns, kindOf, onTheTree, pickLayout, reachOf, windowsLit } from './light'

const SIZES = [
  [1440, 900, 'wide'],
  [1920, 1080, 'wide'],
  [2560, 1080, 'wide'],
  [1024, 768, 'wide'],
  [844, 390, 'wide'],
  [1000, 1000, 'wide'],
  [768, 1024, 'phone'],
  [390, 844, 'phone'],
  [375, 667, 'phone'],
  [990, 1000, 'phone'],
] as const

describe('the valley', () => {
  it('lights one window at each threshold and never more than six', () => {
    expect([0, 39, 40, 99, 100, 200, 350, 550, 799, 800, 9000].map(windowsLit)).toEqual([0, 0, 1, 1, 2, 3, 4, 5, 5, 6, 6])
  })

  it('has as many cottage windows as can be lit, in both layouts', () => {
    expect(camp.windows.wide).toHaveLength(6)
    expect(camp.windows.phone).toHaveLength(6)
  })

  it('never lets the light shrink as embers are earned', () => {
    for (let e = 1; e < 3000; e += 7) {
      expect(reachOf(e)).toBeGreaterThan(reachOf(e - 1))
      expect(darkness(e, 1.4)).toBeLessThanOrEqual(darkness(e - 1, 1.4))
    }
    expect(reachOf(-5)).toBe(reachOf(0))
  })

  it.each(SIZES)('%i by %i uses the %s layout, with no bare edge and the fire in view', (w, h, name) => {
    expect(pickLayout(w, h)).toBe(name)
    const view = frame(name, w, h)
    const { ground, fire } = camp.layouts[name]
    expect(view.left).toBeGreaterThanOrEqual(ground[0] - 0.01)
    expect(view.left + view.width).toBeLessThanOrEqual(ground[1] + 0.01)
    expect(view.top + view.height).toBeLessThanOrEqual(ground[2] + 0.01)
    expect(fire[1]).toBeLessThan(view.top + view.height)
  })

  it('gives every colour its own kind of tree, with a place in both layouts', () => {
    const kinds = TREE_COLORS.map(kindOf)
    expect(new Set(kinds).size).toBe(TREE_COLORS.length)
    for (const kind of kinds) {
      expect(camp.layouts.wide.trees[kind]).toBeDefined()
      expect(camp.layouts.phone.trees[kind]).toBeDefined()
    }
    expect(kindOf('mauve' as never)).toBe('oak')
  })

  it('leaves room for eight tasks on every tree on a wide screen and six on a phone', () => {
    for (const [name, least] of [['wide', 8], ['phone', 6]] as const) {
      const { trees, nearOak } = camp.layouts[name]
      for (const tree of [...Object.values(trees), nearOak]) expect(tree.leaves.length).toBeGreaterThanOrEqual(least)
    }
  })

  it.each(SIZES)('at %i by %i no sign is cut off or covers another, however long the names', (w, h, name) => {
    const view = frame(name, w, h)
    const signs = Object.values(camp.layouts[name].trees).map((t) => ({ ...t.sign, name: 'Wwwwwwwwwwwwwwwwwwwwwwwww', count: 12 }))
    const boards = hangSigns(signs, view, name)
    boards.forEach((a, i) => {
      expect(a.x - a.width / 2).toBeGreaterThanOrEqual(view.left)
      expect(a.x + a.width / 2).toBeLessThanOrEqual(view.left + view.width)
      expect(a.width).toBeGreaterThan(a.size * 4)
      for (const b of boards.slice(i + 1)) {
        const apart = Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= a.size * 2.2
        expect(apart).toBe(true)
      }
    })
  })

  it('keeps the blossom just earned when a tree has more tasks than places', () => {
    const open = Array.from({ length: 9 }, (_, i) => ({ id: `o${i}`, status: 'open' }))
    const done = [
      { id: 'early', status: 'done', closedAt: '2026-01-01T08:00' },
      { id: 'late', status: 'done', closedAt: '2026-01-01T09:00' },
    ]
    const shown = onTheTree([done[0], ...open, done[1]], 6)
    expect(shown).toHaveLength(6)
    expect(shown.at(-1)?.id).toBe('late')
    expect(shown.some((t) => t.id === 'early')).toBe(false)
    expect(onTheTree(open.slice(0, 3), 6)).toHaveLength(3)
  })
})
