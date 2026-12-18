/** The words that were showing on his scrap: which turn, and whether they ask something. */
export interface Showing {
  turn: number
  asks: boolean
}

/**
 * Which of his turns a passing notice puts away. Only as a notice begins, and only the words that were
 * showing then, unless they ask something: those come back after it. Words that arrive while a notice
 * shows are never put away by it; they wait and show when it has passed.
 */
export function noticePutsAway(before: string | null, notice: string | null, showing: Showing | null): number | null {
  return !before && notice && showing && !showing.asks ? showing.turn : null
}
