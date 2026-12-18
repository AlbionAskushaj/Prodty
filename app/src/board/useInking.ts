import { useRef } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import { flushSync } from 'react-dom'
import { toScreen } from './camera'
import type { BoardApi } from './context'
import { addThing } from './doc'
import type { GestureHandlers } from './gestures'
import { canFasten, NO_PRESSURE, round2, stringPath, strokeBox, strokePath, thin } from './ink'
import { newId } from './placing'
import type { Point, StringEnd } from './types'
import type { BoardSnapshot } from './view'

/** A string dragged less than this, in screen pixels, was a tap. */
const STRING_SLOP = 8
export const STRING_HOW = 'Drag from one thing to another to tie them together with string.'

interface InkingParts {
  api: BoardApi
  rootRef: RefObject<HTMLDivElement | null>
  /** The latest snapshot, for reading outside of rendering. */
  latest: RefObject<BoardSnapshot>
  setSelection: Dispatch<SetStateAction<string[]>>
  setLine: Dispatch<SetStateAction<string | null>>
}

/**
 * The pen and the string. What is being drawn goes straight onto its own path, never through a render,
 * and becomes a thing in one change when it is let go.
 */
export function useInking({ api, rootRef, latest, setSelection, setLine }: InkingParts): {
  live: RefObject<SVGPathElement | null>
  handlers: Required<Pick<GestureHandlers, 'onDrawStart' | 'onDraw' | 'onDrawEnd'>>
  fastenAt(client: Point, not?: string): string | undefined
  clientOf(world: Point): Point
  endAt(world: Point, thing?: string): StringEnd
} {
  const { doc, act, edit, notice, tool, setTool } = api
  const live = useRef<SVGPathElement>(null)
  const inking = useRef<{ tool: 'pen' | 'string'; points: number[]; pen: boolean; from: Point; at: Point; down: Point } | null>(null)
  const drawLive = () => {
    const ink = inking.current
    const path = live.current
    if (!path) return
    if (!ink) path.removeAttribute('d')
    else if (ink.tool === 'pen') path.setAttribute('d', strokePath(ink.points, ink.pen))
    else path.setAttribute('d', stringPath(ink.from, ink.at))
    path.setAttribute('class', ink ? `board-live-${ink.tool}` : '')
  }
  /** The topmost thing a string can be tied to under a point on the screen, other than `not`. */
  const fastenAt = (client: Point, not?: string): string | undefined => {
    for (const el of document.elementsFromPoint(client.x, client.y)) {
      if (el.closest('.board-picked, .board-control')) continue
      const id = el.closest<HTMLElement>('[data-thing]')?.dataset.thing
      const t = id && id !== not ? latest.current.byId.get(id) : undefined
      if (t && !t.fallen && canFasten(t.kind)) return t.id
    }
    return undefined
  }
  const clientOf = (world: Point): Point => {
    const r = rootRef.current?.getBoundingClientRect()
    const p = toScreen(api.camera.get(), world)
    return { x: p.x + (r?.left ?? 0), y: p.y + (r?.top ?? 0) }
  }
  const endAt = (world: Point, thing?: string): StringEnd => (thing ? { thing, x: round2(world.x), y: round2(world.y) } : { x: round2(world.x), y: round2(world.y) })

  const handlers = {
    onDrawStart(e: PointerEvent) {
      const at = api.toWorld(e.clientX, e.clientY)
      edit(null)
      inking.current = {
        tool: tool === 'string' ? 'string' : 'pen',
        points: [round2(at.x), round2(at.y), e.pointerType === 'pen' ? e.pressure : NO_PRESSURE],
        pen: e.pointerType === 'pen',
        from: at,
        at,
        down: { x: e.clientX, y: e.clientY },
      }
      drawLive()
    },
    onDraw(e: PointerEvent) {
      const ink = inking.current
      if (!ink) return
      // Every point the device saw since the last frame, so a quick flourish keeps its curve.
      const all = e.getCoalescedEvents?.() ?? []
      for (const p of all.length > 0 ? all : [e]) {
        const at = api.toWorld(p.clientX, p.clientY)
        ink.at = at
        if (ink.tool === 'pen') ink.points.push(round2(at.x), round2(at.y), ink.pen ? p.pressure : NO_PRESSURE)
      }
      drawLive()
    },
    onDrawEnd(commit: boolean, e: PointerEvent | null) {
      const ink = inking.current
      inking.current = null
      if (!commit || !ink || !e) {
        drawLive()
        return
      }
      if (ink.tool === 'pen') {
        // Thinned to points 1.5 px apart on the screen, then kept from the box's corner.
        const kept = thin(ink.points, 1.5 / api.camera.get().z)
        const box = strokeBox(kept)
        const points = kept.map((n, i) => (i % 3 === 0 ? round2(n - box.x) : i % 3 === 1 ? round2(n - box.y) : round2(n)))
        flushSync(() => act(() => addThing(doc, { kind: 'stroke', x: box.x, y: box.y, w: box.w, h: box.h, points })))
        drawLive()
        return
      }
      drawLive()
      const up = { x: e.clientX, y: e.clientY }
      if (Math.hypot(up.x - ink.down.x, up.y - ink.down.y) < STRING_SLOP) {
        notice(STRING_HOW)
        return
      }
      const a = fastenAt(ink.down)
      const b = fastenAt(up, a)
      const from = endAt(ink.from, a)
      const to = endAt(api.toWorld(up.x, up.y), b)
      const id = newId()
      flushSync(() => {
        act(() => addThing(doc, { kind: 'string', x: from.x, y: from.y, w: 0, from, to }, { id }))
        setTool(null)
        setSelection([id])
        // The line saying how is done with.
        setLine(null)
      })
    },
  }
  return { live, handlers, fastenAt, clientOf, endAt }
}
