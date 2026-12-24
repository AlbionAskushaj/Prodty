import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addThing, progress, thingsOf } from '../board/doc'
import { boardDbName } from '../board/reset'
import { heed, openBoard, readSummary } from '../board/storage'
import type { Task } from '../state/types'
import { tick } from './tick'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const task = (id: string): Task => ({ id, treeId: 't', title: 'x', createdAt: '2026-01-01', status: 'open', boardId: id })

async function withList(id: string) {
  const board = await openBoard(id, () => 1)
  const list = addThing(board.doc, {
    kind: 'checklist', x: 0, y: 0, w: 200, title: '',
    items: [{ id: 'a', text: 'A', done: false }, { id: 'b', text: 'B', done: false }],
  })
  await board.keepAll()
  await board.close()
  return list
}
async function reread(id: string) {
  const board = await openBoard(id, () => 1)
  const count = progress(board.doc)
  await board.close()
  return count
}

describe('tick', () => {
  it('lands on the real board and in the summary', async () => {
    const list = await withList('k1')
    const result = await tick(task('k1'), list, 'a', true)
    expect(result).toMatchObject({ done: 1, total: 2, peek: { kind: 'list', items: [{ id: 'a', done: true }, { id: 'b', done: false }] } })
    expect(readSummary('k1')).toMatchObject(result)
    expect(await reread('k1')).toEqual({ done: 1, total: 2 })
  })

  it('lands both of two quick ticks, and the last of a quick tick and untick', async () => {
    const list = await withList('k2')
    const [, both] = await Promise.all([tick(task('k2'), list, 'a', true), tick(task('k2'), list, 'b', true)])
    expect(both).toMatchObject({ done: 2, total: 2 })
    void tick(task('k2'), list, 'a', false)
    void tick(task('k2'), list, 'a', true)
    await tick(task('k2'), list, 'a', false)
    expect(await reread('k2')).toEqual({ done: 1, total: 2 })
  })

  it('rejects for a board that is not there, and makes none', async () => {
    await expect(tick(task('k3'), 'x', 'a', true)).rejects.toThrow()
    expect((await indexedDB.databases()).some((d) => d.name === boardDbName('k3'))).toBe(false)
  })

  it('rejects for a line that is not there, and goes on working', async () => {
    const list = await withList('k4')
    await expect(tick(task('k4'), list, 'z', true)).rejects.toThrow()
    await expect(tick(task('k4'), list, 'a', true)).resolves.toMatchObject({ done: 1 })
  })

  it('rejects when the device does not keep it', async () => {
    const list = await withList('k5')
    const add = IDBObjectStore.prototype.add
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['add']>) {
      const request = add.apply(this, args)
      this.transaction.abort()
      return request
    })
    await expect(tick(task('k5'), list, 'a', true)).rejects.toBeDefined()
    expect(readSummary('k5')).toBeNull()
    vi.restoreAllMocks()
    expect(await reread('k5')).toEqual({ done: 0, total: 2 })
  })

  it('rejects when the device never answers', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('indexedDB', { open: () => ({}) })
    try {
      const refused = expect(tick(task('k6'), 'x', 'a', true)).rejects.toThrow('too slow')
      await vi.advanceTimersByTimeAsync(3000)
      await refused
    } finally {
      vi.useRealTimers()
    }
  })

  it('reaches a board that is open elsewhere, so its later changes keep the tick', async () => {
    const list = await withList('k7')
    const open = await openBoard('k7', () => 1)
    const stop = heed('k7', open.doc)
    await tick(task('k7'), list, 'a', true)
    await vi.waitFor(() => expect(progress(open.doc).done).toBe(1))
    addThing(open.doc, { kind: 'card', x: 0, y: 0, w: 100, text: 'later' })
    await open.keepAll()
    stop()
    await open.close()
    const again = await openBoard('k7', () => 1)
    expect(progress(again.doc).done).toBe(1)
    expect(thingsOf(again.doc).size).toBe(2)
    await again.close()
  })
})
