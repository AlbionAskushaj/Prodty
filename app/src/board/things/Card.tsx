import type { JSX } from 'react'
import { useBoardRef } from '../context'
import { setText } from '../doc'
import { TextField } from '../TextField'
import type { Thing } from '../types'

type CardThing = Extract<Thing, { kind: 'card' }>

/** A card of paper pinned to the map. */
export function Card({ thing, editing }: { thing: CardThing; editing: boolean }): JSX.Element {
  const board = useBoardRef()
  if (!editing) return <p className="thing-text">{thing.text}</p>
  return (
    <TextField
      className="thing-text"
      value={thing.text}
      onChange={(next) => setText(board.current.doc, thing.id, 'text', next)}
      autoFocus
    />
  )
}
