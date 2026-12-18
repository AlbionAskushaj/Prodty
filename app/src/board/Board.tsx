import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { JSX, ReactNode, RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { Task, Tree } from '../state/types'
import { fit, toScreen, toWorld, worldTransform, zoomAt } from './camera'
import type { Camera, View } from './camera'
import { BoardContext, BoardRefContext } from './context'
import type { BoardApi, ToolId } from './context'
import { Controls } from './Controls'
import { addThing, createUndo, fallThings, growSheet, patchThings, pickUp, progress, raise } from './doc'
import type { Patch } from './doc'
import { FallenTray } from './FallenTray'
import { bounds, boxOf, carried, intersects, sheetFor, viewBox } from './geometry'
import type { GestureHandlers } from './gestures'
import { useGestures } from './gestures'
import { BackIcon } from './icons'
import { canFasten, NO_PRESSURE, shiftString, stringEnds, stringPath, strokeBox, strokeIn, strokePath, thin } from './ink'
import { useBoardKeys } from './keys'
import { createSizeBook } from './measure'
import type { SizeBook } from './measure'
import { createMotion } from './motion'
import { caretAt, isBlank, LINK_W, newId, stepHistory, usePlacing, WRITING_W } from './placing'
import { readPaste } from './paste'
import { PICTURE_LINES, releasePictures } from './pictures'
import { Selection } from './Selection'
import { seedBoard } from './seed'
import { Sheet } from './Sheet'
import { openBoard, readSummary, writeSummary } from './storage'
import type { OpenBoard } from './storage'
import { ThingView } from './things/ThingView'
import { useKettleChimes } from './kettleChimes'
import { HELD, Tools } from './Tools'
import type { BoardColor, Box, Point, StringEnd, Thing } from './types'
import { createBoardView } from './view'
import type { BoardSnapshot } from './view'
import './board.css'

export interface BoardProps {
  task: Task
  tree: Tree
  wizardName: string | null
  speech: { text: string; turn: number; choices?: string[] }
  thinking: boolean
  fault: string | null
  onSend: (text: string) => void
  onDone: (taskId: string) => void
  onDrop: (taskId: string) => void
  onBack: () => void
}

const CANNOT_KEEP = 'This map cannot be kept on this device just now. It will last until you close the page.'
const NOTICE_MS = 4000
const SUMMARY_AFTER_MS = 400
const ZOOM_MS = 200
/** Nudges closer together than this are one step to undo, as the undo's own grouping is. */
const NUDGE_RUN_MS = 500
const WIDE = '(min-width: 760px)'

const newSeed = () => Math.floor(Math.random() * 2 ** 31)

function useWide(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(WIDE)
      query.addEventListener('change', changed)
      return () => query.removeEventListener('change', changed)
    },
    () => window.matchMedia(WIDE).matches,
  )
}

type StringThing = Extract<Thing, { kind: 'string' }>
type Ends = { a: Point; b: Point }
type Carry = { ids: Set<string>; offset: Point } | null

/** An area takes in what is picked out and this much paper around it. */
const AREA_MARGIN = 48
/** Zoomed out further than this, tapping an area's name flies to it. */
const FLY_TO_AREA_BELOW = 0.4
/** A string dragged less than this, in screen pixels, was a tap. */
const STRING_SLOP = 8
const STRING_HOW = 'Drag from one thing to another to tie them together with string.'

const tidy = (n: number) => Math.round(n * 100) / 100

/**
 * Where a string's ends are drawn now: each tied end at its thing's edge, as the thing is drawn
 * (reshaped, or carried by `carry`), and the string's own free ends carried with it. Null while a
 * thing it is tied to is not standing.
 */
function endsOf(s: StringThing, byId: Map<string, Thing>, sizes: SizeBook, shape?: (t: Thing) => Thing, carry?: Carry): Ends | null {
  const by = (id: string) => (carry?.ids.has(id) ? carry.offset : null)
  const own = by(s.id)
  const line = own ? shiftString(s, own.x, own.y) : s
  return stringEnds(line, (id) => {
    const t = byId.get(id)
    if (!t || t.fallen || !canFasten(t.kind)) return null
    const drawn = shape ? shape(t) : t
    const box = boxOf(drawn, sizes)
    const o = by(id)
    return { box: o ? { ...box, x: box.x + o.x, y: box.y + o.y } : box, turn: drawn.turn }
  })
}

