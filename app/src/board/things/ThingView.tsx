import { memo, useEffect, useLayoutEffect, useRef } from 'react'
import type { JSX, MouseEvent, RefObject } from 'react'
import { keepInView } from '../camera'
import { useBoardRef } from '../context'
import type { BoardApi } from '../context'
import { boxOf } from '../geometry'
import type { Point, Thing } from '../types'
import { Card } from './Card'
import { Checklist } from './Checklist'
import { LinkCard } from './LinkCard'
import { Picture } from './Picture'
import { Writing } from './Writing'

/** How far a carried thing leans, in degrees. */
const LEAN = 1.5

interface ThingViewProps {
  thing: Thing
  selected: boolean
  editing: boolean
  /** Picked up and being carried. */
  lifted?: boolean
  /** How far it is being carried from where it stands, in world units. */
  offset?: Point
}

/** While it is being edited, the camera keeps the thing above a phone's keyboard, and the page itself stays put. */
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
      const visible = vv ? { x: vv.offsetLeft, y: vv.offsetTop, w: vv.width, h: vv.height } : { x: 0, y: 0, w: innerWidth, h: innerHeight }
      const cam = b.camera.get()
      const next = keepInView(cam, boxOf(latest.current, b.sizes), visible)
      if (next !== cam) b.camera.set(next)
    }
    vv?.addEventListener('resize', follow)
    vv?.addEventListener('scroll', follow)
    // The board's own resize keeps the middle of the screen steady. This one is made later, so it answers
    // after that one, and once at the start, so a thing begun off screen comes into view.
    const root = el.current?.closest('.board')
    const watch = new ResizeObserver(follow)
    if (root) watch.observe(root)
    return () => {
      vv?.removeEventListener('resize', follow)
      vv?.removeEventListener('scroll', follow)
      watch.disconnect()
    }
  }, [editing, el, board])
}

function ThingViewImpl({ thing, selected, editing, lifted, offset }: ThingViewProps): JSX.Element {
  const board = useBoardRef()
  const el = useRef<HTMLDivElement>(null)
  const { id } = thing

  // The size book holds the size before scaling, so it is read from layout, never from the zoomed screen box.
  useLayoutEffect(() => {
    const node = el.current
    if (!node) return
    const report = () => board.current.sizes.set(id, { w: node.offsetWidth, h: node.offsetHeight })
    report()
    const watch = new ResizeObserver(report)
    watch.observe(node)
    return () => watch.disconnect()
  }, [id, board])

  useKeptInView(editing, thing, el, board)

  // Taps, double taps and carrying it about are the board's gestures (gestures.ts), so a press that
  // picks it up is never also a tap. Here only: pressing the paper around a field, or a finger's late
  // mouse events landing on the caret it just made, must not take the caret away.
  const mouseDown = (e: MouseEvent) => {
    if (editing && !(e.target instanceof Element && e.target.closest('textarea, button'))) e.preventDefault()
  }
  const x = thing.x + (offset?.x ?? 0)
  const y = thing.y + (offset?.y ?? 0)
  const kind = thing.kind
  const classes = ['thing', kind, thing.color, selected && 'selected', editing && 'editing', lifted && 'lifted'].filter(Boolean).join(' ')
  const size = kind === 'writing' ? { maxWidth: thing.w } : { width: thing.w }

  let body: JSX.Element | null = null
  if (kind === 'writing') body = <Writing thing={thing} editing={editing} />
  else if (kind === 'card') body = <Card thing={thing} editing={editing} />
  else if (kind === 'checklist') body = <Checklist thing={thing} editing={editing} />
  else if (kind === 'picture') body = <Picture thing={thing} editing={editing} />
  else if (kind === 'link') body = <LinkCard thing={thing} editing={editing} />

  return (
    <div
      ref={el}
      className={classes}
      data-thing={id}
      style={{ transform: `translate(${x}px, ${y}px) scale(${thing.scale})`, ...size }}
      onMouseDown={mouseDown}
    >
      {/* It leans about its own middle, a little more while it is carried, and stands straight while it is being edited. */}
      <div className="thing-body" style={{ rotate: `${editing ? 0 : thing.turn + (lifted ? LEAN : 0)}deg` }}>
        {body}
      </div>
    </div>
  )
}

/** The wrapper every kind is drawn inside. A thing nobody changed is the same object, so it does not redraw. */
export const ThingView = memo(ThingViewImpl)
