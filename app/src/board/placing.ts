import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import { flushSync } from 'react-dom'
import type * as Y from 'yjs'
import { keepInView, toWorld } from './camera'
import type { Camera, View } from './camera'
import type { BoardApi, ToolId } from './context'
import { addThing, fallThings, ME } from './doc'
import type { NewThing } from './doc'
import { boxOf, intersects, viewBox } from './geometry'
import { LOOSE } from './ink'
import { estimateSize } from './measure'
import { frameHeight, PICTURE_LINES, PICTURE_W, PictureError, preparePicture, savePicture } from './pictures'
import type { PictureProblem } from './pictures'
import { CARD_W, cardTurn } from './seed'
import type { Box, Point, Thing } from './types'
import type { SizeBook } from './measure'
import type { BoardSnapshot } from './view'

export const WRITING_W = 420
const CHECKLIST_W = 260
export const LINK_W = 240
const KETTLE_W = 140
/** The kettle's own height, to keep clear of what stands there. */
const KETTLE_H = 160
/** Placing again in the middle steps this far off whatever is already there. */
const STEP = 24

export function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** A new card or checklist, before it has a place. */
function thingFor(tool: 'card' | 'checklist'): NewThing {
  if (tool === 'card') return { kind: 'card', x: 0, y: 0, w: CARD_W, text: '', turn: cardTurn() }
  return { kind: 'checklist', x: 0, y: 0, w: CHECKLIST_W, title: '', items: [{ id: newId(), text: '', done: false }], turn: cardTurn() }
}

/** The corner of a thing kept in sight, so there is always some of it to see and tap. */
const CORNER = STEP * 2
/** Far enough for any pile; it only stops a loop that could not end. */
const MOST_STEPS = 400

/**
 * Where a new thing goes so it buries nothing: from `start`, stepped 24 px at a time down and right
 * while it would cover the top-left corner of anything standing. Comparing corners, not just centres,
 * keeps a small card in sight under a taller checklist placed over it.
 *
 * With `view` (the world the person can see) it never leaves it: a spot counts only when the thing
 * lies wholly inside (a thing bigger than the view in a direction needs only its top-left inside).
 * When the diagonal runs out of view, the rest of the view is tried nearest first, and when every
 * spot covers some corner, the one covering the fewest wins, the earliest on a tie.
 */
export function stepOff(start: Box, things: Thing[], sizes: SizeBook, view?: Box): Point {
  // Ink, string and areas lie loose on the paper: a loop round the whole screen must not push a card away.
  const corners = things
    .filter((t) => !t.fallen && !LOOSE.has(t.kind))
    .map((t) => {
      const box = boxOf(t, sizes)
      return { x: box.x, y: box.y, w: Math.min(CORNER, box.w), h: Math.min(CORNER, box.h) }
    })
    .filter((c) => c.w > 0 && c.h > 0)
  const covers = (p: Point) => corners.reduce((n, c) => n + (intersects({ ...p, w: start.w, h: start.h }, c) ? 1 : 0), 0)
  if (!view) {
    let spot = { x: start.x, y: start.y }
    for (let i = 0; i < MOST_STEPS && covers(spot) > 0; i++) spot = { x: spot.x + STEP, y: spot.y + STEP }
    return spot
  }
  const fits = (p: Point) =>
    p.x >= view.x && p.y >= view.y && (start.w > view.w || p.x + start.w <= view.x + view.w) && (start.h > view.h || p.y + start.h <= view.y + view.h)
  const tries: Point[] = []
  for (let p = { x: start.x, y: start.y }; tries.length < MOST_STEPS && fits(p); p = { x: p.x + STEP, y: p.y + STEP }) tries.push(p)
  // The rest of the view, on a grid coarse enough to stay small when the view is zoomed far out.
  const grid = Math.max(STEP, Math.ceil(Math.max(view.w, view.h) / 40))
  const rest: Point[] = []
  for (let y = view.y; y <= view.y + view.h; y += grid) for (let x = view.x; x <= view.x + view.w; x += grid) if (fits({ x, y })) rest.push({ x, y })
  rest.sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y))
  tries.push(...rest)
  let best: Point | null = null
  let fewest = Infinity
  for (const p of tries) {
    const n = covers(p)
    if (n === 0) return p
    if (n < fewest) {
      fewest = n
      best = p
    }
  }
  return best ?? { x: start.x, y: start.y }
}

/** Nothing written in it. Writing like this cannot be seen at all, so it is never left standing. */
export function isBlank(thing: Thing): boolean {
  if (thing.kind === 'writing' || thing.kind === 'card') return thing.text.trim() === ''
  if (thing.kind === 'checklist') return thing.title.trim() === '' && thing.items.every((i) => i.text.trim() === '')
  return false
}

