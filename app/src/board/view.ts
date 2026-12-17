import type * as Y from 'yjs'
import { readMeta, readThing, thingsOf } from './doc'
import type { BoardMeta, Thing } from './types'

export interface BoardSnapshot { things: Thing[]; fallen: Thing[]; byId: Map<string, Thing>; meta: BoardMeta }  // things: standing, lowest layer first

/** A snapshot React can read. A thing nobody touched keeps the very same object, so its view need not redraw. */
export function createBoardView(doc: Y.Doc): { subscribe(cb: () => void): () => void; getSnapshot(): BoardSnapshot } {
  const things = thingsOf(doc)
  const meta = doc.getMap('meta')
  const cache = new Map<string, Thing>()
  const listeners = new Set<() => void>()

  function build(): BoardSnapshot {
    const byId = new Map<string, Thing>()
    things.forEach((m, id) => {
      let thing = cache.get(id)
      if (!thing) {
        thing = readThing(m)
        cache.set(id, thing)
      }
      byId.set(id, thing)
    })
    for (const id of [...cache.keys()]) if (!byId.has(id)) cache.delete(id)
    const all = [...byId.values()]
    return {
      things: all.filter(t => !t.fallen).sort((a, b) => a.layer - b.layer),
      fallen: all.filter(t => t.fallen),
      byId,
      meta: readMeta(doc),
    }
  }

  let snapshot = build()

  function changed(events: Y.YEvent<Y.AbstractType<unknown>>[]) {
    for (const e of events) {
      if (e.target === things) {
        // Added, replaced or removed things.
        for (const id of (e as Y.YMapEvent<unknown>).keysChanged) cache.delete(id)
      } else if (e.path.length > 0) {
        cache.delete(e.path[0] as string)
      }
    }
    snapshot = build()
    listeners.forEach(cb => cb())
  }

  // Watching the maps deeply gives one call per transaction.
  things.observeDeep(changed)
  meta.observeDeep(() => {
    snapshot = build()
    listeners.forEach(cb => cb())
  })

  return {
    subscribe(cb) {
      listeners.add(cb)
      return () => { listeners.delete(cb) }
    },
    getSnapshot: () => snapshot,
  }
}
