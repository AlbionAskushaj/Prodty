/** Reads the page: what each note is tied to and what it must keep off. */
import { aboveLetter, besideLetter, search } from './place'
import type { Fit, Rect, Spot } from './place'
import type { NoteId } from './record'

export interface Look {
  narrow: boolean
  width: number
  /** Font size. */
  size: number
  turn: number
  /** The snail: which way it faces, how wide, where on the note. */
  face: 'up' | 'down'
  snail: number
  dx: number
  sink: number
  bright: number
}

/** The approved mock-up's numbers, wide then phone. */
const LOOKS: Record<NoteId, [Look, Look]> = {
  letter: [
    { narrow: false, width: 276, size: 23, turn: 1.2, face: 'down', snail: 82, dx: 18, sink: 4, bright: 1.05 },
    { narrow: true, width: 272, size: 22, turn: -1.2, face: 'up', snail: 76, dx: 166, sink: 1, bright: 1.05 },
  ],
  leaf: [
    { narrow: false, width: 226, size: 23, turn: -1.2, face: 'up', snail: 80, dx: 120, sink: 3, bright: 0.95 },
    { narrow: true, width: 222, size: 22, turn: 1, face: 'down', snail: 74, dx: 88, sink: 4, bright: 0.95 },
  ],
  finish: [
    { narrow: false, width: 262, size: 23, turn: -0.8, face: 'down', snail: 82, dx: 6, sink: 5, bright: 1 },
    { narrow: true, width: 258, size: 22, turn: -1, face: 'down', snail: 74, dx: 98, sink: 3, bright: 1 },
  ],
}
export const ASPECT = { up: 204 / 288, down: 162 / 288 }

export const lookOf = (id: NoteId): Look => LOOKS[id][window.innerWidth < 700 ? 1 : 0]

const all = (selector: string): Rect[] =>
  [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0)

/** What moving means the note should be placed again. Small stirrings (swaying, breathing) are rounded away. */
const keyOf = (...rects: (Rect | undefined)[]) =>
  rects.map((r) => (r ? [r.left, r.top, r.width, r.height].map((v) => Math.round(v / 8)).join() : '-')).join(';')

export interface Placing {
  key: string
  find: () => Spot | null
}

/** Null while what the note belongs to is not on the page yet. */
export function measure(id: NoteId, look: Look, height: number, inOpening: boolean): Placing | null {
  const seen = window.visualViewport
  const view = { width: window.innerWidth, height: seen?.height ?? window.innerHeight, top: seen?.offsetTop ?? 0 }
  const fit: Fit = {
    view,
    note: { width: look.width, height },
    snail: { width: look.snail, height: look.snail * ASPECT[look.face], dx: look.dx, sink: look.sink },
  }
  const screen = [view.width, view.height, view.top, height].map(Math.round).join()

  if (id === 'letter' && inOpening) {
    const sheet = all('.op-sheet:not(.gone)')[0]
    if (!sheet) return null
    // A phone on its side has no room for both.
    const onItsSide = window.innerWidth > window.innerHeight && window.innerHeight <= 480
    return { key: screen + keyOf(sheet), find: () => (onItsSide ? null : look.narrow ? aboveLetter(fit, sheet) : besideLetter(fit, sheet)) }
  }

  if (id === 'finish') {
    const button = all('.board[data-ready="true"] .board-leaf > button')[0]
    if (!button) return null
    const hard = all('.app.in-board button, .app.in-board input, .app.in-board form, .app.in-board .board-menu, .app.in-board .taper, .app.in-board .taper-scrap, .app.in-board .board-minimap, .app.in-board .board textarea, .app.in-board .board-bar, .app.in-board .board-handle, .app.in-board .board-fan-list, .app.in-board .board-tray')
    const want = look.narrow ? { x: 14, y: button.top + button.height + 64 } : { x: button.left + button.width + 30, y: button.top + button.height + 18 }
    return { key: screen + keyOf(button, ...hard), find: () => search(fit, want, hard, []) }
  }

  const camp = '.app.in-camp'
  const wizard = all(`${camp} .taper.sitting`)[0]
  const trees = all(`${camp} .tree`)
  if (!wizard || (id === 'leaf' && !trees.length)) return null
  const words = all(`${camp} .dialogue p, ${camp} .dialogue-wrap .choices, ${camp} .fault`)
  const bar = all(`${camp} .input-bar`)
  const hard = [wizard, ...words, ...bar, ...all(`${camp} button:not(.tree), ${camp} .embers`)]
  const soft = [
    ...all(`${camp} .v-leaf, ${camp} .v-blossom`).map((rect) => ({ rect, weight: 100 })),
    ...trees.map((rect) => ({ rect, weight: 0.02 })),
  ]
  // The sky above the trees, or above him while there are none.
  const top = trees.length ? Math.min(...trees.map((t) => t.top)) : wizard.top - 40
  let want: Spot = { x: view.width - look.width - 20, y: top - height - 12 }
  if (!look.narrow) {
    if (id === 'letter') want = { x: wizard.left + wizard.width + 40, y: wizard.top - height }
    else {
      // In the open ground between the first tree and him.
      const tree = trees[0]
      const leftOfHim = tree.left + tree.width / 2 < wizard.left + wizard.width / 2
      want = { x: leftOfHim ? tree.left + tree.width + 8 : tree.left - look.width - 8, y: tree.top + tree.height * 0.45 }
    }
  }
  return { key: screen + keyOf(wizard, trees[0], ...words, ...bar), find: () => search(fit, want, hard, soft) }
}
