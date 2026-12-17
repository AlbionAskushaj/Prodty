import type { JSX } from 'react'
import { useBoardRef } from '../context'
import { addThing, setText } from '../doc'
import { TextField } from '../TextField'
import type { Thing } from '../types'

type WritingThing = Extract<Thing, { kind: 'writing' }>

/** Words written straight onto the paper, in ink, with no box around them. */
export function Writing({ thing, editing }: { thing: WritingThing; editing: boolean }): JSX.Element {
  const board = useBoardRef()
  if (!editing) return <p className="thing-text">{thing.text}</p>
  const change = (next: string) => {
    const b = board.current
    if (b.draft?.id !== thing.id) setText(b.doc, thing.id, 'text', next)
    else if (next !== '') {
      // The caret on the paper becomes writing at the first character, keeping its id and so its field.
      const { x, y, w } = thing
      b.act(() => addThing(b.doc, { kind: 'writing', x, y, w, text: next }, { id: thing.id }))
    }
  }
  return <TextField className="thing-text" value={thing.text} onChange={change} autoFocus />
}