const lineBox = ({ a, b }: Ends): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(1, Math.abs(a.x - b.x)), h: Math.max(1, Math.abs(a.y - b.y)) })

/** Where a thing lies in the world. A string has no box of its own: it is the box round its ends. */
function extentOf(t: Thing, byId: Map<string, Thing>, sizes: SizeBook): Box | null {
  if (t.kind !== 'string') return boxOf(t, sizes)
  const ends = endsOf(t, byId, sizes)
  return ends ? lineBox(ends) : null
}

function contentOf(snap: BoardSnapshot, sizes: SizeBook): Box | null {
  return bounds(snap.things.flatMap((t) => extentOf(t, snap.byId, sizes) ?? []))
}

/** Moved by world units. A string's free ends move with it; an end tied to a thing stays tied. */
function movedBy(t: Thing, dx: number, dy: number): Patch {
  const at = { x: tidy(t.x + dx), y: tidy(t.y + dy) }
  return t.kind === 'string' ? { ...at, ...shiftString(t, dx, dy) } : at
}

/**
 * Whether a marquee takes a thing. Ink counts only where its ink is, and an area only when the marquee
 * reaches its edge, so sweeping round a few cards inside a loop does not take the loop as well.
 */
function caught(t: Thing, m: Box, box: Box): boolean {
  if (!intersects(m, box)) return false
  if (t.kind === 'stroke') return strokeIn(t, m)
  if (t.kind === 'area') return !(m.x > box.x && m.y > box.y && m.x + m.w < box.x + box.w && m.y + m.h < box.y + box.h)
  return true
}

/** Opens the leaf's board from the device. Bare parchment shows until it is ready. */
export function Board(props: BoardProps): JSX.Element {
  const boardId = props.task.boardId ?? props.task.id
  const [opened, setOpened] = useState<OpenBoard | null>(null)
  const task = useRef(props.task)
  useLayoutEffect(() => {
    task.current = props.task
  })

  useEffect(() => {
    let live = true
    let held: OpenBoard | null = null
    void openBoard(boardId, newSeed).then((board) => {
      if (!live) {
        void board.close()
        return
      }
      held = board
      // Before the first view is chosen, so the first opening frames the cards.
      seedBoard(board.doc, task.current)
      setOpened(board)
    })
    return () => {
      live = false
      setOpened(null)
      if (held) {
        // The last change may still be waiting on its debounce.
        writeSummary(boardId, progress(held.doc))
        releasePictures()
        void held.close()
      }
    }
  }, [boardId])

  // Map names and writing on the paper use these. Loading them now spares a jump when the first one appears.
  useEffect(() => {
    for (const face of ['16px "IM Fell English SC"', '16px Caveat']) document.fonts?.load(face).catch(() => {})
  }, [])

  if (!opened) {
    return (
      <div className="board" data-ready="false">
        <div className="board-bare" />
        <div className="board-control board-top">
          <button type="button" className="icon-button board-round" onClick={props.onBack} aria-label={`Back to ${props.tree.name}`}>
            <BackIcon />
          </button>
        </div>
      </div>
    )
  }
  return <OpenedBoard key={boardId} board={opened} boardId={boardId} props={props} />
}

/** Your notes, or the middle of the sheet at full size when there are none yet. */
function homeFor(snap: BoardSnapshot, sizes: SizeBook, view: View): Camera {
  const notes = contentOf(snap, sizes)
  return notes ? fit(notes, view, padFor(view), 1) : { x: -view.w / 2, y: -view.h / 2, z: 1 }
}

const padFor = (view: View) => (view.w >= 760 ? 80 : 24)

