import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import { initBoard } from './doc'
import { boardDbName, PROBE_DB, SUMMARY_KEY } from './reset'

export { SUMMARY_KEY }

/** saved false means the device refused to keep it. The doc still works for this visit. */
export interface OpenBoard {
  doc: Y.Doc
  saved: boolean
  /** Why it is not kept: the device said no, or it did not answer in time and what it holds is still there. */
  reason?: 'refused' | 'slow'
  close(): Promise<void>
}

export interface BoardSummary {
  done: number
  total: number
  camera?: { x: number; y: number; z: number }
}

// The probe is never the board's own database: opening that without y-indexeddb's setup would
// leave it without its stores.
const PROBE_VERSION = 2
const PROBE_STORE = 'probe'
const PROBE_KEY = 'room'
/** About 64 KB: enough that a device with no room left refuses it. */
const PROBE_BYTES = 64 * 1024

/**
 * Whether the device keeps a write just now. y-indexeddb leaves a refused open unanswered and never says
 * when a write fails, so ask the device ourselves: a real write, in its own transaction, kept or not.
 * A small write can still pass while a larger one fails on a nearly full device.
 */
export function deviceKeeps(): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(PROBE_DB, PROBE_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(PROBE_STORE)) db.createObjectStore(PROBE_STORE)
      }
      request.onerror = () => reject(request.error ?? new Error('refused'))
      // An older tab holding the probe open makes this wait, not fail: it answers once that tab lets go.
      request.onsuccess = () => {
        const db = request.result
        // A newer version elsewhere must not wait on this one.
        db.onversionchange = () => db.close()
        const done = (kept: boolean, error?: unknown) => {
          db.close()
          if (kept) resolve()
          else reject(error ?? new Error('not kept'))
        }
        try {
          const tx = db.transaction(PROBE_STORE, 'readwrite')
          tx.oncomplete = () => done(true)
          tx.onabort = () => done(false, tx.error)
          tx.onerror = () => done(false, tx.error)
          tx.objectStore(PROBE_STORE).put(new Uint8Array(PROBE_BYTES), PROBE_KEY)
        } catch (error) {
          done(false, error)
        }
      }
    } catch (error) {
      reject(error)
    }
  })
}

const GIVE_UP_MS = 3000

export const ASKED_TO_KEEP_KEY = 'prodty.persist.asked'

/**
 * Asks the browser, once per device, to keep the boards when it runs short of room. Called after a change
 * the person makes, never on opening, since some browsers ask the person a question. The answer and any
 * error are ignored: the boards work either way. A check run asks only when it says it wants to.
 */
export function askToKeep(): void {
  try {
    if (localStorage.getItem(ASKED_TO_KEEP_KEY)) return
    if (navigator.webdriver && localStorage.getItem('prodty.check.persist') !== '1') return
    localStorage.setItem(ASKED_TO_KEEP_KEY, '1')
    navigator.storage?.persist?.().catch(() => {})
  } catch {
    // Storage that cannot be read or written: nothing to remember it by, so do not ask.
  }
}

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
    await deviceKeeps()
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
    return { doc: plain, saved: false, reason: gaveUp ? 'slow' : 'refused', close: async () => plain.destroy() }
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
