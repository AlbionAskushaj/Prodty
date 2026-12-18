import { beforeEach, describe, expect, it } from 'vitest'
import { closedTasks, ensureBoard, initialState, loadState } from './store'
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
