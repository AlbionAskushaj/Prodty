/**
 * What the parts of the tree screen agree on. Everything is measured in the scene's own units:
 * the wide scene is 1592 by 900, the phone's is 390 wide and tall enough to scroll.
 */
export type Size = 'wide' | 'phone'
export type Light = 'night' | 'dawn'
export interface Box { x: number; y: number; w: number; h: number }

/** A place on real painted wood where a rope can be tied. `wood` is how thick the branch is there. */
export interface Bough { x: number; y: number; wood: number }

export interface Scene {
  w: number
  h: number
  boughs: Bough[]
  /** Never covered by a board: the stag's face, the wizard, the signs at the top, the words and bar at the foot. */
  keepClear: Box[]
}

/** Which parchment a board is drawn on: long, middling or short, and which of the painted ones. */
export type Sheet = 'l-1' | 'l-2' | 'l-3' | 'm-1' | 'm-2' | 's-1' | 's-2' | 's-3'

/** One board where it hangs. x, y is the knot at the top of its own rope triangle, in scene units. */
export interface Hung {
  id: string
  x: number
  y: number
  w: number
  h: number
  sheet: Sheet
  big: boolean
  /** The knot on the bough this rope comes down from. Absent when it hangs from the board `under`. */
  bough?: Bough
  /** The board it is tied beneath, when it belongs to a family. */
  under?: string
  /** A lean of a degree or two, always the same for the same board. */
  turn: number
}

/** Where a board was hung, kept with its task so it stays where it was. */
export type Spot = [x: number, y: number]

/**
 * A true look at what is on a board, kept beside its progress so the tree never has to open the board.
 * `thing` and `id` say which line on the board a tick belongs to.
 */
export type Peek =
  | { kind: 'list'; thing: string; items: { id: string; text: string; done: boolean }[] }
  | { kind: 'picture'; thumb: string; words?: string }
  | { kind: 'cards'; words: string[] }
  | { kind: 'words'; text: string }
  | { kind: 'ink'; w: number; h: number; lines: number[][] }
