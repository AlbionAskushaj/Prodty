import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addThing, readMeta, thingsOf } from './doc'
import { openBoard, readSummary, SUMMARY_KEY, writeSummary } from './storage'

const card = { kind: 'card' as const, x: 0, y: 0, w: 200, text: 'hello' }

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('openBoard', () => {
  it('keeps a board between openings', async () => {
    const first = await openBoard('b1', () => 111)
    expect(first.saved).toBe(true)
    const id = addThing(first.doc, card)
    await first.close()

    const second = await openBoard('b1', () => 222)
    expect(thingsOf(second.doc).has(id)).toBe(true)
    expect(readMeta(second.doc).seed).toBe(111)
    await second.close()
  })

  it('two tabs do not wipe each other', async () => {
    const [a, b] = await Promise.all([openBoard('b2', () => 1), openBoard('b2', () => 2)])
    const x = addThing(a.doc, { ...card, text: 'X' })
    const y = addThing(b.doc, { ...card, text: 'Y' })
    await Promise.all([a.close(), b.close()])

    const again = await openBoard('b2', () => 3)
    expect(thingsOf(again.doc).has(x)).toBe(true)
    expect(thingsOf(again.doc).has(y)).toBe(true)
    await again.close()
  })

  it('still opens when the device refuses to save', async () => {
    vi.stubGlobal('indexedDB', {
      open() {
        throw new Error('storage refused')
      },
    })
    const board = await openBoard('b3', () => 7)
    expect(board.saved).toBe(false)
    expect(readMeta(board.doc).seed).toBe(7)
    const id = addThing(board.doc, card)
    expect(thingsOf(board.doc).has(id)).toBe(true)
    await board.close()
  })

  it('gives up on a device that never answers', async () => {
    vi.useFakeTimers()
    // A request whose success and error never come.
    vi.stubGlobal('indexedDB', { open: () => ({}) })
    try {
      const opening = openBoard('b4', () => 9)
      await vi.advanceTimersByTimeAsync(3000)
      const board = await opening
      expect(board.saved).toBe(false)
      expect(readMeta(board.doc).seed).toBe(9)
      await board.close()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('summary', () => {
  it('summary round trip', () => {
    const camera = { x: 10, y: 20, z: 1.5 }
    writeSummary('b', { done: 2, total: 4 })
    writeSummary('b', { camera })
    expect(readSummary('b')).toEqual({ done: 2, total: 4, camera })
  })

  it('readSummary is null for an unknown board and for unreadable storage', () => {
    expect(readSummary('nobody')).toBeNull()
    localStorage.setItem(SUMMARY_KEY, '{not json')
    expect(readSummary('b')).toBeNull()
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('blocked')
      },
      setItem() {
        throw new Error('blocked')
      },
    })
    expect(readSummary('b')).toBeNull()
    expect(() => writeSummary('b', { done: 1, total: 1 })).not.toThrow()
  })
})
