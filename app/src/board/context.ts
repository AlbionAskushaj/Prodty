import { createContext, useContext } from 'react'
import type * as Y from 'yjs'
import type { Camera } from './camera'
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
  selection: string[]
  select(ids: string[], add?: boolean): void
  editing: string | null
  edit(id: string | null): void
  /** A short line to the person, in the quiet line at the top centre. */
  notice(text: string): void
}

// Empty outside a board, which useBoard reports plainly.
export const BoardContext = createContext<BoardApi>(null as unknown as BoardApi)

export function useBoard(): BoardApi {
  const api = useContext(BoardContext)
  if (!api) throw new Error('useBoard is only for parts of an open board')
  return api
}
