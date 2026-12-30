/** Seconds after "Tell him" by which his one line has been said and read. */
export const LINE_READ = 7.2
/** Seconds after which the camp comes up even without his answer. It shows him thinking. */
export const SLOW = 8.2

/** Whether it is time to leave the fire for the camp. */
export function handoverDue(sinceSent: number, answered: boolean): boolean {
  return sinceSent >= (answered ? LINE_READ : SLOW)
}

/** Where the camera stands when the page is first seen, on its slow way in (0 to 1). The still sheets are drawn from there. */
export const NEAR = 0.55
/** The breath takes the colour just past the ember; once lit it spreads by itself, slowly and then all at once. In screen heights. */
export function spread(breath: number, since: number): number {
  const lit = since < 0 ? 0 : (0.1 / 0.34) * (Math.exp(0.34 * since) - 1)
  return Math.min(4, -0.25 + 0.33 * breath + lit)
}
/** How far from the flame anything is still seen while the night closes in. In screen heights. */
export const closeAt = (close: number) => 2.1 + (0.02 - 2.1) * close

/** What the note by the lantern says. It is there from the start, and never says that anything went wrong. */
export function holdNote(held: number, breaths: number): string {
  if (held > 0.25) return 'Keep holding'
  return breaths > 0 ? 'Hold it a little longer' : 'Press and hold the lantern'
}
