import { useRef, useState } from 'react'
import type { JSX } from 'react'
import { useBoardRef } from '../context'
import { addItem, removeItem, setItemDone, setItemText, setText } from '../doc'
import { TextField } from '../TextField'
import type { Thing } from '../types'

type ChecklistThing = Extract<Thing, { kind: 'checklist' }>

/** A card with a title and lines to tick. Ticking never finishes the task; it only shows how far along it is. */
export function Checklist({ thing, editing }: { thing: ChecklistThing; editing: boolean }): JSX.Element {
  const board = useBoardRef()
  const root = useRef<HTMLDivElement>(null)
  // A line just added takes the caret as it appears.
  const [fresh, setFresh] = useState<string | null>(null)
  if (!editing && fresh) setFresh(null)
  const { id, items } = thing

  // Moves the caret to the end of a line already on the card.
  const focusLine = (itemId: string) => {
    const field = root.current?.querySelector<HTMLTextAreaElement>(`[data-item="${CSS.escape(itemId)}"] textarea`)
    if (!field) return
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  }
  const addAfter = (afterId?: string) => {
    const b = board.current
    b.act(() => setFresh(addItem(b.doc, id, '', afterId)))
  }
  const toFirstLine = () => {
    if (items.length > 0) focusLine(items[0].id)
    else addAfter()
  }
  const removeLine = (at: number) => {
    // The title stays: there is always something to move up to.
    const b = board.current
    b.act(() => removeItem(b.doc, id, items[at].id))
    if (at > 0) focusLine(items[at - 1].id)
    else root.current?.querySelector<HTMLTextAreaElement>('.check-title textarea')?.focus({ preventScroll: true })
  }
  const tick = (itemId: string, done: boolean) => {
    const b = board.current
    b.act(() => setItemDone(b.doc, id, itemId, done))
  }

  return (
    <div ref={root}>
      {editing ? (
        <TextField
          className="check-title"
          value={thing.title}
          placeholder="A name for this list"
          onChange={(next) => setText(board.current.doc, id, 'title', next)}
          onEnter={toFirstLine}
          autoFocus
        />
      ) : (
        thing.title && <p className="check-title">{thing.title}</p>
      )}
      {items.map((item, at) => (
        <div key={item.id} className={`check-line${item.done ? ' done' : ''}`} data-item={item.id}>
          <button
            type="button"
            role="checkbox"
            className="tick"
            aria-checked={item.done}
            aria-label={item.text || 'An empty line'}
            onClick={(e) => {
              e.stopPropagation()
              tick(item.id, !item.done)
            }}
            onDoubleClick={(e) => e.stopPropagation()}
          />
          {editing ? (
            <TextField
              className="check-text"
              value={item.text}
              onChange={(next) => setItemText(board.current.doc, id, item.id, next)}
              onEnter={() => addAfter(item.id)}
              onBackspaceEmpty={() => removeLine(at)}
              autoFocus={fresh === item.id}
            />
          ) : (
            <span className="check-text">{item.text}</span>
          )}
        </div>
      ))}
    </div>
  )
}
