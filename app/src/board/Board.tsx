import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { JSX, ReactNode, RefObject } from 'react'
import type { Task, Tree } from '../state/types'
import { fit, toWorld, worldTransform, zoomAt } from './camera'
import type { Camera, View } from './camera'
import { BoardContext } from './context'
import type { BoardApi, ToolId } from './context'
import { Controls } from './Controls'
import { createUndo, growSheet, progress } from './doc'
import { bounds, boxOf, sheetFor } from './geometry'
import { useGestures } from './gestures'
import { BackIcon } from './icons'
import { createSizeBook } from './measure'
import type { SizeBook } from './measure'
import { createMotion } from './motion'
import { Sheet } from './Sheet'
import { openBoard, readSummary, writeSummary } from './storage'
import type { OpenBoard } from './storage'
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

  useEffect(() => {
    let live = true
    let held: OpenBoard | null = null
    void openBoard(boardId, newSeed).then((board) => {
      if (!live) {
        void board.close()
        return
      }
      held = board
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
  const [editing, edit] = useState<string | null>(null)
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
    const watch = new ResizeObserver(() => {
      const was = motion.size()
      if (root.clientWidth !== was.w || root.clientHeight !== was.h) motion.resize({ w: root.clientWidth, h: root.clientHeight })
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
      act(change) {
        undo.stopCapturing()
        change()
      },
      tool,
      setTool,
      selection,
      select(ids, add = false) {
        setSelection((was) => (add ? [...new Set([...was, ...ids])] : ids))
      },
      editing,
      edit,
      notice,
    }),
    [boardId, doc, undo, sizes, wide, motion, view, tool, selection, editing, notice],
  )

  const toggle = () => {
    setFar(!far)
    void motion.fly(far ? home() : fit(latest.current.meta.sheet, motion.size(), padFor(motion.size()), 1))
  }
  const zoom = (factor: number) => {
    const { w, h } = motion.size()
    void motion.fly(zoomAt(motion.get(), { x: w / 2, y: h / 2 }, factor), ZOOM_MS)
  }
  const quiet = line ?? (saved ? null : CANNOT_KEEP)

  return (
    <BoardContext.Provider value={api}>
      <Surface root={rootRef} onMoving={motion.hold}>
        <div className="board-world" ref={worldRef}>
          <Sheet sheet={snap.meta.sheet} seed={snap.meta.seed} view={view} />
          {/* THE WORLD'S THINGS are drawn here, over the paper, lowest layer first, from snap.things. */}
        </div>
        {quiet && (
          <p className="board-notice" role="status">
            {quiet}
          </p>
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
    </BoardContext.Provider>
  )
}

/** The board's root. It sits inside the board's context, so the gestures can move the camera. */
function Surface({ root, onMoving, children }: { root: RefObject<HTMLDivElement | null>; onMoving: (moving: boolean) => void; children: ReactNode }) {
  useGestures(root, { onMoving })
  return (
    <div className="board" ref={root} data-ready="true">
      {children}
    </div>
  )
}
