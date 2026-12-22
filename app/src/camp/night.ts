/**
 * Which kind of night it is in the valley. On some nights mist stands behind the trees and Taper's shadow falls on it,
 * and on a few of those somebody else's shadow sits beside his. Nobody earns it, nobody misses it, and nothing is counted:
 * it comes from the calendar alone, so it is the same all evening and nothing needs saving.
 */
export type Night = 'clear' | 'shadow' | 'visitor'

/** Nights that would like to be strange. One that follows another gives way, which leaves about one night in six. */
const STRANGE = 0.21
const VISITED = 0.25
/** He has been awake this many nights before anything odd happens. */
export const SETTLING_IN = 2

/** Nights since a fixed day, by the person's own clock. A night runs from noon to noon, so midnight changes nothing. */
export function nightNumber(date: Date): number {
  const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getHours() < 12 ? 1 : 0))
  return Math.round(Date.UTC(noon.getFullYear(), noon.getMonth(), noon.getDate()) / 86_400_000)
}

/** The same number between 0 and 1 for the same night, every time. */
function chance(night: number, salt: number): number {
  let h = Math.imul(night ^ (salt * 0x9e3779b1), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 16), 0x27d4eb2f)
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32
}

/** Tonight, for somebody who woke him then. */
export function tonight(now: Date, woken: Date, address: { search: string; hash: string }): Night {
  return askedNight(address) ?? nightKind(now, nightNumber(now) - nightNumber(woken))
}

export function nightKind(date: Date, nightsAwake: number): Night {
  if (nightsAwake < SETTLING_IN) return 'clear'
  const night = nightNumber(date)
  if (chance(night, 1) >= STRANGE || chance(night - 1, 1) < STRANGE) return 'clear'
  return chance(night, 2) < VISITED ? 'visitor' : 'shadow'
}

/** `?night=shadow` or `#night=visitor` in the address shows one at once, for trying it. Nothing is saved by it. */
export function askedNight(address: { search: string; hash: string }): Night | null {
  const asked = new URLSearchParams(address.search).get('night') ?? new URLSearchParams(address.hash.slice(1)).get('night')
  return asked === 'shadow' || asked === 'visitor' || asked === 'clear' ? asked : null
}