function OpenedBoard({ board, boardId, props }: { board: OpenBoard; boardId: string; props: BoardProps }) {
  const { doc, saved } = board
  const store = useMemo(() => createBoardView(doc), [doc])
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const undo = useMemo(() => createUndo(doc), [doc])
  useEffect(() => () => undo.destroy(), [undo])
  const sizes = useMemo(() => createSizeBook(), [])
  const wide = useWide()

  const rootRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)

  const [view, setView] = useState(() => ({ cam: { x: 0, y: 0, z: 1 }, w: window.innerWidth, h: window.innerHeight }))
  const [far, setFar] = useState(false)
  const [tool, setTool] = useState<ToolId | null>(null)
  const [selection, setSelection] = useState<string[]>([])
  // Things being carried, by how far in world units; and a handle's change before it is let go.
  const [carry, setCarry] = useState<{ ids: Set<string>; offset: Point } | null>(null)
  const carrying = useRef(carry)
  const [shaping, setShaping] = useState<Record<string, Patch> | null>(null)
  const [marquee, setMarquee] = useState<{ from: Point; to: Point } | null>(null)
  // Read on release, which can come before the last move has been drawn.
  const sweeping = useRef(marquee)
  const [selectMore, setSelectMore] = useState(false)
  const [trayOpen, setTrayOpen] = useState(false)
  const [stacks, setStacks] = useState({ undo: false, redo: false })
  const lastNudge = useRef(0)
  const [line, setLine] = useState<string | null>(null)
  const noticeTimer = useRef(0)

  const motion = useMemo(
    () =>
      createMotion({
        onView: setView,
        onStill: (cam) => writeSummary(boardId, { camera: cam }),
        size: { w: window.innerWidth, h: window.innerHeight },
        frame: (step) => requestAnimationFrame(step),
        cancelFrame: (id) => cancelAnimationFrame(id),
        now: () => performance.now(),
        reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      }),
    [boardId],
  )
  // The latest snapshot, for camera moves made outside of rendering.
  const latest = useRef(snap)
  useLayoutEffect(() => {
    latest.current = snap
    motion.setSheet(snap.meta.sheet)
  }, [snap, motion])
  useEffect(() => motion.stop, [motion])
  const home = useCallback(() => homeFor(latest.current, sizes, motion.size()), [sizes, motion])

  // Opening: where it was left, or your notes the first time. Then keep the middle steady through resizes.
  useLayoutEffect(() => {
    const root = rootRef.current
    const world = worldRef.current
    if (!root || !world) return
    motion.mount({
      paint: (cam) => {
        world.style.transform = worldTransform(cam)
      },
      setMoving: (on) => root.classList.toggle('moving', on),
    })
    motion.resize({ w: root.clientWidth, h: root.clientHeight })
    const left = readSummary(boardId)?.camera
    const usable = !!left && [left.x, left.y, left.z].every(Number.isFinite) && left.z > 0
    motion.place(usable ? left : home(), true)
    // Kept straight away, and after a resize: the view opened on is where it was left, even if nothing
    // moves, and the notes it framed can grow later.
    const keep = () => writeSummary(boardId, { camera: motion.get() })
    keep()
    const watch = new ResizeObserver(() => {
      const was = motion.size()
      if (root.clientWidth === was.w && root.clientHeight === was.h) return
      motion.resize({ w: root.clientWidth, h: root.clientHeight })
      keep()
    })
    watch.observe(root)
    return () => watch.disconnect()
  }, [boardId, motion, home])

  // After every change: the sheet keeps its margin around the notes, and the tree view hears the progress.
  useEffect(() => {
    growSheet(doc, sheetFor(contentOf(snap, sizes), snap.meta.sheet))
    const later = window.setTimeout(() => writeSummary(boardId, progress(doc)), SUMMARY_AFTER_MS)
    return () => clearTimeout(later)
  }, [snap, doc, sizes, boardId])

  const notice = useCallback((text: string) => {
    setLine(text)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setLine(null), NOTICE_MS)
  }, [setLine])
  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  const act = useCallback(
    (change: () => void) => {
      undo.stopCapturing()
      change()
    },
    [undo],
  )
  const { editing, edit, draft, draftThing, startDraft, place, pin, addPictures, applyTool } = usePlacing({ doc, act, camera: motion, latest, snap, setSelection, sizes, notice })
  const editingNow = useRef(editing)
  useLayoutEffect(() => {
    editingNow.current = editing
  })

  // A string tied to a thing that has fallen is not drawn, and cannot be picked out, until the thing is picked up.
  const unseen = useMemo(() => new Set(snap.things.filter((t) => t.kind === 'string' && !endsOf(t, snap.byId, sizes)).map((t) => t.id)), [snap, sizes])
  // Only standing things count as picked out: an undo or a fall can take one away.
  const picked = useMemo(() => selection.filter((id) => snap.byId.has(id) && !snap.byId.get(id)?.fallen && !unseen.has(id)), [selection, snap, unseen])
  const pickedSet = useMemo(() => new Set(picked), [picked])
  const order = useMemo(() => [...snap.things.filter((t) => t.kind === 'area'), ...snap.things.filter((t) => t.kind !== 'area')], [snap])
  if (picked.length === 0 && selectMore) setSelectMore(false)
  // Fallen things with nothing in them are not worth a place in the tray.
  const fallen = useMemo(
    () => snap.fallen.filter((t) => !isBlank(t)).sort((a, b) => (b.fallen?.at ?? '').localeCompare(a.fallen?.at ?? '')),
    [snap],
  )
  if (fallen.length === 0 && trayOpen) setTrayOpen(false)

  useEffect(() => {
    const heard = () => setStacks({ undo: undo.canUndo(), redo: undo.canRedo() })
    heard()
    undo.on('stack-item-added', heard)
    undo.on('stack-item-popped', heard)
    undo.on('stack-cleared', heard)
    return () => {
      undo.off('stack-item-added', heard)
      undo.off('stack-item-popped', heard)
      undo.off('stack-cleared', heard)
    }
  }, [undo])

  // Writing left blank is never left standing; a step that would show one goes on past it.
  const history = useMemo(() => {
    const blanks = () => store.getSnapshot().things.filter((t) => t.kind === 'writing' && t.id !== editingNow.current && isBlank(t)).map((t) => t.id)
    return { undo: () => stepHistory(undo, true, blanks), redo: () => stepHistory(undo, false, blanks) }
  }, [undo, store])

  const remove = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return
      act(() => fallThings(doc, ids))
      setSelection([])
    },
    [act, doc],
  )
  const nudge = useCallback(
    (dx: number, dy: number) => {
      const patches: Record<string, Patch> = {}
      for (const id of selection) {
        const t = latest.current.byId.get(id)
        if (t && !t.fallen) patches[id] = movedBy(t, dx, dy)
      }
      const now = performance.now()
      if (now - lastNudge.current > NUDGE_RUN_MS) act(() => patchThings(doc, patches))
      else patchThings(doc, patches)
      lastNudge.current = now
    },
    [act, doc, selection],
  )

  const api = useMemo<BoardApi>(
    () => ({
      boardId,
      doc,
      undo,
      sizes,
      wide,
      camera: { get: motion.get, set: motion.set, fly: motion.fly },
      view,
      toWorld(clientX, clientY) {
        const r = rootRef.current?.getBoundingClientRect()
        return toWorld(motion.get(), { x: clientX - (r?.left ?? 0), y: clientY - (r?.top ?? 0) })
      },
      act,
      tool,
      setTool,
      selection: picked,
      select(ids, add = false) {
        setSelection((was) => (add ? [...new Set([...was, ...ids])] : ids))
      },
      selectAll() {
        edit(null)
        setSelection(latest.current.things.map((t) => t.id))
      },
      remove,
      nudge,
      history,
      editing,
      edit,
      notice,
      draft,
      startDraft,
      place,
      pin,
      addPictures,
    }),
    [boardId, doc, undo, sizes, wide, motion, view, act, tool, picked, remove, nudge, history, editing, edit, notice, draft, startDraft, place, pin, addPictures],
  )
  const apiRef = useRef(api)
  useLayoutEffect(() => {
    apiRef.current = api
  })
  useBoardKeys(api)
  useKettleChimes(snap.things)
  // What a kettle's slip needs to know of the zoom, kept where the world can pass it down. It follows the
  // view as it trails the camera, so during a pinch it steps a few times a second and is exact when it settles.
  useLayoutEffect(() => {
    worldRef.current?.style.setProperty('--cam-z', String(view.cam.z))
  }, [view.cam.z])
  usePasteAndDrop(rootRef, apiRef)
  const picker = useRef<HTMLInputElement>(null)

  // Choosing a tool: on a wide screen it waits for a click on the paper; on a phone it places at once.
  const choose = (chosen: ToolId) => {
    // The picker opens at once, while the tap is still being handled. The pictures go mid-screen.
    if (chosen === 'picture') {
      setTool(null)
      picker.current?.click()
    } else if (HELD.has(chosen)) {
      // The pen and the string are held at every size, until they are put down or used.
      const next = tool === chosen ? null : chosen
      setTool(next)
      edit(null)
      setSelection([])
      if (next === 'string') notice(STRING_HOW)
    } else if (wide) setTool((was) => (was === chosen ? null : chosen))
    else applyTool(chosen)
  }
  // The stroke or string being drawn. It is drawn straight onto its own path, never through a render,
  // and becomes a thing in one change when it is let go.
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
    const p = toScreen(motion.get(), world)
    return { x: p.x + (r?.left ?? 0), y: p.y + (r?.top ?? 0) }
  }
  const endAt = (world: Point, thing?: string): StringEnd => (thing ? { thing, x: tidy(world.x), y: tidy(world.y) } : { x: tidy(world.x), y: tidy(world.y) })

  const endCarry = (next: typeof carry) => {
    carrying.current = next
    setCarry(next)
  }
  const handlers: GestureHandlers = {
    onMoving: motion.hold,
    onTapPaper(at, e) {
      if (tool && wide && !HELD.has(tool)) {
        setTool(null)
        applyTool(tool, at)
        return
      }
      edit(null)
      if (!e.shiftKey) setSelection([])
    },
    onDoubleTapPaper: (at) => startDraft('writing', caretAt(at)),
    // A first tap picks a thing out; a tap on the one already picked, or a double tap, edits it.
    // With Shift, or Select more on a phone, taps add and take away.
    onTapThing(id, e, double) {
      // Far out, an area's name is a way to get there.
      const tapped = latest.current.byId.get(id)
      if (tapped?.kind === 'area' && motion.get().z < FLY_TO_AREA_BELOW && !e.shiftKey && !selectMore) {
        edit(null)
        setSelection([])
        void motion.fly(fit(boxOf(tapped, sizes), motion.size(), padFor(motion.size()), 1))
        return
      }
      // Ink and string have no words to write, so a second tap leaves them picked out.
      const wordless = tapped?.kind === 'stroke' || tapped?.kind === 'string'
      if (double) {
        setSelection([id])
        edit(wordless ? null : id)
      } else if (e.shiftKey || selectMore) {
        edit(null)
        setSelection(pickedSet.has(id) ? picked.filter((p) => p !== id) : [...picked, id])
      } else if (picked.length === 1 && picked[0] === id) edit(wordless ? null : id)
      else {
        edit(null)
        setSelection([id])
      }
    },
    canCarry: (id) => id !== editing && latest.current.byId.has(id),
    isPicked: (id) => pickedSet.has(id),
    onCarryStart(id, e) {
      let ids = picked
      if (!pickedSet.has(id)) {
        ids = e.shiftKey || selectMore ? [...picked, id] : [id]
        setSelection(ids)
      }
      edit(null)
      // An area carries whatever has its middle inside it when the drag begins.
      const all = new Set(ids)
      const now = latest.current
      for (const picked of ids) {
        const area = now.byId.get(picked)
        if (area?.kind !== 'area') continue
        const others = now.things.flatMap((t) => {
          const box = all.has(t.id) ? null : extentOf(t, now.byId, sizes)
          return box ? [{ id: t.id, box }] : []
        })
        for (const inside of carried(boxOf(area, sizes), others)) all.add(inside)
      }
      endCarry({ ids: all, offset: { x: 0, y: 0 } })
    },
    onCarry(dx, dy) {
      const was = carrying.current
      if (!was) return
      const z = motion.get().z
      endCarry({ ids: was.ids, offset: { x: dx / z, y: dy / z } })
    },
    onCarryEnd(commit) {
      const was = carrying.current
      endCarry(null)
      if (!commit || !was || (was.offset.x === 0 && was.offset.y === 0)) return
      const patches: Record<string, Patch> = {}
      for (const id of was.ids) {
        const t = latest.current.byId.get(id)
        if (t) patches[id] = movedBy(t, was.offset.x, was.offset.y)
      }
      act(() => patchThings(doc, patches))
    },
    onMarquee(from, to) {
      const r = rootRef.current?.getBoundingClientRect()
      const at = (p: Point) => ({ x: p.x - (r?.left ?? 0), y: p.y - (r?.top ?? 0) })
      sweeping.current = { from: at(from), to: at(to) }
      setMarquee(sweeping.current)
    },
    onMarqueeEnd(commit) {
      const was = sweeping.current
      sweeping.current = null
      setMarquee(null)
      if (!commit || !was) return
      const cam = motion.get()
      const a = toWorld(cam, was.from)
      const b = toWorld(cam, was.to)
      const m = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
      const now = latest.current
      const found = now.things.filter((t) => {
        const box = extentOf(t, now.byId, sizes)
        return !!box && caught(t, m, box)
      }).map((t) => t.id)
      edit(null)
      setSelection([...new Set([...picked, ...found])])
    },
    drawing: () => !!tool && HELD.has(tool),
    onDrawStart(e) {
      const at = api.toWorld(e.clientX, e.clientY)
      edit(null)
      inking.current = {
        tool: tool === 'string' ? 'string' : 'pen',
        points: [tidy(at.x), tidy(at.y), e.pointerType === 'pen' ? e.pressure : NO_PRESSURE],
        pen: e.pointerType === 'pen',
        from: at,
        at,
        down: { x: e.clientX, y: e.clientY },
      }
      drawLive()
    },
    onDraw(e) {
      const ink = inking.current
      if (!ink) return
      // Every point the device saw since the last frame, so a quick flourish keeps its curve.
      const all = e.getCoalescedEvents?.() ?? []
      for (const p of all.length > 0 ? all : [e]) {
        const at = api.toWorld(p.clientX, p.clientY)
        ink.at = at
        if (ink.tool === 'pen') ink.points.push(tidy(at.x), tidy(at.y), ink.pen ? p.pressure : NO_PRESSURE)
      }
      drawLive()
    },
    onDrawEnd(commit, e) {
      const ink = inking.current
      inking.current = null
      if (!commit || !ink || !e) {
        drawLive()
        return
      }
      if (ink.tool === 'pen') {
        // Thinned to points 1.5 px apart on the screen, then kept from the box's corner.
        const kept = thin(ink.points, 1.5 / motion.get().z)
        const box = strokeBox(kept)
        const points = kept.map((n, i) => (i % 3 === 0 ? tidy(n - box.x) : i % 3 === 1 ? tidy(n - box.y) : tidy(n)))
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

  const shaped = (patches: Record<string, Patch>) => {
    // A string's free end let go over a thing is tied to it.
    for (const [id, patch] of Object.entries(patches)) {
      const t = latest.current.byId.get(id)
      if (t?.kind !== 'string') continue
      for (const [end, other] of [['from', t.to], ['to', t.from]] as const) {
        const moved = patch[end]
        if (!moved || moved.thing) continue
        const thing = fastenAt(clientOf(moved), other.thing)
        if (thing) patch[end] = endAt(moved, thing)
      }
    }
    act(() => patchThings(doc, patches))
    setShaping(null)
  }
  // A loop round what is picked out, with the caret in its name. Drawn at once, so a phone shows its keyboard.
  const nameArea = () => {
    const now = latest.current
    const around = bounds(picked.flatMap((id) => {
      const t = now.byId.get(id)
      return (t && extentOf(t, now.byId, sizes)) ?? []
    }))
    if (!around) return
    const id = newId()
    const m = AREA_MARGIN
    flushSync(() => {
      act(() => addThing(doc, { kind: 'area', x: Math.round(around.x - m), y: Math.round(around.y - m), w: Math.round(around.w + m * 2), h: Math.round(around.h + m * 2), name: '' }, { id }))
      setSelection([id])
      edit(id)
    })
  }
  const colour = (color: BoardColor) => act(() => patchThings(doc, Object.fromEntries(picked.map((id) => [id, { color }]))))
  const layer = (to: 'front' | 'back') => act(() => raise(doc, picked, to))
  const pickUpOne = (id: string) => {
    act(() => pickUp(doc, [id]))
    setSelection([id])
  }

  const toggle = () => {
    setFar(!far)
    void motion.fly(far ? home() : fit(latest.current.meta.sheet, motion.size(), padFor(motion.size()), 1))
  }
  const zoom = (factor: number) => {
    const { w, h } = motion.size()
    void motion.fly(zoomAt(motion.get(), { x: w / 2, y: h / 2 }, factor), ZOOM_MS)
  }
  const quiet = line ?? (saved ? null : CANNOT_KEEP)
  const closeTray = useCallback(() => setTrayOpen(false), [])

  // A thing being reshaped is drawn as it would be; every other thing keeps its very object.
  const drawn = (t: Thing): Thing => (shaping?.[t.id] ? ({ ...t, ...shaping[t.id] } as Thing) : t)
  // Each string's ends as drawn this frame, following anything carried or reshaped. A string is drawn
  // again only when its ends have moved (ThingView compares them), so a carry redraws just the strings it pulls.
  const lines = new Map<string, Ends>()
  for (const t of snap.things) {
    if (t.kind !== 'string') continue
    const ends = endsOf(drawn(t) as StringThing, snap.byId, sizes, drawn, carry)
    if (ends) lines.set(t.id, ends)
  }
  const extent = (t: Thing): Box => {
    const ends = t.kind === 'string' ? lines.get(t.id) : null
    return ends ? lineBox(ends) : boxOf(t, sizes)
  }

  // Only what is near the view is drawn, plus whatever is picked out or being edited. Areas lie under
  // every other thing, whatever their layer.
  const near = viewBox(view.cam, view, 0.5)
  const shown = order.filter((t) => (t.kind !== 'string' || lines.has(t.id)) && (t.id === editing || pickedSet.has(t.id) || intersects(extent(t), near)))
  // One list, so a caret on the paper keeps its key, and its field, when it becomes a thing.
  if (draftThing) shown.push(draftThing)
  const tray = trayOpen && fallen.length > 0 ? <FallenTray things={fallen} onPickUp={pickUpOne} onClose={closeTray} /> : null

  return (
    <BoardContext.Provider value={api}>
      <BoardRefContext.Provider value={apiRef}>
        <Surface root={rootRef} handlers={handlers} armed={wide || (tool && HELD.has(tool)) ? tool : null} shaping={!!shaping}>
          <div className="board-world" ref={worldRef}>
            <Sheet sheet={snap.meta.sheet} seed={snap.meta.seed} view={view} />
            {/* The world's things, over the paper, lowest layer first. */}
            {shown.map((t) => {
              const carried = !!carry?.ids.has(t.id)
              return (
                <ThingView
                  key={t.id}
                  thing={drawn(t)}
                  selected={pickedSet.has(t.id)}
                  editing={editing === t.id}
                  lifted={carried}
                  offset={carried ? carry?.offset : undefined}
                  ends={lines.get(t.id)}
                />
              )
            })}
            <svg className="board-live" aria-hidden="true">
              <path ref={live} />
            </svg>
          </div>
          <Selection
            things={picked.map((id) => snap.byId.get(id)).filter((t): t is Thing => !!t).map(drawn)}
            view={view}
            extent={extent}
            ends={(t) => lines.get(t.id) ?? null}
            wide={wide}
            hidden={!!carry || (!!editing && pickedSet.has(editing))}
            selectMore={selectMore}
            marquee={marquee}
            onSelectMore={() => setSelectMore(!selectMore)}
            onShape={setShaping}
            onShaped={shaped}
            onColor={colour}
            onLayer={layer}
            onRemove={() => remove(picked)}
            onNameArea={nameArea}
          />
          {quiet && (
            <p className="board-notice" role="status">
              {quiet}
            </p>
          )}
          <Tools
            wide={wide}
            armed={tool}
            onPutDown={() => setTool(null)}
            onChoose={choose}
            canUndo={stacks.undo}
            canRedo={stacks.redo}
            onUndo={history.undo}
            onRedo={history.redo}
            fallen={fallen.length}
            trayOpen={trayOpen}
            onTray={() => setTrayOpen(!trayOpen)}
            tray={wide ? tray : null}
          />
          {!wide && tray}
          <input
            ref={picker}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              // Copied before it is cleared, so the same file can be picked again.
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length > 0) void addPictures(files)
            }}
          />
          <Controls
            task={props.task}
            tree={props.tree}
            wide={wide}
            far={far}
            onBack={props.onBack}
            onToggle={toggle}
            onZoom={zoom}
            onDone={props.onDone}
            onDrop={props.onDrop}
          />
        </Surface>
      </BoardRefContext.Provider>
    </BoardContext.Provider>
  )
}