/** Far more than one rubbing-out can need; it only stops a loop that could not end. */
const MOST_HOPS = 20

/**
 * One step back or forward through the person's own changes. Writing rubbed out to nothing falls
 * as it is left, so the moment between shows nothing at all; a step that lands on it carries on.
 * `blanks` lists the blank writing standing now. Only one that a step newly brought back counts:
 * blank writing already standing before (left by a page closed mid-edit, say) never makes one
 * Undo run on through other changes.
 */
export function stepHistory(undo: Y.UndoManager, back: boolean, blanks: () => string[]): void {
  const step = () => (back ? undo.undo() : undo.redo())
  const more = () => (back ? undo.canUndo() : undo.canRedo())
  if (!more()) return
  const before = new Set(blanks())
  const unseen = () => blanks().some((id) => !before.has(id))
  step()
  for (let i = 0; i < MOST_HOPS && unseen() && more(); i++) step()
}

/** Where a caret goes for a point the person pressed: just left of it, on the line's middle. */
export const caretAt = (p: Point): Point => ({ x: p.x - 4, y: p.y - 20 })

interface PlacingParts {
  doc: Y.Doc
  act(change: () => void): void
  camera: { get(): Camera; size(): View; fly(to: Camera, ms?: number): Promise<void> }
  /** Read in handlers. */
  latest: RefObject<BoardSnapshot>
  /** The snapshot being drawn. */
  snap: BoardSnapshot
  setSelection: Dispatch<SetStateAction<string[]>>
  sizes: SizeBook
  notice(text: string): void
}

