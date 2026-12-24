import { useEffect, useState } from 'react'
import type { Light } from './types'

/** Dawn from 6 in the morning to 6 in the evening, otherwise blue hour. */
export function lightAt(date: Date): Light {
  const hour = date.getHours()
  return hour >= 6 && hour < 18 ? 'dawn' : 'night'
}

/** `#dawn` and `#bluehour` in the address force one. */
export function forcedLight(hash: string): Light | null {
  if (hash.includes('dawn')) return 'dawn'
  if (hash.includes('bluehour')) return 'night'
  return null
}

export function msToNextLight(date: Date): number {
  const next = new Date(date)
  const hour = date.getHours()
  next.setHours(hour < 6 ? 6 : hour < 18 ? 18 : 30, 0, 0, 0)
  return next.getTime() - date.getTime()
}

const now = (): Light => forcedLight(window.location.hash) ?? lightAt(new Date())

/** The light right now; changes by itself while the screen is open. */
export function useLight(): Light {
  const [light, setLight] = useState(now)
  useEffect(() => {
    let timer = 0
    const look = () => {
      window.clearTimeout(timer)
      setLight(now())
      timer = window.setTimeout(look, msToNextLight(new Date()) + 500)
    }
    look()
    // A sleeping laptop holds timers back, so look again on the way back.
    window.addEventListener('hashchange', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('hashchange', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return light
}
