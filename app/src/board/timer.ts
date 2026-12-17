// The kettle's clock. The end is an absolute time kept in the document; everything shown is worked
// out from it and the time now, so a reload or a sleeping phone never shows a drifted count.

export const PRESETS = [5, 15, 25, 45]
export const MIN_MINUTES = 1
export const MAX_MINUTES = 180
const DEFAULT_MINUTES = 25
/** How soon after the end a boil still counts as "just now", so only a kettle seen boiling sounds. */
const JUST = 2000

/** The time now: the one place a kettle reads the clock, so what it shows is always worked out afresh. */
export const timeNow = (): number => Date.now()

/** Milliseconds left, never below 0; null when it has not been started. */
export function remaining(endsAt: number | null, now: number): number | null {
  return endsAt === null ? null : Math.max(0, endsAt - now)
}

export function boiled(endsAt: number | null, now: number): boolean {
  return endsAt !== null && now >= endsAt
}

/** It boiled a moment ago, while someone was looking. A kettle found boiled on return is not "just". */
export function justBoiled(endsAt: number | null, now: number): boolean {
  return endsAt !== null && now >= endsAt && now - endsAt < JUST
}

/** '12:40', '0:05', '1:05:00'. A part of a second counts as the whole one, so 0:00 only shows once it has boiled. */
export function label(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

export function clampMinutes(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_MINUTES
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(n)))
}

/** '1 minute', '25 minutes'. */
export function minutesWords(n: number): string {
  return n === 1 ? '1 minute' : `${n} minutes`
}