/** What is being edited, the caret not yet a thing, and putting new things on the paper. */
export function usePlacing({ doc, act, camera, latest, snap, setSelection, sizes, notice }: PlacingParts) {
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<BoardApi['draft']>(null)

  // Leaving a thing: a caret left on the paper goes, and writing rubbed out to nothing falls away.
  const editingNow = useRef<string | null>(null)
  const blankLeft = useCallback(
    (id: string | null) => {
      const left = id ? latest.current.byId.get(id) : undefined
      return left?.kind === 'writing' && !left.fallen && isBlank(left)
    },
    [latest],
  )
  // Leaving the board mid-edit leaves the thing too. A layout clean-up runs before the board closes
  // its storage, so the fall is kept.
  useLayoutEffect(
    () => () => {
      const id = editingNow.current
      if (id && blankLeft(id)) fallThings(doc, [id])
    },
    [doc, blankLeft],
  )
  const edit = useCallback(
    (id: string | null) => {
      const was = editingNow.current
      if (was === id) return
      editingNow.current = id
      if (was && blankLeft(was)) act(() => fallThings(doc, [was]))
      setDraft((d) => (d && d.id !== id ? null : d))
      setEditing(id)
    },
    [act, doc, blankLeft],
  )

  // Drawn at once, so the field is focused while the tap is still being handled and a phone shows its keyboard.
  const startDraft = useCallback(
    (kind: 'writing' | 'link', at: Point) => {
      const id = newId()
      flushSync(() => {
        setDraft({ id, kind, at })
        setSelection([])
        edit(id)
      })
    },
    [edit, setSelection],
  )

  const middle = useCallback(() => {
    const { w, h } = camera.size()
    return toWorld(camera.get(), { x: w / 2, y: h / 2 })
  }, [camera])

  // Drawn at once, so a caret placed with it is focused while the tap is still being handled.
  // A thing that does not start editing has no keyboard to keep it in sight, so if any of it is off
  // the screen the camera glides just far enough to show it; one already wholly visible moves nothing.
  const put = useCallback(
    (thing: NewThing, spot: Point, startEditing: boolean) => {
      const id = newId()
      flushSync(() => {
        act(() => addThing(doc, { ...thing, ...spot }, { id }))
        setSelection([id])
        if (startEditing) edit(id)
      })
      const placed = latest.current.byId.get(id)
      if (!startEditing && placed) {
        const { w, h } = camera.size()
        const cam = camera.get()
        const next = keepInView(cam, boxOf(placed, sizes), { x: 0, y: 0, w, h })
        if (next !== cam) void camera.fly(next)
      }
      return id
    },
    [act, doc, edit, setSelection, latest, camera, sizes],
  )

  /** The world the person can see, a little in from the edges. */
  const visible = useCallback(() => {
    const cam = camera.get()
    const inset = 24 / cam.z
    const box = viewBox(cam, camera.size())
    return { x: box.x + inset, y: box.y + inset, w: Math.max(1, box.w - 2 * inset), h: Math.max(1, box.h - 2 * inset) }
  }, [camera])

  // `at` is where it hangs from: the middle of its top edge, a little above, where a card's pin goes.
  const place = useCallback(
    (thing: NewThing, at?: Point) => {
      let spot: Point
      if (at) spot = { x: Math.round(at.x - thing.w / 2), y: Math.round(at.y - STEP) }
      else {
        const size = estimateSize({ ...thing, id: '', layer: 0, scale: 1, turn: 0, color: 'plain', by: ME, at: '' } as Thing)
        const mid = middle()
        const start = { x: Math.round(mid.x - size.w / 2), y: Math.round(mid.y - size.h / 2), ...size }
        spot = stepOff(start, latest.current.things, sizes, visible())
      }
      return put(thing, spot, true)
    },
    [middle, latest, sizes, put, visible],
  )

  /** Stands it in `start`, stepped clear of what is there and kept in view, picked out, not edited. */
  const pin = useCallback(
    (thing: NewThing, start: Box) => put(thing, stepOff(start, latest.current.things, sizes, visible()), false),
    [put, latest, sizes, visible],
  )

  // A picture finishing after the board has closed has nowhere to go; it stays kept on the device.
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const addPictures = useCallback(
    async (files: Blob[], at?: Point, opts?: { exact?: boolean }) => {
      let problem: PictureProblem | null = null
      let placed = 0
      for (const file of files) {
        let kept: { pictureId: string; w: number; h: number }
        try {
          const prepared = await preparePicture(file)
          kept = { pictureId: await savePicture(prepared), w: prepared.w, h: prepared.h }
        } catch (error) {
          problem ??= error instanceof PictureError ? error.problem : 'unreadable'
          continue
        }
        if (!alive.current) return
        const h = frameHeight(kept.w, kept.h)
        const thing: NewThing = { kind: 'picture', x: 0, y: 0, w: PICTURE_W, h, pictureId: kept.pictureId, caption: '', turn: cardTurn() }
        // Each steps 24 px off whatever stands there, the one before included, so the person sees what
        // they have and not a pile. A spot the person chose themselves is kept, the batch stepping off each other.
        if (at && opts?.exact) put(thing, { x: Math.round(at.x - thing.w / 2 + placed * STEP), y: Math.round(at.y - h / 2 + placed * STEP) }, false)
        else {
          const mid = at ?? middle()
          pin(thing, { x: Math.round(mid.x - thing.w / 2), y: Math.round(mid.y - h / 2), w: thing.w, h })
        }
        placed++
      }
      if (problem && alive.current) notice(PICTURE_LINES[problem])
    },
    [put, pin, middle, notice],
  )

  /** A tool used at a point on the paper, or in the middle of the screen. */
  const applyTool = useCallback(
    (tool: ToolId, at?: Point) => {
      if (tool === 'write') {
        const mid = middle()
        startDraft('writing', at ? caretAt(at) : { x: mid.x - WRITING_W / 4, y: mid.y - 20 })
      } else if (tool === 'link') {
        const mid = middle()
        startDraft(
          'link',
          at
            ? { x: Math.round(at.x - LINK_W / 2), y: Math.round(at.y - STEP) }
            : stepOff({ x: Math.round(mid.x - LINK_W / 2), y: Math.round(mid.y - 40), w: LINK_W, h: 90 }, latest.current.things, sizes, visible()),
        )
      } else if (tool === 'timer') {
        // Placed a little above the middle, so its setter hangs in view below it.
        const mid = middle()
        const start = at ? { x: Math.round(at.x - KETTLE_W / 2), y: Math.round(at.y - STEP) } : { x: Math.round(mid.x - KETTLE_W / 2), y: Math.round(mid.y - 100) }
        pin({ kind: 'timer', x: 0, y: 0, w: KETTLE_W, minutes: 25, endsAt: null, turn: 0 }, { ...start, w: KETTLE_W, h: KETTLE_H })
      } else if (tool === 'card' || tool === 'checklist') place(thingFor(tool), at)
    },
    [middle, startDraft, place, pin, latest, sizes, visible],
  )

  // The caret on the paper, drawn as writing (or a link's field) that is not in the document yet.
  const pending = draft && !snap.byId.has(draft.id) ? draft : null
  const draftThing = useMemo<Thing | null>(
    () =>
      pending?.kind === 'writing'
        ? { id: pending.id, kind: 'writing', x: pending.at.x, y: pending.at.y, w: WRITING_W, text: '', scale: 1, turn: 0, layer: 0, color: 'plain', by: ME, at: '' }
        : pending?.kind === 'link'
          ? { id: pending.id, kind: 'link', x: pending.at.x, y: pending.at.y, w: LINK_W, url: '', title: '', scale: 1, turn: 0, layer: 0, color: 'plain', by: ME, at: '' }
          : null,
    [pending],
  )

  return { editing, edit, draft: pending, draftThing, startDraft, place, pin, addPictures, applyTool }
}
