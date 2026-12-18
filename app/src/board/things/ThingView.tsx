import { memo, useEffect, useLayoutEffect, useRef } from 'react'
import type { JSX, MouseEvent, RefObject } from 'react'
import { clearFrame, keepInView } from '../camera'
import { useBoardRef } from '../context'
import type { BoardApi } from '../context'
import { boxOf } from '../geometry'
import type { Point, Thing } from '../types'
import { Area } from './Area'
import { Card } from './Card'
import { Checklist } from './Checklist'
import { LinkCard } from './LinkCard'
import { Picture } from './Picture'
import { StringLine } from './StringLine'
import { Timer } from './Timer'
import { Stroke } from './Stroke'
import { Writing } from './Writing'

/** How far a carried thing leans, in degrees. */
const LEAN = 1.5
/** How far inside the clear part of the screen a thing being edited is kept, in screen pixels. */
const MARGIN = 24

interface ThingViewProps {
  thing: Thing
  selected: boolean
  editing: boolean
  /** Picked up and being carried. */
  lifted?: boolean
  /** How far it is being carried from where it stands, in world units. */
  offset?: Point
  /** A string's two ends as drawn, worked out by the board from where its things stand. */
  ends?: { a: Point; b: Point }
}

/**
 * While it is being edited, the camera keeps the thing in the part of the screen the controls leave
 * clear and above a phone's keyboard, and the page itself stays put. It follows the thing as it grows too.
 */
function useKeptInView(editing: boolean, thing: Thing, el: RefObject<HTMLDivElement | null>, board: RefObject<BoardApi>) {
  const latest = useRef(thing)
  useLayoutEffect(() => {
    latest.current = thing
  })
  useEffect(() => {
    if (!editing) return
    const vv = window.visualViewport
    const follow = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0)
      const b = board.current
      const root = el.current?.closest('.board')?.getBoundingClientRect()
      const page = vv ? { x: vv.offsetLeft, y: vv.offsetTop, w: vv.width, h: vv.height } : { x: 0, y: 0, w: innerWidth, h: innerHeight }
      // Under the top buttons, beside the tools, under his line or under the keyboard: none of it counts as seen.
      const f = clearFrame({ w: root?.width ?? innerWidth, h: root?.height ?? innerHeight }, b.wide)
      const top = Math.max(page.y, (root?.top ?? 0) + f.y)
      const bottom = Math.min(page.y + page.h, (root?.top ?? 0) + f.y + f.h)
      const visible = { x: (root?.left ?? 0) + f.x, y: top, w: f.w, h: Math.max(0, bottom - top) }
      const cam = b.camera.get()
      // An area can be far bigger than the screen: what has to stay in sight is its name being typed.
      const name = latest.current.kind === 'area' ? el.current?.querySelector('.area-name') : null
      let box = boxOf(latest.current, b.sizes)
      if (name) {
        const r = name.getBoundingClientRect()
        const a = b.toWorld(r.left, r.top)
        const z = b.toWorld(r.right, r.bottom)
        box = { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }
      }
      // Too tall to see whole while the words are being added at its end: the end is what stays in sight.
      const room = (visible.h - 2 * MARGIN) / cam.z
      const field = document.activeElement
      const atEnd = field instanceof HTMLTextAreaElement && el.current?.contains(field) && field.selectionEnd === field.value.length
      if (atEnd && box.h > room && room > 0) box = { ...box, y: box.y + box.h - room, h: room }
      const next = keepInView(cam, box, visible, MARGIN)
      if (next !== cam) b.camera.set(next)
    }
    // A frame later, so the size book has heard of the thing's new size.
    let frame = 0
    const soon = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(follow)
    }
    vv?.addEventListener('resize', soon)
    vv?.addEventListener('scroll', soon)
    // The board's own resize keeps the middle of the screen steady. This one is made later, so it answers
    // after that one, and once at the start, so a thing begun off screen comes into view. It watches the
    // thing too, so a card that grows as it is written in is followed.
    const root = el.current?.closest('.board')
    const watch = new ResizeObserver(soon)
    if (root) watch.observe(root)
    if (el.current) watch.observe(el.current)
    return () => {
      cancelAnimationFrame(frame)
      vv?.removeEventListener('resize', soon)
      vv?.removeEventListener('scroll', soon)
      watch.disconnect()
    }
  }, [editing, el, board])
}

