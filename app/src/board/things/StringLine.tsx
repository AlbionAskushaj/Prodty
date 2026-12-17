import type { JSX } from 'react'
import { stringPath } from '../ink'
import type { Point, Thing } from '../types'

type StringThing = Extract<Thing, { kind: 'string' }>

/** Room round the line, so the wide band that can be pressed is not cut off. */
const PAD = 12

/**
 * A dashed route drawn between two things, or ending in empty paper. Its ends are worked out by the
 * board from where the things it is tied to stand now, so it follows them. A free end has a small knot.
 */
export function StringLine({ thing, ends }: { thing: StringThing; ends: { a: Point; b: Point } }): JSX.Element {
  const { a, b } = ends
  const x = Math.min(a.x, b.x) - PAD
  const y = Math.min(a.y, b.y) - PAD
  const w = Math.abs(a.x - b.x) + PAD * 2
  const h = Math.abs(a.y - b.y) + PAD * 2
  const d = stringPath(a, b)
  return (
    <svg className="string-svg" style={{ left: x, top: y }} width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true">
      <path className="string-hit" d={d} />
      <path className="string-line" d={d} />
      {!thing.from.thing && <circle className="string-knot" cx={a.x} cy={a.y} r={3} />}
      {!thing.to.thing && <circle className="string-knot" cx={b.x} cy={b.y} r={3} />}
    </svg>
  )
}
