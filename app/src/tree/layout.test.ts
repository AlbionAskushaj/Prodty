import { describe, expect, it } from 'vitest'
import type { Task } from '../state/types'
import { crosses, layout, solid } from './layout'
import { STAG } from './stag'
import type { Box, Hung, Scene, Size } from './types'

const task = (i: number, more: Partial<Task> = {}): Task => ({
  id: `task-${i}`,
  treeId: 't',
  title: `Task ${i}`,
  createdAt: new Date(2026, 0, 1, 0, i).toISOString(),
  status: 'open',
  ...more,
})
const many = (n: number) => Array.from({ length: n }, (_, i) => task(i))
const some = (t: Task) => Number(t.id.split('-')[1]) % 4 === 0
const none = () => false
const every = () => true
const SIZES: Size[] = ['wide', 'phone']
const ROPE = { wide: 150, phone: 120 }

const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
function clean(hung: Hung[], scene: Scene, size: Size) {
  hung.forEach((h, i) => {
    const box = solid(h, size)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.w).toBeLessThanOrEqual(scene.w)
    expect(box.y + box.h).toBeLessThanOrEqual(scene.h)
    for (const k of scene.keepClear) expect(meet(box, k)).toBe(false)
    for (const other of hung.slice(i + 1)) expect(meet(box, solid(other, size)), `${h.id} covers ${other.id}`).toBe(false)
    expect(!!h.bough !== !!h.under).toBe(true)
    if (size === 'wide') expect(box.y + box.h).toBeLessThanOrEqual(770)
    if (!h.bough) return
    expect(Math.hypot(h.bough.x - h.x, h.bough.y - h.y), `rope of ${h.id}`).toBeLessThanOrEqual(ROPE[size])
    for (const k of scene.keepClear) expect(crosses(h.bough, h, k)).toBe(false)
    for (const other of hung) if (other !== h) expect(crosses(h.bough, h, solid(other, size)), `rope of ${h.id} over ${other.id}`).toBe(false)
  })
}
const places = (hung: Hung[]) => Object.fromEntries(hung.map((h) => [h.id, [h.x, h.y]]))
const keep = (tasks: Task[], hung: Hung[], size: Size) =>
  tasks.map((t) => {
    const h = hung.find((x) => x.id === t.id)
    return h ? { ...t, spots: { ...t.spots, [size]: [h.x, h.y] as [number, number] } } : t
  })

describe.each(SIZES)('layout, %s', (size) => {
  const scene = STAG[size]

  it.each([0, 1, 7, 20, 40])('never covers a board or anything kept clear with %i tasks', (n) => {
    for (const big of [none, some, every]) {
      const { hung, rest } = layout(many(n), scene, size, big)
      expect(hung.length + rest.length).toBe(n)
      clean(hung, scene, size)
      expect(rest).toEqual(many(n).slice(n - rest.length).map((t) => t.id))
    }
  })

  it('fits twenty loose tasks', () => {
    for (const big of [none, some, every]) expect(layout(many(20), scene, size, big).rest).toEqual([])
  })

  it('spreads a few boards apart, on short ropes', () => {
    for (const n of [3, 7]) {
      const { hung } = layout(many(n), scene, size, some)
      expect(Math.max(...hung.map((h) => h.x)) - Math.min(...hung.map((h) => h.x))).toBeGreaterThan(scene.w * 0.4)
      for (const h of hung) expect(Math.hypot(h.bough!.x - h.x, h.bough!.y - h.y)).toBeLessThanOrEqual(ROPE[size] * 0.7)
    }
  })

  it('hangs afresh a kept spot whose rope is now too long', () => {
    const bough = scene.boughs[0]
    const { hung } = layout([task(1, { spots: { [size]: [bough.x, bough.y + 400] } })], scene, size, none)
    clean(hung, scene, size)
  })

  it('crosses a box only when the rope passes over it', () => {
    const box = { x: 10, y: 10, w: 10, h: 10 }
    expect(crosses({ x: 15, y: 0 }, { x: 15, y: 30 }, box)).toBe(true)
    expect(crosses({ x: 0, y: 0 }, { x: 30, y: 30 }, box)).toBe(true)
    expect(crosses({ x: 0, y: 0 }, { x: 30, y: 5 }, box)).toBe(false)
  })

  it('gives the same answer every time, with or without the spots it gave', () => {
    const first = layout(many(20), scene, size, some)
    expect(layout(many(20), scene, size, some)).toEqual(first)
    expect(layout(keep(many(20), first.hung, size), scene, size, some)).toEqual(first)
  })

  it('moves no other board when one is added', () => {
    for (const kept of [false, true]) {
      const first = layout(many(12), scene, size, some)
      const before = kept ? keep(many(12), first.hung, size) : many(12)
      const next = layout([...before, task(12)], scene, size, some)
      expect(next.hung.slice(0, 12)).toEqual(first.hung)
    }
  })

  it('moves no other board when one is finished', () => {
    const first = layout(many(20), scene, size, some)
    const kept = keep(many(20), first.hung, size)
    for (const gone of [0, 7, 19]) {
      const next = layout(kept.filter((t) => t.id !== `task-${gone}`), scene, size, some)
      const were = places(first.hung)
      delete were[`task-${gone}`]
      expect(places(next.hung)).toEqual(were)
    }
  })

  it('keeps a board in its spot when it grows, and moves nothing else', () => {
    const first = layout(many(20), scene, size, none)
    const next = layout(keep(many(20), first.hung, size), scene, size, every)
    expect(places(next.hung)).toEqual(places(first.hung))
    expect(next.hung.some((h) => h.big)).toBe(true)
    clean(next.hung, scene, size)
  })

  it('hangs a board again when its spot no longer fits', () => {
    const k = scene.keepClear[0]
    const { hung } = layout([task(1, { spots: { [size]: [k.x + 50, k.y + 20] } })], scene, size, none)
    expect(hung).toHaveLength(1)
    clean(hung, scene, size)
  })

  it('ties a family beneath its board, and keeps it there', () => {
    const tasks = [task(0), task(1, { tied: 'task-0' }), task(2, { tied: 'task-0' }), task(3)]
    const { hung } = layout(tasks, scene, size, (t) => t.id === 'task-0')
    clean(hung, scene, size)
    const [head, child, second] = hung
    expect(child.under).toBe(head.id)
    expect(child.y).toBeGreaterThanOrEqual(head.y + head.h - 9)
    expect([head.id, child.id]).toContain(second.under ?? head.id)
    expect(layout(keep(tasks, hung, size), scene, size, (t) => t.id === 'task-0').hung).toEqual(hung)
    // The head is finished: what was beneath it stays put, on a rope of its own.
    const after = layout(keep(tasks, hung, size).slice(1), scene, size, none).hung
    expect([after[0].x, after[0].y]).toEqual([child.x, child.y])
    expect(after[0].bough).toBeDefined()
  })

  it('takes a ring of ties without looping', () => {
    const { hung } = layout([task(0, { tied: 'task-1' }), task(1, { tied: 'task-0' })], scene, size, none)
    expect(hung).toHaveLength(2)
  })
})
