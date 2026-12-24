import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { JSX, ReactNode, RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { Task, Tree } from '../state/types'
import { clearFrame, fitClear, toWorld, worldTransform, zoomAt } from './camera'
import type { Camera, View } from './camera'
import { BoardContext, BoardRefContext } from './context'
import type { BoardApi, ToolId } from './context'
import { Controls } from './Controls'
import { addThing, createUndo, fallThings, growSheet, patchThings, pickUp, raise } from './doc'
import type { Patch } from './doc'
import { FallenTray } from './FallenTray'
import { bounds, boxOf, carried, intersects, sheetFor, turnedBounds, viewBox, within } from './geometry'
import type { GestureHandlers } from './gestures'
import { useGestures } from './gestures'
import { BoardTaper } from './BoardTaper'
import { useCheckHook } from './checkHook'
import { BackIcon } from './icons'
import { useBoardKeys } from './keys'
import { createSizeBook } from './measure'
import type { SizeBook } from './measure'
import { createMotion, cullMargin } from './motion'
import { caretAt, isBlank, LINK_W, newId, stepHistory, usePlacing, WRITING_W } from './placing'
import { readPaste } from './paste'
import { PICTURE_LINES, releasePictures } from './pictures'
import { Selection } from './Selection'
import { seedBoard } from './seed'
import { TaperLine } from './TaperLine'
import { TaperScrap } from './TaperScrap'
import { useTaper, useTaperFollow } from './useTaper'
import { MiniMap } from './MiniMap'
import { Sheet } from './Sheet'
import { caught, contentOf, endsOf, extentOf, lineBox, movedBy } from './strings'
import type { Carry, Ends, StringThing } from './strings'
import { writeLook } from './peek'
import { askToKeep, deviceKeeps, heed, openBoard, readSummary, writeSummary } from './storage'
import type { OpenBoard } from './storage'
import { ThingView } from './things/ThingView'
import { useKettleChimes } from './kettleChimes'
import { HELD, Tools } from './Tools'
import { canTidy, planTidy } from './tidying'
import { STRING_HOW, useInking } from './useInking'
import { readTap } from './ink'
import type { BoardColor, Box, Point, Thing } from './types'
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
  /** Resolves once the ember has landed. */
  onDone: (taskId: string) => void | Promise<void>
  onDrop: (taskId: string) => void
  onBack: () => void
}

const CANNOT_KEEP = 'This map cannot be kept on this device just now. It will last until you close the page.'
/** When the device took too long to open the board: what it holds is still there for next time. */
const TOO_SLOW = 'This is a fresh sheet and will not be kept. What you saved before is safe. Go back and open the leaf again.'
/** The saved board is open, but the device will not take new writes. */
const NO_ROOM = 'This device has no room just now, so new changes here will not be kept. What you saved before is safe.'
const NOTICE_MS = 4000
const TIDIED = 'Tidied up. Undo puts everything back.'
const TIDY_NOTHING = 'Everything already has its room.'
const TIDY_CROWDED = 'An area has too little room for its things. Stretch it, or pick them out and press Tidy.'
const TIDIED_CROWDED = 'Tidied up, but one area has too little room for its things, so they stay as they are. Undo puts everything back.'
const SUMMARY_AFTER_MS = 400
/** How long the board waits after the last change before asking the device whether it still keeps things. */
const PROBE_AFTER_MS = 1000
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

/** An area takes in what is picked out and this much paper around it. */
const AREA_MARGIN = 48
/** Zoomed out further than this, tapping an area's name flies to it. */
const FLY_TO_AREA_BELOW = 0.4
/** The toggle reads as zoomed out as far as seeing it all when the zoom is within this much of it. */
const FAR_TOLERANCE = 1.02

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
        // The last change may still be waiting on its debounce. A fresh sheet standing in for the
        // saved board says nothing about it: the tree keeps its last true reading.
        if (held.loaded) void writeLook(boardId, held.doc)
        releasePictures()
        void held.close()
      }
    }
  }, [boardId])

  // A line ticked from the tree in another tab lands on this board too, so it is not written over.
  useEffect(() => (opened?.loaded ? heed(boardId, opened.doc) : undefined), [opened, boardId])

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
  return notes ? frame(notes, view, 1) : { x: -view.w / 2, y: -view.h / 2, z: 1 }
}

