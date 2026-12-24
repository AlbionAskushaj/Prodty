import { describe, expect, it } from 'vitest'
import { applyActions, hangAt, initialState, tieTo } from '../state/store'
import type { AppState, Task } from '../state/types'
import { dropAt, layout, solid } from './layout'
import { BUNDLES, PLACE_NAMES, PLACES } from './places'
import type { Box, Hung, Size, Spot } from './types'

const task = (i: number, more: Partial<Task> = {}): Task => ({
  id: `task-${i}`,
  treeId: 't',
  title: `Task ${i}`,
  createdAt: new Date(2026, 0, 1, 0, i).toISOString(),
  status: 'open',
  ...more,
})
const many = (n: number) => Array.from({ length: n }, (_, i) => task(i))
const none = () => false
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const apart = (hung: Hung[], size: Size) =>
  hung.forEach((h, i) => hung.slice(i + 1).forEach((o) => expect(meet(solid(h, size), solid(o, size)), `${h.id} covers ${o.id}`).toBe(false)))
const spotsOf = (hung: Hung[]) => Object.fromEntries(hung.map((h) => [h.id, [h.x, h.y] as Spot]))
const keep = (tasks: Task[], hung: Hung[], size: Size) => {
  const spots = spotsOf(hung)
  return tasks.map((t) => (spots[t.id] ? { ...t, spots: { ...t.spots, [size]: spots[t.id] } } : t))
}
const byId = (hung: Hung[], id: string) => hung.find((h) => h.id === id)!
const state = (tasks: Task[]): AppState => ({ ...initialState(), tasks })
const open = (s: AppState) => s.tasks.filter((t) => t.status === 'open')

