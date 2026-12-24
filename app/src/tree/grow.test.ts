import { describe, expect, it } from 'vitest'
import type { Task } from '../state/types'
import { grow } from './grow'
import { layout, solid } from './layout'
import { HOLLOWS, PLACES } from './places'
import type { Box } from './types'

const tasks: Task[] = Array.from({ length: 5 }, (_, i) => ({ id: `task-${i}`, treeId: 't', title: `Task ${i}`, createdAt: `${i}`, status: 'open' }))
// As the tree asks it: the hollow is kept clear too, which leaves the plan very few large places.
const scene = { ...PLACES.stag.wide, keepClear: [...PLACES.stag.wide.keepClear, HOLLOWS.stag.wide] }
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('grow', () => {
  const { hung } = layout(tasks, scene, 'wide', () => true)
  const grown = grow(hung, tasks, scene, 'wide', () => true)
  const saved = tasks.map((t) => ({ ...t, spots: { wide: [grown.find((h) => h.id === t.id)!.x, grown.find((h) => h.id === t.id)!.y] as [number, number] } }))

  it('gives more of a few boards the large sheet, stepping a new one aside only a little', () => {
    expect(grown.filter((h) => h.big).length).toBeGreaterThan(hung.filter((h) => h.big).length)
    for (const h of grown) {
      const was = hung.find((o) => o.id === h.id)!
      expect(Math.hypot(h.x - was.x, h.y - was.y)).toBeLessThanOrEqual(100)
    }
  })
  it('never moves one that has a saved place', () => {
    const again = layout(saved, scene, 'wide', () => true).hung
    const regrown = grow(again, saved, scene, 'wide', () => true)
    expect(regrown.map((h) => [h.id, h.x, h.y])).toEqual(again.map((h) => [h.id, h.x, h.y]))
    expect(regrown.map((h) => [h.id, h.x, h.y])).toEqual(grown.map((h) => [h.id, h.x, h.y]))
  })
  it('covers no other board and nothing kept clear', () => {
    for (const a of grown) {
      const box = solid(a, 'wide')
      for (const k of scene.keepClear) expect(meet(box, k)).toBe(false)
      for (const b of grown) if (a !== b) expect(meet(box, solid(b, 'wide'))).toBe(false)
    }
  })
  it('leaves alone one that does not ask', () => {
    expect(grow(hung, tasks, scene, 'wide', () => false)).toEqual(hung)
  })
})
