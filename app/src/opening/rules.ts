/** Seconds after "Tell him" by which his one line has been said and read. */
export const LINE_READ = 7.2
/** Seconds after which the camp comes up even without his answer. It shows him thinking. */
export const SLOW = 8.2

/** Whether it is time to leave the fire for the camp. */
export function handoverDue(sinceSent: number, answered: boolean): boolean {
  return sinceSent >= (answered ? LINE_READ : SLOW)
}
