/** Which of the snail's notes are over for good, kept under one small key. Storage failing breaks nothing. */
export const NOTES_KEY = 'prodty.notes.v1'

export type NoteId = 'letter' | 'leaf' | 'finish'
const ALL: NoteId[] = ['letter', 'leaf', 'finish']

function keep(done: NoteId[]): NoteId[] {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(done))
  } catch {
    // Then they are only remembered until the page is closed.
  }
  return done
}

/**
 * Read once, as the page opens. With no record, a camp that already has trees belongs to someone who knows their
 * way: every note is over. Without trees they are new, and that is written down now, so that trees planted
 * later do not make them look like anything else.
 */
export function openRecord(hasTrees: boolean): NoteId[] {
  return stored() ?? keep(hasTrees ? [...ALL] : [])
}

/** What the device holds now. Null when there is no record, or it cannot be read. */
function stored(): NoteId[] | null {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(NOTES_KEY) ?? 'null')
    if (Array.isArray(kept)) return kept.filter((id): id is NoteId => ALL.includes(id as NoteId))
  } catch {
    // Unreadable is the same as not there.
  }
  return null
}

export function markDone(done: NoteId[], id: NoteId): NoteId[] {
  // Another tab may have finished more since this one looked.
  const all = [...new Set([...(stored() ?? []), ...done])]
  if (!all.includes(id)) all.push(id)
  return keep(all)
}