describe.each(PLACE_NAMES.flatMap((place) => (['wide', 'phone'] as const).map((size) => [place, size] as const)))('%s, %s', (place, size) => {
  const scene = PLACES[place][size]
  const hang = (tasks: Task[]) => layout(tasks, scene, size, none)
  /** Eight boards, hung and kept, the first heading a family of three. */
  const family = () => {
    const tasks = many(8).map((t, i) => (i === 1 || i === 2 ? { ...t, tied: 'task-0' } : i === 3 ? { ...t, tied: 'task-1' } : t))
    const { hung } = hang(tasks)
    return { tasks: keep(tasks, hung, size), hung }
  }

  it('hangs a family beneath its head and keeps it there', () => {
    const { tasks, hung } = family()
    apart(hung, size)
    expect(byId(hung, 'task-1').under).toBeDefined()
    expect(byId(hung, 'task-2').under).toBeDefined()
    expect(spotsOf(hang(tasks).hung)).toEqual(spotsOf(hung))
  })

  it.each(['task-0', 'task-1'])('moves nobody when %s is finished', (id) => {
    const { tasks, hung } = family()
    const after = applyActions(state(tasks), [{ type: 'complete_task', taskId: id }]).state
    const were = spotsOf(hung)
    // With the finished board still up for its moment, and once it has gone.
    expect(spotsOf(hang(after.tasks).hung)).toEqual(were)
    delete were[id]
    expect(spotsOf(hang(open(after)).hung)).toEqual(were)
  })

  it('a tie beats old spots, and moves only what was tied', () => {
    const tasks = many(8)
    const { hung } = hang(tasks)
    const tied = tieTo(state(keep(tasks, hung, size)), 'task-5', 'task-2')
    const next = hang(tied.tasks).hung
    apart(next, size)
    const were = spotsOf(hung)
    const now = spotsOf(next)
    delete were['task-5']
    delete now['task-5']
    expect(now).toEqual(were)
  })

  it('lets a family follow a head that has lost its place', () => {
    const { tasks, hung } = family()
    const k = scene.keepClear[0]
    const lost = tasks.map((t) => (t.id === 'task-0' ? { ...t, spots: { [size]: [k.x + 40, k.y + 10] as Spot } } : t))
    const next = hang(lost).hung
    apart(next, size)
    expect(byId(next, 'task-1').under).toBeDefined()
    for (const i of [4, 5, 6, 7]) expect(spotsOf(next)[`task-${i}`]).toEqual(spotsOf(hung)[`task-${i}`])
  })

  it('takes a family with its host gone or closed', () => {
    const { tasks } = family()
    for (const left of [tasks.slice(1), tasks.map((t) => (t.id === 'task-0' ? { ...t, status: 'done' as const } : t))]) {
      const { hung, rest } = hang(left)
      expect(hung.length + rest.length).toBe(left.length)
      apart(hung, size)
    }
  })

  it('drops onto a board to tie, and hangs where it said it would', () => {
    const { tasks, hung } = family()
    let took = 0
    for (const id of ['task-0', 'task-4', 'task-5', 'task-6']) {
      const box = solid(byId(hung, id), size)
      const drop = dropAt(tasks, scene, size, none, 'task-7', [box.x + box.w / 2, box.y + box.h / 2])
      if (!drop?.host) continue
      took++
      expect(drop.host).toBe(id)
      const next = hang(tieTo(state(tasks), 'task-7', id, size, drop.moves).tasks).hung
      expect([byId(next, 'task-7').x, byId(next, 'task-7').y]).toEqual(drop.spot)
      expect(byId(next, 'task-7').under).toBeDefined()
    }
    expect(took).toBeGreaterThan(0)
  })

  it('never offers a board of its own family beneath it', () => {
    const { tasks, hung } = family()
    for (const id of ['task-1', 'task-3']) {
      const box = solid(byId(hung, id), size)
      expect(dropAt(tasks, scene, size, none, 'task-0', [box.x + box.w / 2, box.y + box.h / 2])?.host).toBeUndefined()
    }
  })

  it('drops onto a branch near the finger, stays there, and leaves the others', () => {
    const { tasks, hung } = family()
    let landed = 0
    for (let x = 40; x < scene.w; x += scene.w / 9) {
      for (let y = 100; y < scene.h - 150; y += scene.h / 9) {
        const drop = dropAt(tasks, scene, size, none, 'task-7', [x, y])
        if (!drop || drop.host) continue
        landed++
        expect(Math.hypot(drop.spot[0] - x, drop.spot[1] - y)).toBeLessThanOrEqual(size === 'wide' ? 220 : 170)
        const next = hang(hangAt(state(tasks), 'task-7', size, drop.spot).tasks).hung
        expect(spotsOf(next)).toEqual({ ...spotsOf(hung), 'task-7': drop.spot })
        apart(next, size)
      }
    }
    expect(landed).toBeGreaterThan(5)
  })

  it('carries a family by its head', () => {
    const { tasks, hung } = family()
    const drop = dropAt(tasks, scene, size, none, 'task-0', [byId(hung, 'task-0').x, byId(hung, 'task-0').y])!
    const next = hang(hangAt(state(tasks), 'task-0', size, drop.spot).tasks).hung
    apart(next, size)
    for (const i of [4, 5, 6, 7]) expect(spotsOf(next)[`task-${i}`]).toEqual(spotsOf(hung)[`task-${i}`])
  })

  it('swings home when let go nowhere near', () => {
    const { tasks } = family()
    expect(dropAt(tasks, scene, size, none, 'task-7', [-900, -900])).toBeNull()
    expect(dropAt(tasks, scene, size, none, 'nobody', [200, 300])).toBeNull()
  })

  it('moves what hangs where the bundle must, and gives the bundle the newest instead', () => {
    const bundle = BUNDLES[place][size]
    const tasks = many(40)
    const first = hang(tasks.slice(0, 18))
    const kept = keep(tasks, first.hung, size)
    const next = layout(kept, scene, size, none, bundle)
    expect(next.rest.length).toBeGreaterThan(0)
    apart(next.hung, size)
    const under = first.hung.filter((h) => meet(solid(h, size), bundle)).map((h) => h.id)
    for (const h of next.hung) {
      expect(meet(solid(h, size), bundle), `${h.id} under the bundle`).toBe(false)
      const was = first.hung.find((o) => o.id === h.id)
      if (was && !under.includes(h.id)) expect([h.x, h.y]).toEqual([was.x, was.y])
      if (h.under) expect(next.hung.some((o) => o.id === h.under)).toBe(true)
    }
    // The oldest of those in the way stay up, and only newer ones are inside.
    for (const id of under) expect(next.hung.some((h) => h.id === id) || next.rest.every((r) => Number(r.slice(5)) >= Number(id.slice(5))), id).toBe(true)
    // Kept as the screen keeps them, nothing moves again.
    expect(spotsOf(layout(keep(kept, next.hung, size), scene, size, none, bundle).hung)).toEqual(spotsOf(next.hung))
  })
})
