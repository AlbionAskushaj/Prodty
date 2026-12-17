// The names of everything a board keeps on the device live here, so ?reset can find them
// without loading yjs.
export const SUMMARY_KEY = 'prodty.boards.v1'
export const PICTURES_DB = 'prodty-pictures'
export const PROBE_DB = 'prodty-probe'
export const boardDbName = (boardId: string) => `prodty-board-${boardId}`

/** Clears every board, every picture and the summary. Fire and forget: reset cannot wait. */
export function resetBoards(boardIds: string[]): void {
  try {
    localStorage.removeItem(SUMMARY_KEY)
  } catch {
    // Storage can be unavailable. Nothing to clear then.
  }
  for (const name of [...boardIds.map(boardDbName), PICTURES_DB, PROBE_DB]) {
    try {
      const request = indexedDB.deleteDatabase(name)
      request.onerror = () => {}
    } catch {
      // Same: if the device refuses, there is nothing kept.
    }
  }
}