/** The area whose lettered name is under a screen point, if any, whatever lies over it. */
function areaNamedAt(x: number, y: number): string | null {
  const name = document.elementsFromPoint(x, y).find((el) => el.matches('.area-name'))
  return name?.closest<HTMLElement>('[data-thing]')?.dataset.thing ?? null
}

/** A screen this wide has the tool column and the small map, as WIDE says. */
const wideFor = (view: View) => view.w >= 760
/** Fits a box into the part of the view the controls leave clear, with a little paper round it. */
const frame = (box: Box, view: View, maxZoom: number) => fitClear(box, view, wideFor(view), wideFor(view) ? 24 : 12, maxZoom)

function OpenedBoard({ board, boardId, props }: { board: OpenBoard; boardId: string; props: BoardProps }) {
  const { doc, loaded } = board
  // Whether the device is keeping this board. It can fill up while the board is open, and have room again later.
  const [saved, setSaved] = useState(board.saved)
  const store = useMemo(() => createBoardView(doc), [doc])
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const undo = useMemo(() => createUndo(doc), [doc])
  useEffect(() => () => undo.destroy(), [undo])
  const sizes = useMemo(() => createSizeBook(), [])
  const wide = useWide()

  const rootRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)

  const [view, setView] = useState(() => ({ cam: { x: 0, y: 0, z: 1 }, w: window.innerWidth, h: window.innerHeight }))
  const [tool, setTool] = useState<ToolId | null>(null)
  const [selection, setSelection] = useState<string[]>([])
  // Things being carried, by how far in world units; and a handle's change before it is let go.
  const [carry, setCarry] = useState<Carry>(null)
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
        onStill: (cam) => {
          if (loaded) writeSummary(boardId, { camera: cam })
        },
        size: { w: window.innerWidth, h: window.innerHeight },
        frame: (step) => requestAnimationFrame(step),
        cancelFrame: (id) => cancelAnimationFrame(id),
        now: () => performance.now(),
        reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      }),
    [boardId, loaded],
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
    const keep = () => {
      if (loaded) writeSummary(boardId, { camera: motion.get() })
    }
    keep()
    const watch = new ResizeObserver(() => {
      const was = motion.size()
      if (root.clientWidth === was.w && root.clientHeight === was.h) return
      motion.resize({ w: root.clientWidth, h: root.clientHeight })
      keep()
    })
    watch.observe(root)
    return () => watch.disconnect()
  }, [boardId, motion, home, loaded])
  // After the first view is chosen, so he can step into it.
  const taper = useTaper({ motion, latest, snap, sizes, view, wide })

  // After every change: the sheet keeps its margin around the notes, and the tree view hears the progress.
  useEffect(() => {
    growSheet(doc, sheetFor(contentOf(snap, sizes), snap.meta.sheet))
    if (!loaded) return
    const later = window.setTimeout(() => void writeLook(boardId, doc), SUMMARY_AFTER_MS)
    return () => clearTimeout(later)
  }, [snap, doc, sizes, boardId, loaded])
  // And once the changes pause, whether the device takes writes. Only a settled answer changes what the
  // line says, and only the answer to the latest question, so it never blinks. A fresh sheet standing in
  // for the saved board is never kept: there is nothing to ask about.
  const asked = useRef(0)
  const savedNow = useRef(saved)
  useLayoutEffect(() => {
    savedNow.current = saved
  })
  useEffect(() => {
    if (!loaded) return
    const question = ++asked.current
    const latestOnly = (then: () => void) => () => {
      if (question === asked.current) then()
    }
    const later = window.setTimeout(() => {
      deviceKeeps().then(
        () => {
          if (savedNow.current) return
          // Room again. Changes made while it was full were refused one by one, so write the whole
          // board before the line goes. If that write fails too, the line stays.
          board.keepAll().then(latestOnly(() => setSaved(true)), () => {})
        },
        latestOnly(() => setSaved(false)),
      )
    }, PROBE_AFTER_MS)
    return () => clearTimeout(later)
  }, [snap, loaded, board])

  const notice = useCallback((text: string) => {
    setLine(text)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setLine(null), NOTICE_MS)
  }, [setLine])
  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  // After the person's first change, ask the browser once to keep the boards when room runs short.
  const keepAsked = useRef(false)
  const act = useCallback(
    (change: () => void) => {
      undo.stopCapturing()
      change()
      if (!keepAsked.current) {
        keepAsked.current = true
        askToKeep()
      }
    },
    [undo],
  )
  useCheckHook(doc, act)
  const { editing, edit, draft, draftThing, startDraft, place, pin, addPictures, applyTool } = usePlacing({ doc, act, camera: motion, latest, snap, setSelection, sizes, notice })
  useTaperFollow(taper.follow, snap, editing, sizes, taper.grew)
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
      taper: taper.api,
    }),
    [boardId, doc, undo, sizes, wide, motion, view, act, tool, picked, remove, nudge, history, editing, edit, notice, draft, startDraft, place, pin, addPictures, taper.api],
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
  const { live, handlers: inkHandlers, fastenAt, clientOf, endAt } = useInking({ api, rootRef, latest, setSelection, setLine })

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
      // Far out, an area's name is a way to get there. Ink's wider press margin out there can lie over
      // the name; the name still wins, as it is the only way in.
      const far = motion.get().z < FLY_TO_AREA_BELOW
      const named = far && latest.current.byId.get(id)?.kind === 'stroke' ? areaNamedAt(e.clientX, e.clientY) : null
      const { tapped, wordless } = readTap(latest.current.byId, id, named)
      if (tapped?.kind === 'area' && far && !e.shiftKey && !selectMore) {
        edit(null)
        setSelection([])
        flyToArea(tapped.id)
        return
      }
      // Ink and string have no words to write, so a second tap leaves them picked out.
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
    ...inkHandlers,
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

  // The toggle always says what pressing it does next. Zoomed out as far as seeing it all, it takes you back
  // to your notes; anywhere else, to the whole sheet. It follows the camera, so panning or zooming by hand,
  // or a glide cut short, can never leave it saying the wrong thing.
  const far = view.cam.z <= frame(snap.meta.sheet, view, 1).z * FAR_TOLERANCE
  const toggle = () => {
    void motion.fly(far ? home() : frame(latest.current.meta.sheet, motion.size(), 1))
  }
  const flyToArea = (id: string) => {
    const area = latest.current.byId.get(id)
    if (area) void motion.fly(frame(boxOf(area, sizes), motion.size(), 1))
  }
  // Tidy is only ever done when asked. One act, so one undo puts every thing back exactly.
  const tidyThings = (ids: ReadonlySet<string> | null) => {
    const size = motion.size()
    const now = motion.get()
    // Rows run no wider than the clear part of the screen at full size, so a heap spreads into rows that can
    // be read, and on a phone into a column, instead of one long line. It does not depend on the zoom, so
    // tidying twice is the same.
    const clear = clearFrame(size, wideFor(size))
    const room = clear.w - (wideFor(size) ? 24 : 12) * 2
    const { patches, crowded } = planTidy(latest.current.things, ids, sizes, room)
    const moved = Object.keys(patches)
    if (moved.length === 0) {
      notice(crowded.length > 0 ? TIDY_CROWDED : TIDY_NOTHING)
      return
    }
    edit(null)
    act(() => patchThings(doc, patches))
    notice(crowded.length > 0 ? TIDIED_CROWDED : TIDIED)
    // If the result reaches beyond the part of the screen the controls leave clear, the view widens to show
    // it there, never closer than it was.
    const after = bounds(moved.flatMap((id) => {
      const t = latest.current.byId.get(id)
      return t ? [turnedBounds({ ...boxOf(t, sizes), ...patches[id] }, t.turn)] : []
    }))
    const seen = { x: now.x + clear.x / now.z, y: now.y + clear.y / now.z, w: clear.w / now.z, h: clear.h / now.z }
    const to = after && !within(after, seen) ? frame(after, size, now.z) : now
    if (to !== now) void motion.fly(to)
    // He keeps off what was tidied, and in sight where the view ends up.
    if (after) taper.tidied(after, to)
  }
  const zoom = (factor: number) => {
    const { w, h } = motion.size()
    void motion.fly(zoomAt(motion.get(), { x: w / 2, y: h / 2 }, factor), ZOOM_MS)
  }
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
  const near = viewBox(view.cam, view, cullMargin(view))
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
            <BoardTaper pools={taper.pools} body={taper.body} slot={taper.setSlot} />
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
            canTidy={canTidy(picked.map((id) => snap.byId.get(id)).filter((t): t is Thing => !!t))}
            onTidy={() => tidyThings(pickedSet)}
          />
          <div className="taper-dock">
            <TaperScrap wizardName={props.wizardName} speech={props.speech} thinking={props.thinking} notice={line} place={taper.place} side={taper.side} onSize={taper.scrapSized} slot={taper.slot} onChoice={props.onSend} onGo={taper.goTo} />
            <TaperLine wizardName={props.wizardName} thinking={props.thinking} fault={props.fault} standing={saved ? null : loaded ? NO_ROOM : board.reason === 'slow' ? TOO_SLOW : CANNOT_KEEP} onSend={props.onSend} />
          </div>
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
            canTidy={canTidy(snap.things)}
            onTidy={() => tidyThings(null)}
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
          {wide && (
            <MiniMap snap={snap} sheet={snap.meta.sheet} sizes={sizes} view={view} camera={motion} onArea={flyToArea} onHome={() => void motion.fly(home())} />
          )}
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
 * in a field, text and links stay in that field, except that a lone link pasted to Taper goes onto it too.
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
    // A link hangs from where it was put, as a card does; with no such point, the middle of the view.
    // It steps off what stands there, so links never pile.
    const pinLink = (b: BoardApi, url: URL, at?: Point) => {
      const mid = b.toWorld(b.view.w / 2, b.view.h / 2)
      const start = at ? { x: at.x - LINK_W / 2, y: at.y - 24 } : { x: mid.x - LINK_W / 2, y: mid.y - 60 }
      b.pin({ kind: 'link', x: 0, y: 0, w: LINK_W, url: url.href, title: '' }, { ...start, w: LINK_W, h: 120 })
    }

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
      // From Taper's line a picture or a lone link goes mid-view: the pointer is on the line.
      const toTaper = target instanceof Element && !!target.closest('[data-taper-line]')
      if (pasted?.kind === 'pictures') {
        e.preventDefault()
        void b.addPictures(pasted.files, toTaper ? undefined : pointerAt())
        return
      }
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]') && !(toTaper && pasted?.kind === 'link')) return
      e.preventDefault()
      if (!pasted) {
        if (files.length > 0) b.notice(PICTURE_LINES['not-a-picture'])
        return
      }
      // A link hangs from the pointer; writing starts at it, as typing would. With no pointer, the middle
      // of the view. Either steps off what stands there, so pastes never pile.
      const at = toTaper ? undefined : pointerAt()
      if (pasted.kind === 'link') pinLink(b, pasted.url, at)
      else {
        const mid = b.toWorld(b.view.w / 2, b.view.h / 2)
        const start = at ? caretAt(at) : { x: mid.x - WRITING_W / 4, y: mid.y - 20 }
        b.pin({ kind: 'writing', x: 0, y: 0, w: WRITING_W, text: pasted.text }, { ...start, w: WRITING_W, h: 60 })
      }
    }

    // Whatever is let fall on the board is the board's: left to the browser, a file or a link would take
    // the page away. Words dragged into a field go into it, as typing would.
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const intoField = (e: DragEvent) => !hasFiles(e) && e.target instanceof Element && !!e.target.closest('input, textarea, select, [contenteditable]')
    const over = (e: DragEvent) => {
      if (!e.dataTransfer || intoField(e)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
    const drop = (e: DragEvent) => {
      const data = e.dataTransfer
      if (!data || intoField(e)) return
      e.preventDefault()
      const b = board.current
      const at = b.toWorld(e.clientX, e.clientY)
      if (hasFiles(e)) {
        const files = [...data.files]
        if (files.length > 0) void b.addPictures(files, at, { exact: true })
        return
      }
      // A lone link becomes a link card, as a pasted one does. Other words are let go.
      const links = data.getData('text/uri-list').split(/\r?\n/).filter((l) => l.trim() !== '' && !l.startsWith('#'))
      const dropped = readPaste({ files: [], text: links.length === 1 ? links[0] : data.getData('text/plain') })
      if (dropped?.kind === 'link') pinLink(b, dropped.url, at)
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
