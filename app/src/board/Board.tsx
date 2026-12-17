import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { JSX, ReactNode, RefObject } from 'react'
import type { Task, Tree } from '../state/types'
import { fit, toWorld, worldTransform, zoomAt } from './camera'
import type { Camera, View } from './camera'
import { BoardContext, BoardRefContext } from './context'
import type { BoardApi, ToolId } from './context'
import { Controls } from './Controls'
import { addThing, createUndo, fallThings, growSheet, patchThings, pickUp, progress, raise } from './doc'
import type { Patch } from './doc'
import { inMarquee } from './drag'
import { FallenTray } from './FallenTray'
import { bounds, boxOf, intersects, sheetFor, viewBox } from './geometry'
import type { GestureHandlers } from './gestures'
import { useGestures } from './gestures'
import { BackIcon } from './icons'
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
import { Tools } from './Tools'
import type { BoardColor, Box, Point, Thing } from './types'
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
  const { editing, edit, draft, draftThing, startDraft, place, clearSpot, addPictures, applyTool } = usePlacing({ doc, act, camera: motion, latest, snap, setSelection, sizes, notice })
  const editingNow = useRef(editing)
  useLayoutEffect(() => {
    editingNow.current = editing
  })

  // Only standing things count as picked out: an undo or a fall can take one away.
  const picked = useMemo(() => selection.filter((id) => snap.byId.has(id) && !snap.byId.get(id)?.fallen), [selection, snap])
  const pickedSet = useMemo(() => new Set(picked), [picked])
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
        if (t && !t.fallen) patches[id] = { x: t.x + dx, y: t.y + dy }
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
      clearSpot,
      addPictures,
    }),
    [boardId, doc, undo, sizes, wide, motion, view, act, tool, picked, remove, nudge, history, editing, edit, notice, draft, startDraft, place, clearSpot, addPictures],
  )
  const apiRef = useRef(api)
  useLayoutEffect(() => {
    apiRef.current = api
  })
  useBoardKeys(api)
  usePasteAndDrop(rootRef, apiRef)
  const picker = useRef<HTMLInputElement>(null)

  // Choosing a tool: on a wide screen it waits for a click on the paper; on a phone it places at once.
  const choose = (chosen: ToolId) => {
    // The picker opens at once, while the tap is still being handled. The pictures go mid-screen.
    if (chosen === 'picture') {
      setTool(null)
      picker.current?.click()
    } else if (wide) setTool((was) => (was === chosen ? null : chosen))
    else applyTool(chosen)
  }
  const endCarry = (next: typeof carry) => {
    carrying.current = next
    setCarry(next)
  }
  const handlers: GestureHandlers = {
    onMoving: motion.hold,
    onTapPaper(at, e) {
      if (tool && wide) {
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
      if (double) {
        setSelection([id])
        edit(id)
      } else if (e.shiftKey || selectMore) {
        edit(null)
        setSelection(pickedSet.has(id) ? picked.filter((p) => p !== id) : [...picked, id])
      } else if (picked.length === 1 && picked[0] === id) edit(id)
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
      endCarry({ ids: new Set(ids), offset: { x: 0, y: 0 } })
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
        if (t) patches[id] = { x: Math.round((t.x + was.offset.x) * 100) / 100, y: Math.round((t.y + was.offset.y) * 100) / 100 }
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
      const found = inMarquee({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }, latest.current.things.map((t) => ({ id: t.id, box: boxOf(t, sizes) })))
      edit(null)
      setSelection([...new Set([...picked, ...found])])
    },
  }

  const shaped = (patches: Record<string, Patch>) => {
    act(() => patchThings(doc, patches))
    setShaping(null)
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

  // Only what is near the view is drawn, plus whatever is picked out or being edited.
  const near = viewBox(view.cam, view, 0.5)
  const shown = snap.things.filter((t) => t.id === editing || pickedSet.has(t.id) || intersects(boxOf(t, sizes), near))
  // One list, so a caret on the paper keeps its key, and its field, when it becomes a thing.
  if (draftThing) shown.push(draftThing)
  // A thing being reshaped is drawn as it would be; every other thing keeps its very object.
  const drawn = (t: Thing): Thing => (shaping?.[t.id] ? ({ ...t, ...shaping[t.id] } as Thing) : t)
  const tray = trayOpen && fallen.length > 0 ? <FallenTray things={fallen} onPickUp={pickUpOne} onClose={closeTray} /> : null

  return (
    <BoardContext.Provider value={api}>
      <BoardRefContext.Provider value={apiRef}>
        <Surface root={rootRef} handlers={handlers} armed={wide ? tool : null} shaping={!!shaping}>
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
                />
              )
            })}
          </div>
          <Selection
            things={picked.map((id) => snap.byId.get(id)).filter((t): t is Thing => !!t).map(drawn)}
            view={view}
            sizes={sizes}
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
          />
          {quiet && (
            <p className="board-notice" role="status">
              {quiet}
            </p>
          )}
          <Tools
            wide={wide}
            armed={tool}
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
      const id = newId()
      if (pasted.kind === 'link') {
        const start = at ? { x: at.x - LINK_W / 2, y: at.y - 24 } : { x: mid.x - LINK_W / 2, y: mid.y - 60 }
        const spot = b.clearSpot({ ...start, w: LINK_W, h: 120 })
        b.act(() => addThing(b.doc, { kind: 'link', ...spot, w: LINK_W, url: pasted.url.href, title: '' }, { id }))
      } else {
        const start = at ? caretAt(at) : { x: mid.x - WRITING_W / 4, y: mid.y - 20 }
        const spot = b.clearSpot({ ...start, w: WRITING_W, h: 60 })
        b.act(() => addThing(b.doc, { kind: 'writing', ...spot, w: WRITING_W, text: pasted.text }, { id }))
      }
      b.select([id])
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
