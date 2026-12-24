import * as Y from 'yjs'
import { progress, setItemDone, thingsOf } from '../board/doc'
import { peekReady } from '../board/peek'
import { announce, askToKeep, openKept, writeSummary } from '../board/storage'
import type { Task } from '../state/types'
import type { Peek } from './types'

/** The last tick asked for on each board, so the next one starts from what it left. */
const queue = new Map<string, Promise<unknown>>()

function hasItem(doc: Y.Doc, thing: string, item: string): boolean {
  const items = thingsOf(doc).get(thing)?.get('items')
  return items instanceof Y.Array && items.toArray().some((m) => (m as Y.Map<unknown>).get('id') === item)
}

async function change(boardId: string, thing: string, item: string, done: boolean) {
  const board = await openKept(boardId)
  if (!board) throw new Error('no board')
  try {
    if (!hasItem(board.doc, thing, item)) throw new Error('no such line')
    const updates: Uint8Array[] = []
    board.doc.on('update', (update: Uint8Array) => updates.push(update))
    setItemDone(board.doc, thing, item, done)
    if (updates.length) {
      const update = Y.mergeUpdates(updates)
      await board.write(update)
      announce(boardId, update)
      askToKeep()
    }
    const result: { done: number; total: number; peek: Peek | null } = { ...progress(board.doc), peek: await peekReady(board.doc) }
    writeSummary(boardId, result)
    return result
  } finally {
    board.close()
  }
}

/** Ticks or unticks one line on the real board. Resolves once the device holds it, rejects if it was not kept. */
export function tick(task: Task, thing: string, item: string, done: boolean): Promise<{ done: number; total: number; peek: Peek | null }> {
  const boardId = task.boardId ?? task.id
  const next = (queue.get(boardId) ?? Promise.resolve()).then(() => change(boardId, thing, item, done))
  queue.set(boardId, next.catch(() => {}))
  return next
}
