// The kettle's clock. The end is an absolute time kept in the document; everything shown is worked
// out from it and the time now, so a reload or a sleeping phone never shows a drifted count.

import type { Thing } from './types'

export const PRESETS = [5, 15, 25, 45]
export const MIN_MINUTES = 1
export const MAX_MINUTES = 180
const DEFAULT_MINUTES = 25

/** The time now: the one place a kettle reads the clock, so what it shows is always worked out afresh. */
export const timeNow = (): number => Date.now()

/** Milliseconds left, never below 0; null when it has not been started. */
export function remaining(endsAt: number | null, now: number): number | null {
  return endsAt === null ? null : Math.max(0, endsAt - now)
}

export function boiled(endsAt: number | null, now: number): boolean {
  return endsAt !== null && now >= endsAt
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

/** A boil sounds only within this long after its time, so a laptop that slept through it stays silent on waking. */
const SOUND_WINDOW = 60_000
/** Waited past the end, so a timeout that fires a hair early still finds the kettle boiled. */
const LAG = 20

export interface Watched { key: string; id: string; endsAt: number; delay: number }

/**
 * The standing kettles that are going now, each with how long to wait before it boils. One found
 * already boiled, stopped, or fallen is not listed, so it can never sound.
 */
export function toWatch(things: Thing[], now: number): Watched[] {
  const out: Watched[] = []
  for (const t of things) {
    if (t.kind !== 'timer' || t.fallen || t.endsAt === null || t.endsAt <= now) continue
    out.push({ key: `${t.id}@${t.endsAt}`, id: t.id, endsAt: t.endsAt, delay: t.endsAt - now + LAG })
  }
  return out
}

/** Whether a boil that is being looked at now sounds: once per key, and only if it is not long past. */
export function shouldSound(endsAt: number, now: number, key: string, sounded: ReadonlySet<string>): boolean {
  return !sounded.has(key) && now >= endsAt && now - endsAt <= SOUND_WINDOW
}

const SETTER_MOST = 2.5

/**
 * How much the slip hung under a kettle is enlarged so it never draws smaller on the screen than its
 * own size: the camera's zoom and the kettle's own scale are taken out, up to a cap.
 */
export function setterScale(zoom: number, thingScale: number): number {
  return Math.min(SETTER_MOST, Math.max(1, 1 / (zoom * thingScale)))
}
