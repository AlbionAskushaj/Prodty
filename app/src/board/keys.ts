import { useEffect, useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import type { BoardApi } from './context'
import { addThing } from './doc'
import { caretAt, newId, WRITING_W } from './placing'

const isField = (target: EventTarget | null) => target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]')

/**
 * The board's keys. Escape steps back: it stops editing, then drops the tool, then clears the selection.
 * On a wide screen, a letter typed with nothing picked out and no field in use starts writing at the pointer.
 */
export function useBoardKeys(api: BoardApi): void {
  const board = useRef(api)
  useLayoutEffect(() => {
    board.current = api
  })

  useEffect(() => {
    let pointer: { x: number; y: number } | null = null
    const track = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY }
    }
    const key = (e: KeyboardEvent) => {
      const b = board.current
      if (e.key === 'Escape') {
        if (b.editing) b.edit(null)
        else if (b.tool) b.setTool(null)
        else if (b.selection.length > 0) b.select([])
        return
      }
      if (!b.wide || b.editing || b.selection.length > 0 || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
      if (e.key.length !== 1 || e.key === ' ' || isField(e.target)) return
      e.preventDefault()
      const at = caretAt(pointer ? b.toWorld(pointer.x, pointer.y) : b.toWorld(b.view.w / 2, b.view.h / 2))
      const id = newId()
      // The letter is the writing's first; the field appears at once to take the next.
      flushSync(() => {
        b.act(() => addThing(b.doc, { kind: 'writing', ...at, w: WRITING_W, text: e.key }, { id }))
        b.edit(id)
      })
    }
    window.addEventListener('pointermove', track)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointermove', track)
      window.removeEventListener('keydown', key)
    }
  }, [])
}
