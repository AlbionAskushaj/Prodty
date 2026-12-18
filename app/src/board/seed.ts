import type * as Y from 'yjs'
import { addThing, markSeeded, readMeta } from './doc'

const SEED = 'seed'
export const CARD_W = 240
/** A pinned card leans a little, never more than this either way, in degrees. */
const MOST_TURN = 2.5

export const cardTurn = () => Math.round((Math.random() * 2 - 1) * MOST_TURN * 10) / 10

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * The first time a board opens, what the old sheet showed goes onto the paper: the note on a card,
 * and the person's own words on a gold one when they say more than the title. Only once per board,
 * and not something to undo.
 */
export function seedBoard(doc: Y.Doc, task: { title: string; note?: string; said?: string }): void {
  if (readMeta(doc).seeded) return
  doc.transact(() => {
    // Fixed ids, so two tabs seeding the same new board at once write the same two cards, not four.
    if (task.note?.trim()) addThing(doc, { kind: 'card', x: 0, y: 0, w: CARD_W, text: task.note, turn: cardTurn() }, { origin: SEED, id: 'seed-note' })
    if (task.said?.trim() && !same(task.said, task.title)) {
      addThing(doc, { kind: 'card', x: 280, y: 30, w: CARD_W, text: task.said, color: 'gold', turn: cardTurn() }, { origin: SEED, id: 'seed-said' })
    }
    markSeeded(doc)
  }, SEED)
}
