import { describe, expect, it } from 'vitest'
import type { Task } from '../state/types'
import { crosses, layout, solid } from './layout'
import { BUNDLES, FLAMES, HOLLOWS, PLACES, PLACE_NAMES, UNLIT } from './places'
import type { Box, Size } from './types'

const SIZES: Size[] = ['wide', 'phone']
const loose: Task[] = Array.from({ length: 20 }, (_, i) => ({
  id: `task-${i}`,
  treeId: 't',
  title: `Task ${i}`,
  createdAt: new Date(2026, 0, 1, 0, i).toISOString(),
  status: 'open',
}))
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe.each(PLACE_NAMES.flatMap((name) => SIZES.map((size) => [name, size] as const)))('%s, %s', (name, size) => {
  const scene = PLACES[name][size]
  const hollow = HOLLOWS[name][size]
  const bundle = BUNDLES[name][size]

  it('has its boughs, flame, hollow and bundle inside the scene', () => {
    expect(scene.boughs.length).toBeGreaterThanOrEqual(50)
    for (const b of scene.boughs) expect(b.x > 0 && b.x < scene.w && b.y > 0 && b.y < scene.h).toBe(true)
    for (const b of [hollow, bundle]) expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= scene.w && b.y + b.h <= scene.h).toBe(true)
    expect(FLAMES[name][size][0]).toBeLessThan(scene.w)
    expect(FLAMES[name][size][1]).toBeLessThan(scene.h)
    expect(meet(hollow, bundle)).toBe(false)
  })

  it('puts its dark lamp inside the scene, round the flame it covers', () => {
    const [x, y, w, h] = UNLIT[name][size]
    const [fx, fy] = FLAMES[name][size]
    expect(x >= 0 && y >= 0 && x + w <= scene.w + 0.5 && y + h <= scene.h + 0.5).toBe(true)
    expect(fx > x && fx < x + w && fy > y && fy < y + h).toBe(true)
  })

  it('hangs twenty loose tasks on short ropes, never over anything kept clear', () => {
    const clear = { ...scene, keepClear: [...scene.keepClear, hollow] }
    for (const big of [() => false, (t: Task) => Number(t.id.split('-')[1]) % 4 === 0, () => true]) {
      const { hung, rest } = layout(loose, clear, size, big)
      expect(rest).toEqual([])
      for (const h of hung) {
        const at = solid(h, size)
        for (const k of clear.keepClear) expect(meet(at, k) || crosses(h.bough!, h, k)).toBe(false)
        expect(Math.hypot(h.bough!.x - h.x, h.bough!.y - h.y)).toBeLessThanOrEqual(size === 'wide' ? 150 : 120)
      }
    }
  })
})
