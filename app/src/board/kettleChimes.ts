import { useEffect, useRef } from 'react'
import { chime } from '../lib/sound'
import { shouldSound, timeNow, toWatch } from './timer'
import type { Thing } from './types'

/** Boils that have sounded, so no redraw, remount or second look ever sounds one again. */
const sounded = new Set<string>()

/**
 * Sounds each kettle once when it boils, wherever the view is and whether or not the page is showing:
 * the board is open, so the person is meant to hear it. It lives here, above the things drawn, because
 * a kettle far off the screen is not drawn at all. A kettle found already boiled when the board opens
 * is never watched, and one that boiled a minute or more ago (a sleeping laptop) stays quiet.
 */
export function useKettleChimes(things: Thing[]): void {
  // The kettles this board has seen going, so a boil that lands between two changes is still heard.
  const seen = useRef(new Set<string>())
  useEffect(() => {
    const now = timeNow()
    const ring = (key: string, endsAt: number) => {
      if (!shouldSound(endsAt, timeNow(), key, sounded)) return
      sounded.add(key)
      chime()
    }
    const timeouts = toWatch(things, now).map((w) => {
      seen.current.add(w.key)
      return window.setTimeout(() => ring(w.key, w.endsAt), w.delay)
    })
    for (const t of things) {
      if (t.kind !== 'timer' || t.fallen || t.endsAt === null || t.endsAt > now) continue
      const key = `${t.id}@${t.endsAt}`
      if (seen.current.has(key)) ring(key, t.endsAt)
    }
    return () => timeouts.forEach((id) => window.clearTimeout(id))
  }, [things])
}