function ThingViewImpl({ thing, selected, editing, lifted, offset, ends }: ThingViewProps): JSX.Element {
  const board = useBoardRef()
  const el = useRef<HTMLDivElement>(null)
  const { id } = thing

  // The size book holds the size before scaling, so it is read from layout, never from the zoomed screen box.
  // A string has no box of its own: its extent is its two ends.
  const measured = thing.kind !== 'string'
  useLayoutEffect(() => {
    const node = el.current
    if (!node || !measured) return
    const report = () => board.current.sizes.set(id, { w: node.offsetWidth, h: node.offsetHeight })
    report()
    const watch = new ResizeObserver(report)
    watch.observe(node)
    return () => watch.disconnect()
  }, [id, board, measured])

  useKeptInView(editing, thing, el, board)

  // Taps, double taps and carrying it about are the board's gestures (gestures.ts), so a press that
  // picks it up is never also a tap. Here only: pressing the paper around a field, or a finger's late
  // mouse events landing on the caret it just made, must not take the caret away.
  const mouseDown = (e: MouseEvent) => {
    if (editing && !(e.target instanceof Element && e.target.closest('textarea, button'))) e.preventDefault()
  }
  const kind = thing.kind
  // A string is drawn in world units from its ends, which already allow for anything being carried.
  const loose = kind === 'string'
  const x = loose ? 0 : thing.x + (offset?.x ?? 0)
  const y = loose ? 0 : thing.y + (offset?.y ?? 0)
  const scale = loose ? 1 : thing.scale
  const classes = ['thing', kind, thing.color, selected && 'selected', editing && 'editing', lifted && 'lifted'].filter(Boolean).join(' ')
  const size = kind === 'writing' ? { maxWidth: thing.w } : kind === 'stroke' || kind === 'area' ? { width: thing.w, height: thing.h } : loose ? {} : { width: thing.w }
  // Ink leans as a card does when carried; a string and an area never lean.
  const leans = kind !== 'string' && kind !== 'area'

  let body: JSX.Element | null = null
  if (kind === 'writing') body = <Writing thing={thing} editing={editing} />
  else if (kind === 'card') body = <Card thing={thing} editing={editing} />
  else if (kind === 'checklist') body = <Checklist thing={thing} editing={editing} />
  else if (kind === 'picture') body = <Picture thing={thing} editing={editing} />
  else if (kind === 'link') body = <LinkCard thing={thing} editing={editing} />
  else if (kind === 'stroke') body = <Stroke thing={thing} />
  else if (kind === 'string' && ends) body = <StringLine thing={thing} ends={ends} />
  else if (kind === 'area') body = <Area thing={thing} editing={editing} />
  else if (kind === 'timer') body = <Timer thing={thing} selected={selected} />

  return (
    <div
      ref={el}
      className={classes}
      data-thing={id}
      style={{ transform: `translate(${x}px, ${y}px) scale(${scale})`, ...size }}
      onMouseDown={mouseDown}
    >
      {/* It leans about its own middle, a little more while it is carried, and stands straight while it is being edited. */}
      <div className="thing-body" style={{ rotate: `${editing || loose ? 0 : thing.turn + (lifted && leans ? LEAN : 0)}deg` }}>
        {body}
      </div>
    </div>
  )
}

type Ends = ThingViewProps['ends']
const sameEnds = (a: Ends, b: Ends) => a === b || (!!a && !!b && a.a.x === b.a.x && a.a.y === b.a.y && a.b.x === b.b.x && a.b.y === b.b.y)

/**
 * The wrapper every kind is drawn inside. A thing nobody changed is the same object, so it does not
 * redraw; a string's ends are worked out afresh each frame, so they are compared by where they are.
 */
export const ThingView = memo(
  ThingViewImpl,
  (was, now) =>
    was.thing === now.thing && was.selected === now.selected && was.editing === now.editing && was.lifted === now.lifted && was.offset === now.offset && sameEnds(was.ends, now.ends),
)
