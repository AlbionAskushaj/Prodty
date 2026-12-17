import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { JSX, ReactNode, RefObject } from 'react'
import type { Task, Tree } from '../state/types'
import { fit, toWorld, worldTransform, zoomAt } from './camera'
import type { Camera, View } from './camera'
import { BoardContext, BoardRefContext } from './context'
import type { BoardApi, ToolId } from './context'
import { Controls } from './Controls'
import { createUndo, growSheet, progress } from './doc'
import { bounds, boxOf, intersects, sheetFor, viewBox } from './geometry'
import type { GestureHandlers } from './gestures'
import { useGestures } from './gestures'
import { BackIcon } from './icons'
import { useBoardKeys } from './keys'
import { createSizeBook } from './measure'
import type { SizeBook } from './measure'
import { createMotion } from './motion'
import { caretAt, usePlacing } from './placing'
import { seedBoard } from './seed'
import { Sheet } from './Sheet'
import { openBoard, readSummary, writeSummary } from './storage'
import type { OpenBoard } from './storage'
import { ThingView } from './things/ThingView'
import { Tools } from './Tools'
import type { Box, Thing } from './types'
import { createBoardView } from './view'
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

function contentOf(things: Thing[], sizes: SizeBook): Box | null {
  return bounds(things.map((t) => boxOf(t, sizes)))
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
function homeFor(things: Thing[], sizes: SizeBook, view: View): Camera {
  const notes = contentOf(things, sizes)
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
  const home = useCallback(() => homeFor(latest.current.things, sizes, motion.size()), [sizes, motion])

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
    growSheet(doc, sheetFor(contentOf(snap.things, sizes), snap.meta.sheet))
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
  const { editing, edit, draft, draftThing, startDraft, place, applyTool } = usePlacing({ doc, act, camera: motion, latest, snap, setSelection, sizes })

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
      selection,
      select(ids, add = false) {
        setSelection((was) => (add ? [...new Set([...was, ...ids])] : ids))
      },
      editing,
      edit,
      notice,
      draft,
      startDraft,
      place,
    }),
    [boardId, doc, undo, sizes, wide, motion, view, act, tool, selection, editing, edit, notice, draft, startDraft, place],
  )
  const apiRef = useRef(api)
  useLayoutEffect(() => {
    apiRef.current = api
  })
  useBoardKeys(api)

  // Choosing a tool: on a wide screen it waits for a click on the paper; on a phone it places at once.
  const choose = (chosen: ToolId) => {
    if (wide) setTool((was) => (was === chosen ? null : chosen))
    else applyTool(chosen)
  }
  const handlers: GestureHandlers = {
    onMoving: motion.hold,
    onTapPaper(at) {
      if (tool && wide) {
        setTool(null)
        applyTool(tool, at)
        return
      }
      edit(null)
      setSelection([])
    },
    onDoubleTapPaper: (at) => startDraft('writing', caretAt(at)),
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

  // Only what is near the view is drawn, plus whatever is picked out or being edited.
  const near = viewBox(view.cam, view, 0.5)
  const shown = snap.things.filter((t) => t.id === editing || selection.includes(t.id) || intersects(boxOf(t, sizes), near))
  // One list, so a caret on the paper keeps its key, and its field, when it becomes a thing.
  if (draftThing) shown.push(draftThing)

  return (
    <BoardContext.Provider value={api}>
      <BoardRefContext.Provider value={apiRef}>
        <Surface root={rootRef} handlers={handlers} armed={wide ? tool : null}>
          <div className="board-world" ref={worldRef}>
            <Sheet sheet={snap.meta.sheet} seed={snap.meta.seed} view={view} />
            {/* The world's things, over the paper, lowest layer first. */}
            {shown.map((t) => (
              <ThingView key={t.id} thing={t} selected={selection.includes(t.id)} editing={editing === t.id} />
            ))}
          </div>
          {quiet && (
            <p className="board-notice" role="status">
              {quiet}
            </p>
          )}
          <Tools wide={wide} armed={tool} onChoose={choose} />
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

/** The board's root. It sits inside the board's context, so the gestures can move the camera. */
function Surface({ root, handlers, armed, children }: { root: RefObject<HTMLDivElement | null>; handlers: GestureHandlers; armed: ToolId | null; children: ReactNode }) {
  useGestures(root, handlers)
  return (
    <div className="board" ref={root} data-ready="true" data-tool={armed ?? undefined}>
      {children}
    </div>
  )
}
