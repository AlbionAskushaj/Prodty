import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import { initBoard } from './doc'
import type { Peek } from '../tree/types'
import { boardDbName, PROBE_DB, SUMMARY_KEY } from './reset'

export { SUMMARY_KEY }

/** saved false means the device is not keeping changes just now. The doc still works for this visit. */
export interface OpenBoard {
  doc: Y.Doc
  saved: boolean
  /** The doc came from the device's store. False only for a fresh plain sheet put in its place. */
  loaded: boolean
  /** Why a fresh sheet stands in: the device said no, or it did not answer in time and what it holds is still there. */
  reason?: 'refused' | 'slow'
  /** Writes the whole board to the device again. Resolves once it has landed, rejects if it does not. */
  keepAll(): Promise<void>
  close(): Promise<void>
}

export interface BoardSummary {
  done: number
  total: number
  camera?: { x: number; y: number; z: number }
  /** A true look at what is on the board, for the tree. Missing on summaries written before there was one. */
  peek?: Peek | null
}

/** y-indexeddb leaves a refused open unanswered, so ask the device ourselves first. Writes nothing. */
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

/**
 * The whole board as one write to its own store. y-indexeddb's storeState does not wait for its write
 * to land, so this asks the device directly and hears whether it was kept.
 */
function writeWhole(persistence: IndexeddbPersistence, doc: Y.Doc): Promise<void> {
  return new Promise((resolve, reject) => {
    const db = persistence.db
    if (!db) return reject(new Error('not open'))
    try {
      const tx = db.transaction('updates', 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('not kept'))
      tx.onerror = () => reject(tx.error ?? new Error('not kept'))
      tx.objectStore('updates').add(Y.encodeStateAsUpdate(doc))
    } catch (error) {
      reject(error)
    }
  })
}

/**
 * Loads what the device has kept, then makes sure the board has its basics. Never rejects. Once the
 * saved board can be read it is always what opens: a device with no room only changes `saved`.
 */
