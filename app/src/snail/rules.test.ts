import { describe, expect, it } from 'vitest'
import { resetAll, saveState, initialState } from '../state/store'
import { NOTES_KEY, markDone, openRecord } from './record'
import { wanted } from './rules'
import type { Scene } from './rules'

const camp: Scene = { done: [], opening: null, parchment: false, awake: true, trees: 0, inTree: false, board: null, waiting: false }

describe('which note', () => {
  it('shows the letter in the opening once the parchment is there', () => {
    expect(wanted({ ...camp, opening: 'covering', awake: false })).toBeNull()
    expect(wanted({ ...camp, opening: 'covering', parchment: true })).toBe('letter')
    expect(wanted({ ...camp, opening: 'sent', parchment: true })).toBeNull()
    expect(wanted({ ...camp, opening: 'handing', parchment: true })).toBeNull()
  })
  it('shows the letter in the camp only to someone awake with no trees who never dealt with it', () => {
    expect(wanted(camp)).toBe('letter')
    expect(wanted({ ...camp, awake: false })).toBeNull()
    expect(wanted({ ...camp, done: ['letter'] })).toBeNull()
  })
  it('shows none over a replayed opening with trees', () => {
    expect(wanted({ ...camp, opening: 'covering', parchment: true, trees: 2 })).toBeNull()
  })
  it('shows the leaf note in a quiet camp with trees', () => {
    const planted = { ...camp, trees: 3, done: ['letter' as const] }
    expect(wanted(planted)).toBe('leaf')
    expect(wanted({ ...planted, waiting: true })).toBeNull()
    expect(wanted({ ...planted, inTree: true })).toBeNull()
    expect(wanted({ ...planted, opening: 'handing' })).toBeNull()
    expect(wanted({ ...planted, done: ['leaf'] })).toBeNull()
  })
  it('shows the finish note only on the board of an open task', () => {
    const board = { ...camp, trees: 1, inTree: true, board: 'open' as const }
    expect(wanted(board)).toBe('finish')
    expect(wanted({ ...board, board: 'closed' })).toBeNull()
    expect(wanted({ ...board, done: ['finish'] })).toBeNull()
  })
})

describe('what is over', () => {
  it('gives an existing camp with no record none, ever', () => {
    localStorage.clear()
    expect(openRecord(true).sort()).toEqual(['finish', 'leaf', 'letter'])
    expect(openRecord(false).sort()).toEqual(['finish', 'leaf', 'letter'])
  })
  it('still owes a newcomer the leaf after their trees are planted and the page is opened again', () => {
    localStorage.clear()
    expect(openRecord(false)).toEqual([])
    markDone([], 'letter')
    expect(openRecord(true)).toEqual(['letter'])
  })
  it('keeps what is over, and starts again after resetAll', () => {
    localStorage.clear()
    markDone(markDone(openRecord(false), 'letter'), 'leaf')
    expect(openRecord(false)).toEqual(['letter', 'leaf'])
    saveState(initialState())
    resetAll()
    expect(localStorage.getItem(NOTES_KEY)).toBeNull()
  })
  it('does not bring back what another tab has finished', () => {
    localStorage.clear()
    const mine = openRecord(false)
    markDone([...mine], 'letter')
    expect(markDone(mine, 'leaf').sort()).toEqual(['leaf', 'letter'])
    expect(openRecord(false).sort()).toEqual(['leaf', 'letter'])
  })
  it('never breaks when storage fails', () => {
    const real = globalThis.localStorage
    const broken = () => {
      throw new Error('no')
    }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: broken })
    try {
      expect(openRecord(false)).toEqual([])
      expect(markDone([], 'leaf')).toEqual(['leaf'])
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: real })
    }
  })
})
