import { describe, expect, it } from 'vitest'
import { hangAt, initialState, tieTo } from '../state/store'
import type { AppState, Task } from '../state/types'
import { dropAt, layout, solid, tieAt } from './layout'
import { BUNDLES, HOLLOWS, PLACE_NAMES, PLACES } from './places'
import type { Box, Hung, Size, Spot } from './types'

const task = (i: number): Task => ({ id: `task-${i}`, treeId: 't', title: `Task ${i}`, createdAt: new Date(2026, 0, 1, 0, i).toISOString(), status: 'open' })
const big = (t: Task) => Number(t.id.split('-')[1]) % 4 === 0
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const state = (tasks: Task[]): AppState => ({ ...initialState(), tasks })
const centre = (h: Hung, size: Size): Spot => {
  const box = solid(h, size)
  return [Math.round(box.x + box.w / 2), Math.round(box.y + box.h / 2)]
}
const REACH = { wide: 150, phone: 120 }

/** A tree of `n` boards, hung and kept as the screen keeps them. */
function tree(place: (typeof PLACE_NAMES)[number], size: Size, n: number) {
  // As the screen asks: the hollow is kept clear too.
  const scene = { ...PLACES[place][size], keepClear: [...PLACES[place][size].keepClear, HOLLOWS[place][size]] }
  const loose = Array.from({ length: n }, (_, i) => task(i))
  const { hung } = layout(loose, scene, size, big)
  const tasks = loose.map((t) => {
    const h = hung.find((o) => o.id === t.id)
    return h ? { ...t, spots: { [size]: [h.x, h.y] as Spot } } : t
  })
  return { scene, tasks, hung: layout(tasks, scene, size, big).hung }
}

/** Ties as the screen would, and checks all that a person must see. Returns how far the dropped one went. */
function checkTie(was: ReturnType<typeof tree>, size: Size, id: string, host: string) {
  const { scene, tasks, hung } = was
  const at = centre(hung.find((h) => h.id === host)!, size)
  const drop = dropAt(tasks, scene, size, big, id, at, hung)
  if (!drop) return null
  expect(drop.host).toBe(host)
  const after = tieTo(state(tasks), id, host, size, drop.moves).tasks
  const next = layout(after, scene, size, big).hung
  const family = new Set([host])
  for (let grew = true; grew; ) {
    grew = false
    for (const t of after) {
      if (t.tied && (family.has(t.id) !== family.has(t.tied))) {
        family.add(t.id)
        family.add(t.tied)
        grew = true
      }
    }
  }
  for (const h of hung) {
    const now = next.find((o) => o.id === h.id)!
    expect(now, `${h.id} still up`).toBeDefined()
    if (!family.has(h.id)) expect([now.x, now.y], `${h.id} moved by ${id}>${host}`).toEqual([h.x, h.y])
  }
  for (const [member, spot] of Object.entries(drop.moves ?? {})) {
    const now = next.find((o) => o.id === member)!
    expect([now.x, now.y], `${member} where it was said, ${id}>${host}`).toEqual(spot)
    if (after.find((t) => t.id === member)!.tied) expect(now.under, `${member} reads as tied, ${id}>${host}`).toBeDefined()
  }
  next.forEach((h, i) => next.slice(i + 1).forEach((o) => expect(meet(solid(h, size), solid(o, size)), `${h.id} covers ${o.id}`).toBe(false)))
  const landed = next.find((o) => o.id === id)!
  return Math.hypot(landed.x - at[0], landed.y - at[1])
}

const EVERY = PLACE_NAMES.flatMap((place) => (['wide', 'phone'] as const).map((size) => [place, size] as const))
const rows: string[] = []

