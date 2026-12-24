import { afterEach, describe, expect, it } from 'vitest'
import { applyActions, hangAt, initialState, loadState, nameFamily, saveState, tieTo } from './store'
import type { AppState, Task } from './types'

afterEach(() => localStorage.clear())

const task = (id: string, more: Partial<Task> = {}): Task => ({
  id,
  treeId: 't',
  title: id,
  createdAt: `2026-01-0${'abcdefg'.indexOf(id) + 1}T00:00:00Z`,
  status: 'open',
  spots: { wide: [1, 1], phone: [2, 2] },
  ...more,
})
const state = (...tasks: Task[]): AppState => ({ ...initialState(), tasks })
const get = (s: AppState, id: string) => s.tasks.find((t) => t.id === id)!
const ties = (s: AppState) => Object.fromEntries(s.tasks.filter((t) => t.tied).map((t) => [t.id, t.tied]))

describe('tieTo', () => {
  it('ties a board and clears the spots of all that comes with it, at both sizes', () => {
    const was = state(task('a'), task('b'), task('c', { tied: 'b' }), task('d'))
    const now = tieTo(was, 'b', 'a')
    expect(ties(now)).toEqual({ b: 'a', c: 'b' })
    expect(get(now, 'b').spots).toBeUndefined()
    expect(get(now, 'c').spots).toBeUndefined()
    expect(get(now, 'a')).toBe(get(was, 'a'))
    expect(get(now, 'd')).toBe(get(was, 'd'))
  })

  it.each([
    ['itself', 'a', 'a'],
    ['a loop', 'a', 'c'],
    ['another tree', 'a', 'e'],
    ['a closed host', 'a', 'f'],
    ['a closed task', 'f', 'a'],
    ['a missing host', 'a', 'z'],
    ['a missing task', 'z', 'a'],
    ['where it already is', 'b', 'a'],
  ])('refuses %s', (_, id, host) => {
    const was = state(task('a'), task('b', { tied: 'a' }), task('c', { tied: 'b' }), task('e', { treeId: 'u' }), task('f', { status: 'done' }))
    expect(tieTo(was, id, host)).toBe(was)
  })

  it('moves the name to the new head when that one has none, and otherwise drops it', () => {
    const moved = tieTo(state(task('a'), task('b', { family: 'Moving' })), 'b', 'a')
    expect(get(moved, 'a').family).toBe('Moving')
    expect(get(moved, 'b').family).toBeUndefined()
    const joined = tieTo(state(task('a', { family: 'Taxes' }), task('b', { family: 'Moving' })), 'b', 'a')
    expect(get(joined, 'a').family).toBe('Taxes')
    expect(get(joined, 'b').family).toBeUndefined()
  })
})

describe('hangAt', () => {
  it('unties, keeps the spot, and forgets the other size for one that was tied', () => {
    const now = hangAt(state(task('a'), task('b', { tied: 'a' }), task('c', { tied: 'b' })), 'b', 'wide', [50, 60])
    expect(ties(now)).toEqual({ c: 'b' })
    expect(get(now, 'b').spots).toEqual({ wide: [50, 60] })
    expect(get(now, 'c').spots).toBeUndefined()
  })

  it('keeps the two sizes independent for a board that was not tied', () => {
    const now = hangAt(state(task('a'), task('b', { tied: 'a' })), 'a', 'phone', [50, 60])
    expect(get(now, 'a').spots).toEqual({ wide: [1, 1], phone: [50, 60] })
    expect(get(now, 'b').spots).toBeUndefined()
    expect(ties(now)).toEqual({ b: 'a' })
  })

  it('gives the same state back for no change, a closed task or a missing one', () => {
    const was = state(task('a'), task('b', { tied: 'a' }), task('f', { status: 'dropped' }))
    expect(hangAt(was, 'a', 'wide', [1, 1])).toBe(was)
    expect(hangAt(was, 'f', 'wide', [5, 5])).toBe(was)
    expect(hangAt(was, 'z', 'wide', [5, 5])).toBe(was)
  })
})

describe('nameFamily', () => {
  it('names the head, whichever of the family is asked', () => {
    const now = nameFamily(state(task('a'), task('b', { tied: 'a' }), task('c', { tied: 'b' })), 'c', '  The big move  ')
    expect(get(now, 'a').family).toBe('The big move')
    expect(get(now, 'c').family).toBeUndefined()
  })

  it('stops at 28 letters, and an empty name takes it off', () => {
    const long = nameFamily(state(task('a')), 'a', '🌳'.repeat(40))
    expect([...get(long, 'a').family!]).toHaveLength(28)
    const off = nameFamily(long, 'a', '   ')
    expect('family' in get(off, 'a')).toBe(false)
    expect(nameFamily(off, 'a', '')).toBe(off)
  })

  it('treats one whose host is closed or gone as its own head', () => {
    const now = nameFamily(state(task('a', { status: 'done' }), task('b', { tied: 'a' }), task('c', { tied: 'z' })), 'b', 'x')
    expect(get(now, 'b').family).toBe('x')
    expect(get(nameFamily(now, 'c', 'y'), 'c').family).toBe('y')
  })
})

describe.each(['complete_task', 'drop_task'] as const)('closing by %s', (type) => {
  const close = (s: AppState, taskId: string) => applyActions(s, [{ type, taskId }]).state

  it('hands a head to the oldest tied to it, name and all, moving nobody', () => {
    const was = state(task('a', { family: 'Taxes' }), task('c', { tied: 'a' }), task('b', { tied: 'a' }), task('d', { tied: 'c' }))
    const now = close(was, 'a')
    expect(ties(now)).toEqual({ c: 'b', d: 'c' })
    expect(get(now, 'b').family).toBe('Taxes')
    expect(get(now, 'a').family).toBeUndefined()
    for (const t of now.tasks) expect(t.spots).toEqual({ wide: [1, 1], phone: [2, 2] })
  })

  it('ties what hung from a middle one to the one above it', () => {
    const now = close(state(task('a', { family: 'F' }), task('b', { tied: 'a' }), task('c', { tied: 'b' }), task('d', { tied: 'b' })), 'b')
    expect(ties(now)).toEqual({ c: 'a', d: 'a' })
    expect(get(now, 'a').family).toBe('F')
  })

  it('leaves the closed one hanging by itself, so it comes back that way', () => {
    const now = close(state(task('a'), task('b', { tied: 'a' })), 'b')
    expect(get(now, 'b').tied).toBeUndefined()
  })

  it('takes a second head in the same message', () => {
    const was = state(task('a', { family: 'F' }), task('b', { tied: 'a' }), task('c', { tied: 'a' }))
    const now = applyActions(was, [{ type, taskId: 'a' }, { type, taskId: 'b' }]).state
    expect(ties(now)).toEqual({})
    expect(get(now, 'c').family).toBe('F')
  })

  it('copes with a host that is missing', () => {
    const now = close(state(task('b', { tied: 'z', family: 'F' }), task('c', { tied: 'b' })), 'b')
    expect(ties(now)).toEqual({})
    expect(get(now, 'c').family).toBe('F')
  })
})

describe('old saved state', () => {
  it('loads and closes as before', () => {
    const old = state({ id: 'a', treeId: 't', title: 'a', createdAt: '2026-01-01T00:00:00Z', status: 'open' })
    saveState(old)
    expect(loadState()).toEqual(old)
    const now = applyActions(loadState(), [{ type: 'complete_task', taskId: 'a' }]).state
    expect(Object.keys(now.tasks[0]).sort()).toEqual(['closedAt', 'createdAt', 'id', 'status', 'title', 'treeId'])
  })
})
