import { useMemo } from 'react'
import type { JSX } from 'react'
import { NO_PRESSURE, strokePath } from '../ink'
import type { Thing } from '../types'

type StrokeThing = Extract<Thing, { kind: 'stroke' }>

/** Ink drawn with the pen. Only the ink itself can be pressed, never the paper inside a loop of it. */
export function Stroke({ thing }: { thing: StrokeThing }): JSX.Element {
  const { points, w, h } = thing
  const d = useMemo(() => strokePath(points, points.some((p, i) => i % 3 === 2 && p !== NO_PRESSURE)), [points])
  return (
    <svg className="stroke-ink" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
