import type { AppState } from './types'

/** Days without anything finished before he mentions the ember, kindly. */
export const QUIET_DAYS = 3

/** Said once, on the first look at a visitor's night. He does not explain it. */
export const CUP_LINE = 'Welcome back. Sit anywhere but there. That cup is spoken for.'

/** The first thing he says when the app is opened. Whatever the person needs to know comes before anything strange. */
export function greeting(state: AppState, daysQuiet: number, cupIsTaken: boolean): string {
  if (state.phase === 'asleep') return ''
  if (state.phase === 'naming') return 'Oh. Hello. It has been dark here a long while. What shall I answer to?'
  if (state.trees.length === 0) return 'Now then. What is on your mind? Tell me all of it, in any order.'
  if (cupIsTaken) return CUP_LINE
  const open = state.tasks.filter((t) => t.status === 'open').length
  if (open > 0 && daysQuiet >= QUIET_DAYS) return 'The ember has not been fed in a while. No matter. One small thing would warm it.'
  if (open === 0) return 'The camp is quiet tonight. Tell me what is on your mind, or simply sit a while.'
  return open === 1 ? 'Welcome back. Sit. One leaf is waiting, and it is in no hurry.' : `Welcome back. Sit. ${open} leaves are waiting, and none of them are in a hurry.`
}