describe('dropping one board on another', () => {
  it.each(EVERY)('ties every pair on the %s, %s', (place, size) => {
    for (const n of [6, 10, 14]) {
      const was = tree(place, size, n)
      expect(was.hung).toHaveLength(n)
      const far: number[] = []
      const missed: string[] = []
      let slowest = 0
      let exact = 0
      for (const a of was.hung) {
        for (const b of was.hung) {
          if (a === b) continue
          const start = performance.now()
          dropAt(was.tasks, was.scene, size, big, a.id, centre(b, size), was.hung, true)
          slowest = Math.max(slowest, performance.now() - start)
          const let_go = performance.now()
          dropAt(was.tasks, was.scene, size, big, a.id, centre(b, size), was.hung)
          exact = Math.max(exact, performance.now() - let_go)
          const went = checkTie(was, size, a.id, b.id)
          if (went === null) missed.push(`${a.id}>${b.id}`)
          else far.push(went)
        }
      }
      far.sort((x, y) => x - y)
      rows.push(`${place} ${size} ${n}: tied ${far.length}/${n * (n - 1)}, landed median ${Math.round(far[far.length >> 1])} p90 ${Math.round(far[Math.floor(far.length * 0.9)])} max ${Math.round(far[far.length - 1])}, while moving ${slowest.toFixed(1)} ms, on letting go ${exact.toFixed(1)} ms`)
      expect(missed, `${n} boards`).toEqual([])
    }
  }, 60_000)

  it.each(EVERY)('ties a family of four on the %s, %s', (place, size) => {
    for (const n of [6, 10, 14]) {
      let was = tree(place, size, n)
      for (const id of ['task-1', 'task-2', 'task-3']) {
        const drop = tieAt(was.tasks, was.scene, size, big, id, 'task-0', was.hung)
        expect(drop, `${id} of ${n}`).not.toBeNull()
        expect(checkTie(was, size, id, 'task-0')).not.toBeNull()
        const tasks = tieTo(state(was.tasks), id, 'task-0', size, drop!.moves).tasks
        was = { scene: was.scene, tasks, hung: layout(tasks, was.scene, size, big).hung }
      }
      // And the whole family carried to open branch: near the finger, or home.
      for (let x = 100; x < was.scene.w; x += was.scene.w / 7) {
        for (let y = 120; y < was.scene.h - 150; y += was.scene.h / 7) {
          const drop = dropAt(was.tasks, was.scene, size, big, 'task-0', [x, y], was.hung)
          if (!drop || drop.host) continue
          expect(Math.hypot(drop.spot[0] - x, drop.spot[1] - y)).toBeLessThanOrEqual(REACH[size])
          const after = hangAt(state(was.tasks), 'task-0', size, drop.spot, drop.moves).tasks
          const next = layout(after, was.scene, size, big).hung
          for (const [member, spot] of Object.entries(drop.moves!)) {
            const now = next.find((o) => o.id === member)!
            expect([now.x, now.y]).toEqual(spot)
            if (member !== 'task-0') expect(now.under).toBeDefined()
          }
          for (const h of was.hung) if (!drop.moves![h.id]) expect([next.find((o) => o.id === h.id)!.x, next.find((o) => o.id === h.id)!.y]).toEqual([h.x, h.y])
        }
      }
    }
  }, 60_000)

  it.each(EVERY)('ties near or not at all on a full %s, %s', (place, size) => {
    const was = tree(place, size, 19)
    let took = 0
    const far: number[] = []
    let open = 0
    let onBranch = 0
    for (const a of was.hung.slice(0, 6)) {
      for (const b of was.hung) {
        if (a === b) continue
        const went = checkTie(was, size, a.id, b.id)
        if (went !== null) (took++, far.push(went))
      }
    }
    for (let x = 30; x < was.scene.w; x += was.scene.w / 11) {
      for (let y = 90; y < was.scene.h - 120; y += was.scene.h / 11) {
        const start = performance.now()
        const drop = dropAt(was.tasks, was.scene, size, big, 'task-1', [x, y], was.hung, true)
        onBranch = Math.max(onBranch, performance.now() - start)
        if (drop && !drop.host) (open++, expect(Math.hypot(drop.spot[0] - x, drop.spot[1] - y)).toBeLessThanOrEqual(REACH[size]))
      }
    }
    far.sort((x, y) => x - y)
    rows.push(`${place} ${size} ${was.hung.length} (full): tied ${took}/${6 * (was.hung.length - 1)}, max ${Math.round(far[far.length - 1] ?? 0)}; branch drops ${open}, slowest ${onBranch.toFixed(1)} ms`)
  }, 60_000)

  // A group carried across a full tree must never stop the screen. The finger's answer is asked at every
  // move and the other on letting go; the limits here leave a slow machine five times what they take.
  it.each(EVERY)('never holds the finger up on the %s, %s', (place, size) => {
    let moving = 0
    let letting = 0
    for (const n of [14, 16, 24]) {
      for (const group of [1, 3, 4, 6]) {
        const plain = tree(place, size, n)
        const tasks = plain.tasks.map((t, i) => (i > 0 && i < group ? { ...t, tied: `task-${i === 1 ? 0 : i - 1 - ((i - 1) % 2)}`, spots: undefined } : t))
        const hung = layout(tasks, plain.scene, size, big).hung
        // As the screen asks it, with the bundle's place kept clear too.
        const scene = { ...plain.scene, keepClear: [...plain.scene.keepClear, BUNDLES[place][size]] }
        const points = hung.filter((h) => h.id !== 'task-0').map((h) => centre(h, size))
        for (let x = 60; x < scene.w; x += scene.w / 6) for (let y = 120; y < scene.h - 150; y += scene.h / 6) points.push([Math.round(x), Math.round(y)])
        const shown = [...hung]
        for (const at of points) {
          const a = performance.now()
          dropAt(tasks, scene, size, big, 'task-0', at, shown, true)
          const b = performance.now()
          dropAt(tasks, scene, size, big, 'task-0', at, shown)
          const c = performance.now()
          moving = Math.max(moving, b - a)
          letting = Math.max(letting, c - b)
        }
      }
    }
    rows.push(`${place} ${size} carried: worst while moving ${moving.toFixed(1)} ms, on letting go ${letting.toFixed(1)} ms`)
    expect(moving).toBeLessThan(40)
    expect(letting).toBeLessThan(300)
  }, 120_000)

  // The measurements, to read with --disableConsoleIntercept.
  it('prints the table', () => console.log(rows.join('\n')))
})
