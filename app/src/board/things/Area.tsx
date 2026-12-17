import { useMemo } from 'react'
import type { CSSProperties, JSX } from 'react'
import { useBoardRef } from '../context'
import { setText } from '../doc'
import { loopPath } from '../ink'
import { TextField } from '../TextField'
import type { Thing } from '../types'

type AreaThing = Extract<Thing, { kind: 'area' }>

const SMALLEST = 28
const LARGEST = 120
const PLACEHOLDER = 'Name this area'

/** The same number for the same id, so an area keeps its own loop and lean. */
function seedOf(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Big enough to read across the loop, never past it: about four fifths of its width, and a third of its height. */
function nameSize(name: string, w: number, h: number): number {
  // A letter of this face, with the wide spacing, takes about 0.95 of its size.
  const letters = Math.max(name.length, 6)
  return Math.round(Math.min(LARGEST, Math.max(SMALLEST, Math.min((w * 0.8) / (letters * 0.95), h / 3))))
}

/**
 * A named region of the map: a dashed loop of ink with the name lettered across its top, as a map
 * names a stretch of country. Only the name and the loop's line can be pressed; inside is empty paper.
 */
export function Area({ thing, editing }: { thing: AreaThing; editing: boolean }): JSX.Element {
  const board = useBoardRef()
  const { id, w, h, name } = thing
  const seed = seedOf(id)
  const loop = useMemo(() => loopPath({ x: 0, y: 0, w, h }, seed), [w, h, seed])
  const size = nameSize(name || PLACEHOLDER, w, h)
  const lean = ((seed % 61) - 30) / 10
  const style = { fontSize: size, top: -size * 0.32, rotate: `${lean}deg` } as CSSProperties
  return (
    <>
      <svg className="area-loop" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <path className="area-hit" d={loop} />
        <path className="area-line" d={loop} />
      </svg>
      <div className="area-label" style={style}>
        {editing ? (
          <TextField
            className="area-name area-field"
            value={name}
            placeholder={PLACEHOLDER}
            onChange={(next) => setText(board.current.doc, id, 'name', next.replace(/[\r\n]+/g, ' '))}
            onEnter={() => board.current.edit(null)}
            autoFocus
          />
        ) : (
          name && <span className="area-name">{name}</span>
        )}
      </div>
    </>
  )
}