export async function openBoard(boardId: string, newSeed: () => number): Promise<OpenBoard> {
  const doc = new Y.Doc()
  let persistence: IndexeddbPersistence | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let gaveUp = false
  // One give-up covers opening, loading and the write probe: a device that never answers must not leave the board blank.
  const slow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      gaveUp = true
      reject(new Error('too slow'))
    }, GIVE_UP_MS)
  })
  const load = async () => {
    await deviceAllows()
    // An answer after the give-up must not start saving a document already let go.
    if (gaveUp) throw new Error('too slow')
    persistence = new IndexeddbPersistence(boardDbName(boardId), doc)
    await persistence.whenSynced
    return persistence
  }
  const loading = load()
  // Once the give-up has won, a late refusal has nobody to tell.
  loading.catch(() => {})
  let kept: IndexeddbPersistence
  try {
    kept = await Promise.race([loading, slow])
  } catch {
    // Private windows refuse, and a stuck device never answers. Work on a plain document and say so.
    clearTimeout(timer)
    const plain = new Y.Doc()
    const late = persistence as IndexeddbPersistence | null
    late?.destroy().catch(() => {})
    doc.destroy()
    initBoard(plain, newSeed())
    return { doc: plain, saved: false, loaded: false, reason: gaveUp ? 'slow' : 'refused', keepAll: async () => {}, close: async () => plain.destroy() }
  }
  // Loaded. Whether the device takes writes just now only decides what the line says. Reading needs no room.
  const probe = deviceKeeps()
  probe.catch(() => {})
  let saved = true
  try {
    await Promise.race([probe, slow])
  } catch {
    saved = false
  }
  clearTimeout(timer)
  initBoard(doc, newSeed())
  return {
    doc,
    saved,
    loaded: true,
    keepAll: () => writeWhole(kept, doc),
    async close() {
      try {
        await kept.destroy()
      } catch {
        // Nothing more can be saved; the doc is let go either way.
      }
      doc.destroy()
    },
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

/** Lets go of every small preview, to make room. Progress and cameras stay, and each preview is made again when next needed. */
export function dropPeeks(): void {
  const all = readAll()
  for (const summary of Object.values(all)) if (summary && typeof summary === 'object') delete summary.peek
  localStorage.setItem(SUMMARY_KEY, JSON.stringify(all))
}

/** A saved board read straight from the device, without y-indexeddb, so that looking changes nothing. */
export interface KeptBoard {
  doc: Y.Doc
  /** Adds one change to what the device holds. Resolves once it has landed. */
  write(update: Uint8Array): Promise<void>
  close(): void
}

/** Null when there is no such board, and none is made. Rejects when the device refuses or does not answer. */
export function openKept(boardId: string): Promise<KeptBoard | null> {
  return new Promise((resolve, reject) => {
    let over = false
    let db: IDBDatabase | null = null
    const settle = (then: () => void) => {
      if (over) return
      over = true
      clearTimeout(timer)
      then()
    }
    const fail = (error: unknown) =>
      settle(() => {
        db?.close()
        reject(error ?? new Error('refused'))
      })
    const none = () =>
      settle(() => {
        db?.close()
        resolve(null)
      })
    const timer = setTimeout(() => fail(new Error('too slow')), GIVE_UP_MS)
    try {
      // No version asked for: a board that is there opens as it is, and one that is not asks to be made.
      const request = indexedDB.open(boardDbName(boardId))
      let missing = false
      request.onupgradeneeded = () => {
        missing = true
        // Calling off the upgrade leaves the device with no such database at all.
        request.transaction?.abort()
      }
      request.onerror = (event) => {
        event.preventDefault()
        if (missing) none()
        else fail(request.error)
      }
      request.onsuccess = () => {
        db = request.result
        if (over) return db.close()
        db.onversionchange = () => db?.close()
        if (!db.objectStoreNames.contains('updates')) return none()
        try {
          const all = db.transaction('updates').objectStore('updates').getAll()
          all.onerror = () => fail(all.error)
          all.onsuccess = () => {
            const updates = all.result as Uint8Array[]
            if (updates.length === 0) return none()
            const doc = new Y.Doc()
            try {
              for (const update of updates) Y.applyUpdate(doc, update)
            } catch (error) {
              return fail(error)
            }
            const held = db as IDBDatabase
            settle(() =>
              resolve({
                doc,
                write: (update) => addUpdate(held, update),
                close: () => {
                  held.close()
                  doc.destroy()
                },
              }),
            )
          }
        } catch (error) {
          fail(error)
        }
      }
    } catch (error) {
      fail(error)
    }
  })
}

function addUpdate(db: IDBDatabase, update: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction | null = null
    // A write still waiting when we give up is called off, so it cannot land after we have said it did not.
    const timer = setTimeout(() => {
      try {
        tx?.abort()
      } catch {
        // Already finished: its own answer is on the way.
      }
    }, GIVE_UP_MS)
    const over = (error?: unknown) => {
      clearTimeout(timer)
      if (error === undefined) resolve()
      else reject(error ?? new Error('not kept'))
    }
    try {
      tx = db.transaction('updates', 'readwrite')
      tx.oncomplete = () => over()
      tx.onabort = () => over(tx?.error ?? null)
      tx.objectStore('updates').add(update)
    } catch (error) {
      over(error)
    }
  })
}

const TICKS = 'prodty-ticks'

/** Tells a board that is open in another tab about a change made from the tree, so it does not write over it. */
export function announce(boardId: string, update: Uint8Array): void {
  try {
    const channel = new BroadcastChannel(TICKS)
    channel.postMessage({ boardId, update })
    channel.close()
  } catch {
    // No way to tell other tabs here. The change is kept all the same.
  }
}

/** Takes such changes into an open board. Call the answer when the board closes. */
export function heed(boardId: string, doc: Y.Doc): () => void {
  if (typeof BroadcastChannel !== 'function') return () => {}
  const channel = new BroadcastChannel(TICKS)
  channel.onmessage = (event: MessageEvent<{ boardId: string; update: Uint8Array }>) => {
    if (event.data?.boardId === boardId) Y.applyUpdate(doc, event.data.update, TICKS)
  }
  return () => channel.close()
}
