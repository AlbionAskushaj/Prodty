import { describe, expect, it } from 'vitest'
import camp from '../data/camp.json'
import { frame, hangSigns, leafSize, nearness, pressReach, skyHeight, onTheTree, pickLayout, reachOf, standOf, windowsLit } from './light'
import { PLACE_NAMES } from '../tree/places'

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
    expect(camp.layouts.wide.windows).toHaveLength(6)
    expect(camp.layouts.phone.windows).toHaveLength(6)
  })

  it('never lets the light shrink as embers are earned', () => {
    expect(reachOf(0)).toBe(1)
    expect(reachOf(-5)).toBe(1)
    for (let e = 1; e < 3000; e += 7) {
      expect(reachOf(e)).toBeGreaterThan(reachOf(e - 1))
      expect(nearness('wide', e, 186, 588, 2.2)).toBeGreaterThanOrEqual(nearness('wide', e - 1, 186, 588, 2.2))
    }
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

  it('stands each tree in the slot of its planting order, whatever it is', () => {
    for (const name of ['wide', 'phone'] as const)
      camp.layouts[name].slots.forEach(([mid, foot], i) => {
        for (const place of PLACE_NAMES) expect(standOf(name, i, 6, place)).toMatchObject({ mid, foot })
      })
  })

  it('stands one or two trees nearer on a phone, and not on a wide screen', () => {
    const { few, slots } = camp.layouts.phone
    for (const count of [1, 2]) expect(standOf('phone', 0, count, 'stag').w).toBe(few[0][2])
    expect(standOf('phone', 0, 3, 'stag').w).toBe(slots[0][2])
    expect(standOf('wide', 0, 1, 'stag').w).toBe(camp.layouts.wide.slots[0][2])
  })

  it('draws the tall ones a little narrower, and has nine places for leaves on every tree', () => {
    expect(standOf('wide', 0, 6, 'library').w).toBeCloseTo(standOf('wide', 0, 6, 'stag').w * 0.86)
    for (const place of PLACE_NAMES) expect(camp.places[place].leaves).toHaveLength(9)
  })

  it.each(SIZES)('at %i by %i no sign is cut off or covers another, however long the names', (w, h, name) => {
    const view = frame(name, w, h)
    for (const count of [2, 6]) {
      const signs = PLACE_NAMES.slice(0, count).map((place, i) => ({
        ...standOf(name, i, count, place).sign,
        name: 'Wwwwwwwwwwwwwwwwwwwwwwwww',
        count: 12,
      }))
      const boards = hangSigns(signs, view, name)
      boards.forEach((a, i) => {
        expect(a.x - a.width / 2).toBeGreaterThanOrEqual(view.left)
        expect(a.x + a.width / 2).toBeLessThanOrEqual(view.left + view.width)
        expect(a.width).toBeGreaterThan(a.size * 3.5)
        for (const b of boards.slice(i + 1)) {
          const apart = Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= Math.max(a.size, b.size) * 2.2
          expect(apart).toBe(true)
        }
      })
    }
  })

  it('hangs no tree\'s name over one of its own leaves', () => {
    for (const [name, w, h] of [['wide', 1440, 900], ['phone', 390, 844]] as const)
      for (let slot = 0; slot < 6; slot++)
        for (const place of PLACE_NAMES) {
          const stand = standOf(name, slot, 6, place)
          const [board] = hangSigns([{ ...stand.sign, name: 'Someday', count: 3 }], frame(name, w, h), name)
          const tall = leafSize(name, stand.w) * 1.35
          for (const [x, y] of camp.places[place].leaves) {
            const middle = stand.y + y * stand.h + tall * 0.42
            const beside = Math.abs(stand.x + x * stand.w - board.x) > board.width / 2
            expect(beside || middle < board.y, `${name} ${place} in slot ${slot}: leaf ${x}, ${y}`).toBe(true)
          }
        }
  })

  it.each([...SIZES, [667, 375, 'wide']] as const)('at %i by %i the sky of earned stars ends above the hills', (w, h, name) => {
    const view = frame(name, w, h)
    const hills = name === 'wide' ? 250 : 320
    expect(skyHeight(name, view)).toBeLessThanOrEqual(Math.max((hills - view.top) * view.scale, 40))
    expect(skyHeight(name, view)).toBeGreaterThanOrEqual(40)
  })

  it('gives a sign\'s spare press area up to an animal beside it, and takes the room on the other side', () => {
    const board = { x: 100, y: 200, size: 20, width: 100 }
    const half = (20 * 1.73) / 2
    expect(pressReach(board, 100, [])).toEqual({ up: 50, down: 50 })
    const under = pressReach(board, 100, [{ x: 120, y: 200 + half * 2 + 5, w: 30, h: 40 }])
    expect(under.down).toBeCloseTo(half + 5)
    expect(under.up + under.down).toBeCloseTo(100)
    // Already under the board itself: the board keeps what it paints, and no more.
    expect(pressReach(board, 100, [{ x: 120, y: 220, w: 30, h: 40 }]).down).toBeCloseTo(half)
    expect(pressReach(board, 100, [{ x: 400, y: 240, w: 30, h: 40 }])).toEqual({ up: 50, down: 50 })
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
