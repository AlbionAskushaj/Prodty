import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import { initBoard } from './doc'
import { boardDbName, PROBE_DB, SUMMARY_KEY } from './reset'

export { SUMMARY_KEY }

/** saved false means the device refused to keep it. The doc still works for this visit. */
export interface OpenBoard {
  doc: Y.Doc
  saved: boolean
  close(): Promise<void>
}

export interface BoardSummary {
  done: number
  total: number
  camera?: { x: number; y: number; z: number }
}

// The probe is never the board's own database: opening that without y-indexeddb's setup would
// leave it without its stores.
/** y-indexeddb leaves a refused open unanswered, so ask the device ourselves first. */
function deviceAllows(): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(PROBE_DB)
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('blocked'))
    } catch (error) {
      reject(error)
    }
  })
}

const GIVE_UP_MS = 3000

/** Loads what the device has kept, then makes sure the board has its basics. Never rejects. */
export async function openBoard(boardId: string, newSeed: () => number): Promise<OpenBoard> {
  const doc = new Y.Doc()
  let persistence: IndexeddbPersistence | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let gaveUp = false
  // The give-up covers the probe too: a device that never answers must not leave the board blank.
  const slow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      gaveUp = true
      reject(new Error('too slow'))
    }, GIVE_UP_MS)
  })
  const load = async () => {
    await deviceAllows()
    // A probe that answers after the give-up must not start saving a document already let go.
    if (gaveUp) throw new Error('too slow')
    persistence = new IndexeddbPersistence(boardDbName(boardId), doc)
    await persistence.whenSynced
    return persistence
  }
  const loading = load()
  // Once the give-up has won, a late refusal has nobody to tell.
  loading.catch(() => {})
  try {
    const kept = await Promise.race([loading, slow])
    clearTimeout(timer)
    initBoard(doc, newSeed())
    return {
      doc,
      saved: true,
      async close() {
        try {
          await kept.destroy()
        } catch {
          // Nothing more can be saved; the doc is let go either way.
        }
        doc.destroy()
      },
    }
  } catch {
    // Private windows and full disks refuse. Work on a plain document and say so through `saved`.
    clearTimeout(timer)
    const plain = new Y.Doc()
    const late = persistence as IndexeddbPersistence | null
    late?.destroy().catch(() => {})
    doc.destroy()
    initBoard(plain, newSeed())
    return { doc: plain, saved: false, close: async () => plain.destroy() }
  }
}

function readAll(): Record<string, BoardSummary> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SUMMARY_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, BoardSummary>) : {}
  } catch {
    // Storage can be unavailable or hold something unreadable. Treat it as empty.
    return {}
  }
}

export function readSummary(boardId: string): BoardSummary | null {
  const found = readAll()[boardId]
  return found && typeof found === 'object' ? found : null
}

export function writeSummary(boardId: string, patch: Partial<BoardSummary>): void {
  try {
    const all = readAll()
    all[boardId] = { done: 0, total: 0, ...(all[boardId] as Partial<BoardSummary> | undefined), ...patch }
    localStorage.setItem(SUMMARY_KEY, JSON.stringify(all))
  } catch {
    // See readAll. The summary is only a convenience for the tree view.
  }
}
