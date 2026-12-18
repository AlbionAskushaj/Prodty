import { useEffect, useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import type { BoardApi } from './context'
import { addThing } from './doc'
import { caretAt, newId, WRITING_W } from './placing'

const isField = (target: EventTarget | null) => target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]')

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/**
 * The board's keys. Escape steps back: it drops the tool, then stops editing, then clears the selection.
 * Delete removes what is picked out, the arrows nudge it, and Ctrl or Cmd with Z, Shift and Z, or Y
 * step through the history. While a field has the caret only Escape and undo and redo are the board's;
 * every other key belongs to the words, and a field marked as keeping its own undo keeps that too. On a wide screen, a letter typed with nothing picked out and no
 * field in use starts writing at the pointer.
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
      // A key that is still composing a character (Safari reports 229) belongs to the composition,
      // even Escape, which only cancels it.
      if (e.isComposing || e.keyCode === 229) return
      // His line is not a thing: every key typed in it is its own.
      if (e.target instanceof Element && e.target.closest('[data-own-keys]')) return
      const b = board.current
      const command = (e.ctrlKey || e.metaKey) && !e.altKey
      const letter = e.key.toLowerCase()
      if (command && (letter === 'z' || letter === 'y')) {
        // A field that is not yet a thing keeps its own undo: the browser's, for what was typed in it.
        if (e.target instanceof Element && e.target.closest('[data-own-undo]')) return
        e.preventDefault()
        if (letter === 'y' || e.shiftKey) b.history.redo()
        else b.history.undo()
        return
      }
      if (e.key === 'Escape') {
        if (b.tool) b.setTool(null)
        else if (b.editing) b.edit(null)
        else if (b.selection.length > 0) b.select([])
        return
      }
      if (b.editing || isField(e.target)) return
      if (command && letter === 'a') {
        e.preventDefault()
        b.selectAll()
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && b.selection.length > 0) {
        e.preventDefault()
        b.remove(b.selection)
        return
      }
      const arrow = ARROWS[e.key]
      if (arrow && b.selection.length > 0 && !command) {
        e.preventDefault()
        const by = e.shiftKey ? 10 : 1
        b.nudge(arrow[0] * by, arrow[1] * by)
        return
      }
      if (!b.wide || b.selection.length > 0 || command || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key.length !== 1 || e.key === ' ') return
      e.preventDefault()
      const at = caretAt(pointer ? b.toWorld(pointer.x, pointer.y) : b.toWorld(b.view.w / 2, b.view.h / 2))
      const id = newId()
      // The letter is the writing's first; the field appears at once to take the next. Typing means
      // writing, so a tool waiting for a click is put down rather than left to surprise the next click.
      flushSync(() => {
        if (b.tool) b.setTool(null)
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
