import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readSummary, writeSummary } from '../board/storage'
import { changedElsewhere, closedTasks, ensureBoard, hangTasks, initialState, loadState, saveState } from './store'
import type { AppState, Task } from './types'

function task(over: Partial<Task> & { id: string }): Task {
  return { treeId: 't1', title: over.id, createdAt: '2026-12-01T00:00:00.000Z', status: 'open', ...over }
}

function stateWith(tasks: Task[]): AppState {
  return { ...initialState(), tasks }
}

beforeEach(() => localStorage.clear())

describe('ensureBoard', () => {
  it('ensureBoard gives a leaf one board for good', () => {
    const state = stateWith([task({ id: 'a' })])
    const first = ensureBoard(state, 'a')
    expect(first.boardId).toBeTruthy()
    // The leaf's own id, so a second tab holding older state finds the same board.
    expect(first.boardId).toBe('a')
    expect(first.state.tasks[0].boardId).toBe(first.boardId)
    const second = ensureBoard(first.state, 'a')
    expect(second.boardId).toBe(first.boardId)
    expect(second.state).toBe(first.state)
  })

  it('ensureBoard keeps a board id made before, so boards opened earlier stay reachable', () => {
    const state = stateWith([task({ id: 'a', boardId: 'made-earlier' })])
    const result = ensureBoard(state, 'a')
    expect(result.boardId).toBe('made-earlier')
    expect(result.state).toBe(state)
  })

  it('two tabs giving the same leaf a board agree on it', () => {
    const older = stateWith([task({ id: 'a' })])
    expect(ensureBoard(older, 'a').boardId).toBe(ensureBoard(older, 'a').boardId)
  })

  it('ensureBoard on an unknown task changes nothing', () => {
    const state = stateWith([task({ id: 'a' })])
    const result = ensureBoard(state, 'zzz')
    expect(result.boardId).toBeNull()
    expect(result.state).toBe(state)
  })
})

describe('closedTasks', () => {
  it('lists finished and let go, newest first, for one tree', () => {
    const state = stateWith([
      task({ id: 'open' }),
      task({ id: 'old', status: 'done', closedAt: '2026-12-02T00:00:00.000Z' }),
      task({ id: 'new', status: 'dropped', closedAt: '2026-12-05T00:00:00.000Z' }),
      task({ id: 'other', treeId: 't2', status: 'done', closedAt: '2026-12-06T00:00:00.000Z' }),
    ])
    expect(closedTasks(state, 't1').map((t) => t.id)).toEqual(['new', 'old'])
  })
})

describe('older saved state', () => {
  it('a state saved before boards existed still loads', () => {
    const old = stateWith([task({ id: 'a' })])
    localStorage.setItem('prodty.state.v1', JSON.stringify(old))
    const loaded = loadState()
    expect(loaded.tasks).toHaveLength(1)
    expect(loaded.tasks[0].boardId).toBeUndefined()
    expect(ensureBoard(loaded, 'a').boardId).toBeTruthy()
  })
})

describe('hangTasks', () => {
  const task = { id: 'a', treeId: 't', title: 'x', createdAt: '2026-01-01', status: 'open' as const }
  const state = { ...initialState(), tasks: [task] }

  it('keeps a spot for each size', () => {
    const wide = hangTasks(state, 'wide', { a: [10, 20] })
    const both = hangTasks(wide, 'phone', { a: [1, 2], nobody: [0, 0] })
    expect(both.tasks[0].spots).toEqual({ wide: [10, 20], phone: [1, 2] })
  })

  it('gives the same state back when nothing is new', () => {
    const wide = hangTasks(state, 'wide', { a: [10, 20] })
    expect(hangTasks(wide, 'wide', { a: [10, 20] })).toBe(wide)
    expect(hangTasks(state, 'wide', {})).toBe(state)
  })

  it('loads state saved before there were spots as it was', () => {
    localStorage.setItem('prodty.state.v1', JSON.stringify(state))
    expect(loadState().tasks).toEqual([task])
    localStorage.clear()
  })
})

describe('two tabs and a full device', () => {
  it('hears of a change another tab made, once, and not of its own', () => {
    saveState(stateWith([task({ id: 'a' })]))
    expect(changedElsewhere()).toBeNull()
    localStorage.setItem('prodty.state.v1', JSON.stringify(stateWith([task({ id: 'a' }), task({ id: 'b' })])))
    expect(changedElsewhere()?.tasks.map((t) => t.id)).toEqual(['a', 'b'])
    expect(changedElsewhere()).toBeNull()
  })

  it('gives up the previews, not the tasks, when there is no room', () => {
    writeSummary('a', { done: 1, total: 2, peek: { kind: 'picture', thumb: 'x'.repeat(500) } })
    const real = localStorage.setItem.bind(localStorage)
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'prodty.state.v1' && JSON.stringify(readSummary('a')).includes('xxxx')) throw new DOMException('full', 'QuotaExceededError')
      real(key, value)
    })
    saveState(stateWith([task({ id: 'new' })]))
    full.mockRestore()
    expect(loadState().tasks.map((t) => t.id)).toEqual(['new'])
    expect(readSummary('a')).toEqual({ done: 1, total: 2 })
  })

  it('a save that could not land is not mistaken for news from another tab', () => {
    saveState(stateWith([task({ id: 'a' })]))
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    saveState(stateWith([task({ id: 'a' }), task({ id: 'b' })]))
    full.mockRestore()
    expect(changedElsewhere()).toBeNull()
  })
})
