/** Which note, if any, belongs on the screen now. One at most. */
import type { NoteId } from './record'

export interface Scene {
  done: NoteId[]
  opening: null | 'covering' | 'sent' | 'handing'
  /** The letter in the opening has begun to unroll. */
  parchment: boolean
  awake: boolean
  trees: number
  inTree: boolean
  /** A board is on screen, and whether its task is still open. */
  board: null | 'open' | 'closed'
  /** He is waiting for an answer, or is still thinking. */
  waiting: boolean
}

export function wanted(s: Scene): NoteId | null {
  const owed = (id: NoteId) => (s.done.includes(id) ? null : id)
  if (s.opening) return s.opening === 'covering' && s.parchment && s.trees === 0 ? owed('letter') : null
  if (s.board) return s.board === 'open' ? owed('finish') : null
  if (s.inTree) return null
  if (s.trees === 0) return s.awake ? owed('letter') : null
  return s.waiting ? null : owed('leaf')
}