/**
 * Pictures, links and words pasted or dropped onto the board. Paste uses the paste event only. It
 * is heard on the document, not the board's root: with nothing focused the browser aims a paste at
 * the page body, which the root does not contain. Pictures always go onto the paper; with the caret
 * in a field, text and links stay in that field.
 */
function usePasteAndDrop(root: RefObject<HTMLDivElement | null>, board: RefObject<BoardApi>): void {
  useEffect(() => {
    const el = root.current
    if (!el) return
    // Where a mouse last was; a finger has no pointer to paste at.
    let pointer: Point | null = null
    const track = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY }
    }
    const pointerAt = () => (pointer ? board.current.toWorld(pointer.x, pointer.y) : undefined)

    const paste = (e: ClipboardEvent) => {
      const target = e.target
      const page = target === document.body || target === document.documentElement || target === document
      if (!page && !(target instanceof Element && target.closest('.board'))) return
      const data = e.clipboardData
      if (!data) return
      const files = [...data.files]
      if (files.length === 0) {
        for (const item of data.items) {
          const file = item.kind === 'file' ? item.getAsFile() : null
          if (file) files.push(file)
        }
      }
      const pasted = readPaste({ files, text: data.getData('text/plain') })
      const b = board.current
      if (pasted?.kind === 'pictures') {
        e.preventDefault()
        void b.addPictures(pasted.files, pointerAt())
        return
      }
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      if (!pasted) {
        if (files.length > 0) b.notice(PICTURE_LINES['not-a-picture'])
        return
      }
      // A link hangs from the pointer, as a card does; writing starts at it, as typing would. With no
      // pointer, the middle of the view. Either steps off what stands there, so pastes never pile.
      const at = pointerAt()
      const mid = b.toWorld(b.view.w / 2, b.view.h / 2)
      if (pasted.kind === 'link') {
        const start = at ? { x: at.x - LINK_W / 2, y: at.y - 24 } : { x: mid.x - LINK_W / 2, y: mid.y - 60 }
        b.pin({ kind: 'link', x: 0, y: 0, w: LINK_W, url: pasted.url.href, title: '' }, { ...start, w: LINK_W, h: 120 })
      } else {
        const start = at ? caretAt(at) : { x: mid.x - WRITING_W / 4, y: mid.y - 20 }
        b.pin({ kind: 'writing', x: 0, y: 0, w: WRITING_W, text: pasted.text }, { ...start, w: WRITING_W, h: 60 })
      }
    }

    // Letting a file fall on the page would make the browser leave it for the file.
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      const files = [...(e.dataTransfer?.files ?? [])]
      if (files.length > 0) void board.current.addPictures(files, board.current.toWorld(e.clientX, e.clientY), { exact: true })
    }

    window.addEventListener('pointermove', track)
    document.addEventListener('paste', paste)
    el.addEventListener('dragenter', over)
    el.addEventListener('dragover', over)
    el.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('pointermove', track)
      document.removeEventListener('paste', paste)
      el.removeEventListener('dragenter', over)
      el.removeEventListener('dragover', over)
      el.removeEventListener('drop', drop)
    }
  }, [root, board])
}

/** The board's root. It sits inside the board's context, so the gestures can move the camera. */
function Surface({ root, handlers, armed, shaping, children }: { root: RefObject<HTMLDivElement | null>; handlers: GestureHandlers; armed: ToolId | null; shaping: boolean; children: ReactNode }) {
  useGestures(root, handlers)
  // Set by hand, like the classes the gestures set, so a render never wipes theirs.
  useLayoutEffect(() => {
    root.current?.classList.toggle('shaping', shaping)
  }, [root, shaping])
  return (
    <div className="board" ref={root} data-ready="true" data-tool={armed ?? undefined}>
      {children}
    </div>
  )
}
