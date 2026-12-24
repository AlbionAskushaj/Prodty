import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyActions, bringBack, familyName, hangAt, initialState, letGo, loadState, mark, nameFamily, saveState, tieTo } from './store'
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

  it.each([
    ['an unnamed', undefined, 'Moving'],
    ['a named', 'Taxes', 'Taxes'],
  ])('gives both names back after a mistaken drop on %s host', (_, hosts, shown) => {
    const was = state(task('a', { family: hosts }), task('b', { family: 'Moving' }), task('c', { tied: 'b' }))
    const tied = tieTo(was, 'b', 'a')
    expect(familyName(tied.tasks, 'c')).toBe(shown)
    const back = hangAt(tied, 'b', 'wide', [9, 9])
    expect(familyName(back.tasks, 'a')).toBe(hosts)
    expect(familyName(back.tasks, 'c')).toBe('Moving')
  })

  it('takes a borrowed name off for good, and lets a new one cover it only while tied', () => {
    const tied = tieTo(state(task('a'), task('b', { family: 'Moving' })), 'b', 'a')
    const off = nameFamily(tied, 'a', '')
    expect(familyName(off.tasks, 'a')).toBeUndefined()
    expect('family' in get(off, 'b')).toBe(false)
    const renamed = hangAt(nameFamily(tied, 'a', 'House'), 'b', 'wide', [9, 9])
    expect([familyName(renamed.tasks, 'a'), familyName(renamed.tasks, 'b')]).toEqual(['House', 'Moving'])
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

describe.each(['complete_task', 'drop_task'] as const)('a name brought into a family, closing by %s', (type) => {
  const close = (s: AppState, taskId: string) => applyActions(s, [{ type, taskId }]).state

  it('goes on showing when the board that brought it closes', () => {
    const now = close(tieTo(state(task('a'), task('b', { family: 'Trip' })), 'b', 'a'), 'b')
    expect(familyName(now.tasks, 'a')).toBe('Trip')
  })

  it('goes on showing when the head closes', () => {
    const now = close(tieTo(state(task('a'), task('c', { tied: 'a' }), task('b', { family: 'Trip' })), 'b', 'a'), 'a')
    expect(familyName(now.tasks, 'b')).toBe('Trip')
    expect(familyName(now.tasks, 'c')).toBe('Trip')
  })
})

describe('mark', () => {
  it('turns on and off, and survives a reload', () => {
    const on = mark(state(task('a'), task('b')), 'a')
    expect(get(on, 'a').matters).toBe(true)
    saveState(on)
    expect(get(loadState(), 'a').matters).toBe(true)
    expect('matters' in get(mark(on, 'a'), 'a')).toBe(false)
  })

  it('gives the same state back for a closed or missing task', () => {
    const was = state(task('a', { status: 'done' }))
    expect(mark(was, 'a')).toBe(was)
    expect(mark(was, 'z')).toBe(was)
  })

  it('cannot be set by anything the wizard returns', () => {
    const planted = applyActions(state(), [{ type: 'plant_tree', name: 'T' }]).state
    const now = applyActions(planted, [{ type: 'add_task', treeName: 'T', title: 'x', matters: true } as never]).state
    expect('matters' in now.tasks[0]).toBe(false)
  })
})

describe('the name that shows stays', () => {
  const groups = () => {
    // Two named groups dropped under a board with no name, the younger named one first.
    const was = state(task('a'), task('b', { family: 'Trip' }), task('c', { family: 'Moving' }), task('d', { tied: 'b' }), task('e', { tied: 'c' }))
    vi.useFakeTimers()
    const first = tieTo(was, 'c', 'a')
    vi.advanceTimersByTime(1000)
    const second = tieTo(first, 'b', 'a')
    vi.useRealTimers()
    return second
  }

  it('is the first brought in, however old its board', () => {
    expect(familyName(groups().tasks, 'a')).toBe('Moving')
  })

  it.each(['a', 'b', 'd', 'e'])('when %s is finished, which did not own it', (id) => {
    const now = applyActions(groups(), [{ type: 'complete_task', taskId: id }]).state
    expect(familyName(now.tasks, 'c')).toBe('Moving')
  })

  it('and is handed on when its owner is finished', () => {
    const now = applyActions(groups(), [{ type: 'complete_task', taskId: 'c' }]).state
    expect(familyName(now.tasks, 'a')).toBe('Moving')
    expect(familyName(now.tasks, 'e')).toBe('Moving')
  })
})

describe('letGo and bringBack', () => {
  const group = () =>
    state(
      task('a', { family: 'Taxes' }),
      task('b', { tied: 'a', matters: true, boardId: 'leaf-b' }),
      task('c', { tied: 'b' }),
      task('d', { tied: 'a' }),
    )
  const same = (now: AppState, was: AppState) => {
    for (const t of was.tasks) {
      const { backAt: _, tiedAt: __, ...after } = get(now, t.id)
      expect(after).toEqual(t)
    }
  }

  it.each(['a', 'b', 'c', 'd'])('puts %s back just as it was', (id) => {
    const was = group()
    const gone = letGo(was, id)
    expect(get(gone, id).status).toBe('dropped')
    expect(gone.tasks.filter((t) => t.status === 'open')).toHaveLength(3)
    expect(gone.embers).toBe(was.embers)
    saveState(gone)
    const back = bringBack(loadState(), id)
    expect(back.embers).toBe(was.embers)
    same(back, was)
  })

  it('keeps the group and its name while one is away', () => {
    const gone = letGo(group(), 'a')
    expect(familyName(gone.tasks, 'b')).toBe('Taxes')
    expect(familyName(gone.tasks, 'd')).toBe('Taxes')
  })

  it('leaves a new name alone', () => {
    const back = bringBack(nameFamily(letGo(group(), 'a'), 'b', 'Money'), 'a')
    expect(familyName(back.tasks, 'a')).toBe('Money')
    expect('family' in get(back, 'a')).toBe(false)
  })

  it('comes back untied when its host has closed, and pulls nobody who has since moved', () => {
    const hostGone = bringBack(applyActions(letGo(group(), 'c'), [{ type: 'complete_task', taskId: 'b' }]).state, 'c')
    expect(get(hostGone, 'c').tied).toBeUndefined()
    const movedOn = bringBack(hangAt(letGo(group(), 'b'), 'c', 'wide', [7, 7]), 'b')
    expect(get(movedOn, 'c').tied).toBeUndefined()
    expect(get(movedOn, 'b').tied).toBe('a')
  })

  it('brings back one let go before anything was kept, and one the wizard dropped', () => {
    const old = bringBack(state(task('a', { status: 'dropped', closedAt: 'x' })), 'a')
    expect(get(old, 'a').status).toBe('open')
    expect('closedAt' in get(old, 'a')).toBe(false)
    const dropped = applyActions(group(), [{ type: 'drop_task', taskId: 'b' }]).state
    same(bringBack(dropped, 'b'), group())
  })

  it('gives the same state back for what cannot be done', () => {
    const was = state(task('a'), task('b', { status: 'done' }))
    expect(letGo(was, 'b')).toBe(was)
    expect(letGo(was, 'z')).toBe(was)
    expect(bringBack(was, 'a')).toBe(was)
    expect(bringBack(was, 'b')).toBe(was)
    expect(bringBack(was, 'z')).toBe(was)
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

describe('hanging a family where a drop said', () => {
  const t = (id: string, spot: [number, number], tied?: string): Task => ({ id, treeId: 't', title: id, createdAt: id, status: 'open', tied, spots: { wide: spot } })
  const before: AppState = { ...initialState(), tasks: [t('a', [100, 100]), t('b', [100, 250], 'a'), t('c', [500, 100])] }

  it('keeps the places given when tying', () => {
    const after = tieTo(before, 'c', 'a', 'wide', { a: [120, 100], b: [100, 260], c: [260, 250] })
    expect(after.tasks.map((x) => x.spots?.wide)).toEqual([[120, 100], [100, 260], [260, 250]])
  })

  it('rearranges a family whose head is let go where it already hangs', () => {
    const after = hangAt(before, 'a', 'wide', [100, 100], { a: [100, 100], b: [40, 250] })
    expect(after.tasks[1].spots?.wide).toEqual([40, 250])
    expect(hangAt(before, 'a', 'wide', [100, 100], { a: [100, 100], b: [100, 250] })).toBe(before)
  })
})
