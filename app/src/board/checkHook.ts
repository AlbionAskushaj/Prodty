import { useEffect } from 'react'
import type * as Y from 'yjs'
import { addThing, patchThings } from './doc'

/**
 * For the browser checks only: with `prodty.check` set to 1 in this browser, the open board's document
 * and two of its changes are reachable as `window.__board`. A normal run never sets it.
 */
export function useCheckHook(doc: Y.Doc, act: (change: () => void) => void): void {
  useEffect(() => {
    let on = false
    try {
      on = localStorage.getItem('prodty.check') === '1'
    } catch {
      return
    }
    if (!on) return
    const hook = {
      doc,
      addThing: (...args: Parameters<typeof addThing> extends [unknown, ...infer R] ? R : never) => addThing(doc, ...args),
      patchThings: (...args: Parameters<typeof patchThings> extends [unknown, ...infer R] ? R : never) => act(() => patchThings(doc, ...args)),
    }
    ;(window as unknown as { __board?: typeof hook }).__board = hook
    return () => {
      delete (window as unknown as { __board?: typeof hook }).__board
    }
  }, [doc, act])
}
