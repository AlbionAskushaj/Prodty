import type { Spot } from '../tree/types'

export type TreeColor = 'rust' | 'moss' | 'gold' | 'teal' | 'rose' | 'violet'

export interface Tree {
  id: string
  name: string
  color: TreeColor
  createdAt: string
}

export interface Task {
  id: string
  treeId: string
  title: string
  createdAt: string
  status: 'open' | 'done' | 'dropped'
  closedAt?: string
  /** Everything else that was said about it: specifics, names, amounts, why it matters. */
  note?: string
  /** When it is needed by, in the person's own words ("Friday", "March 14"). */
  due?: string
  /** The message it came from, word for word, so nothing typed is ever lost. */
  said?: string
  /** The leaf board kept for this task. Made the first time the leaf is opened, then kept for good. */
  boardId?: string
  /** The task this one is tied beneath. */
  tied?: string
  /** The name of the family this one heads. */
  family?: string
  /** When it was tied there. Of two names brought into a family, the first to arrive shows. */
  tiedAt?: string
  /** What letting go undid, so that bringing it back can put it right. */
  was?: Was
  /** When it was brought back. It takes its old place only if nothing hangs there now. */
  backAt?: string
  /** The person has marked it as one that matters. Only they can. */
  matters?: true
  /** Where its board was hung, on each size of screen, so it stays there. */
  spots?: { wide?: Spot; phone?: Spot }
}

export interface Was {
  /** What it was tied beneath. */
  tied?: string
  /** Those tied beneath it, and who took its place as head. */
  kin?: string[]
  heir?: string
  /** The name that went on to another board, the name that board had, and whether it was this one's own. */
  handed?: { to: string; name: string; had?: string; own: boolean }
}

/** A task as first described, before it has a tree to hang on. */
export interface NewTask {
  title: string
  treeName: string
  note?: string
  due?: string
  said?: string
}

/** Something Taper has asked and is waiting on a yes or no for. */
export type Pending =
  | { kind: 'plant'; newTrees: string[]; items: NewTask[] }
  | { kind: 'drop'; taskId: string }

export type Phase = 'asleep' | 'naming' | 'ready'

export interface AppState {
  phase: Phase
  wizardName: string | null
  embers: number
  trees: Tree[]
  tasks: Task[]
  pending: Pending | null
  soundOn: boolean
}

/** One line of the append-only history. This is the training data for Taper's instinct. */
export interface LogEvent {
  at: string
  type: string
  [key: string]: unknown
}
