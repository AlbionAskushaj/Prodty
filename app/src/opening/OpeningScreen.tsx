import { useEffect, useRef } from 'react'
import type { OpeningOptions } from './play'

export interface OpeningScreenProps extends OpeningOptions {
  /** His real answer is there. */
  answered: boolean
  /** The opening could not be fetched or started: go on without it. */
  onFail: () => void
}

/** How long the dark is held for the opening to arrive before the camp is shown instead. */
const PATIENCE_MS = 15000

/** Holds the dark while the opening is fetched, so that ordinary visits download none of it. */
export function OpeningScreen(props: OpeningScreenProps) {
  const ref = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const opening = useRef<{ answered(): void; destroy(): void } | null>(null)
  useEffect(() => {
    latest.current = props
    if (props.answered) opening.current?.answered()
  })

  useEffect(() => {
    let gone = false
    const fail = () => {
      if (gone) return
      gone = true
      latest.current.onFail()
    }
    const patience = window.setTimeout(fail, PATIENCE_MS)
    import('./play')
      .then(({ mount }) => {
        window.clearTimeout(patience)
        if (gone || !ref.current) return
        opening.current = mount(ref.current, {
          muted: latest.current.muted,
          onParchment: () => latest.current.onParchment(),
          onSend: (text) => latest.current.onSend(text),
          onBell: (on) => latest.current.onBell(on),
          onHandover: (positions) => latest.current.onHandover(positions),
          onDone: () => latest.current.onDone(),
          campReady: () => latest.current.campReady(),
          target: () => latest.current.target(),
        })
      })
      .catch(fail)
    return () => {
      gone = true
      window.clearTimeout(patience)
      opening.current?.destroy()
      opening.current = null
    }
  }, [])

  return <div ref={ref} style={{ position: 'fixed', inset: 0, zIndex: 5000, background: '#000' }} />
}
