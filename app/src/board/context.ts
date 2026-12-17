import { createContext, useContext } from 'react'
import type { RefObject } from 'react'
import type * as Y from 'yjs'
import type { Camera } from './camera'
import type { NewThing } from './doc'
import type { SizeBook } from './measure'
import type { Point } from './types'

export type ToolId = 'write' | 'card' | 'checklist' | 'picture' | 'link' | 'pen' | 'string' | 'timer'

/** What every board component can reach. Later parts add to this; they never reach around it. */
export interface BoardApi {
  boardId: string
  doc: Y.Doc
  undo: Y.UndoManager
  sizes: SizeBook
  wide: boolean
  camera: { get(): Camera; set(cam: Camera): void; fly(to: Camera, ms?: number): Promise<void> }
  /** Trails the live camera: refreshed at most every 120 ms while moving, and when movement ends. */
  view: { cam: Camera; w: number; h: number }
  toWorld(clientX: number, clientY: number): Point
  /** One undo step per call. */
  act(change: () => void): void
  tool: ToolId | null
  setTool(tool: ToolId | null): void
  /** What is picked out, standing things only. */
  selection: string[]
  select(ids: string[], add?: boolean): void
  /** Everything standing. */
  selectAll(): void
  /** They fall: nothing is deleted, and the fallen tray can pick them up again. */
  remove(ids: string[]): void
  /** Moves what is picked out by world units. A quick run of nudges is one step to undo. */
  nudge(dx: number, dy: number): void
  history: { undo(): void; redo(): void }
  editing: string | null
  edit(id: string | null): void
  /** A short line to the person, in the quiet line at the top centre. */
  notice(text: string): void
  /** A caret on the paper that is not yet a thing. */
  draft: { id: string; kind: 'writing' | 'link'; at: Point } | null
  /** It becomes a thing, with the draft's id, at the first character typed, and leaves nothing behind if left empty. */
  startDraft(kind: 'writing' | 'link', at: Point): void
  /** Adds it, selects it, starts editing. With no `at`, the middle of the view, stepped 24 px off anything already there. */
  place(thing: NewThing, at?: Point): string
}

// Empty outside a board, which useBoard reports plainly.
export const BoardContext = createContext<BoardApi>(null as unknown as BoardApi)

// The same board, held in a ref that never changes. Things on the paper read it in their handlers,
// so a moving camera does not redraw every one of them.
export const BoardRefContext = createContext<RefObject<BoardApi> | null>(null)

export function useBoardRef(): RefObject<BoardApi> {
  const ref = useContext(BoardRefContext)
  if (!ref) throw new Error('useBoardRef is only for parts of an open board')
  return ref
}

export function useBoard(): BoardApi {
  const api = useContext(BoardContext)
  if (!api) throw new Error('useBoard is only for parts of an open board')
  return api
}
