import { useEffect, useRef, useState } from 'react'
import { blip } from './sound'

const MS_PER_LETTER = 26

/**
 * His words arriving one letter at a time with a blip, as in an old game. A new turn starts the line
 * again, so the same words can be spoken twice. `skip` finishes the line at once.
 */
export function useTypedLine(text: string, turn: number, onTyping?: (typing: boolean) => void): { shown: number; finished: boolean; skip(): void } {
  const [typed, setTyped] = useState({ text, turn, shown: 0 })
  // A new line starts from nothing at once, so the last line's count never shows the new words for a frame.
  if (typed.text !== text || typed.turn !== turn) setTyped({ text, turn, shown: 0 })
  const shown = typed.text === text && typed.turn === turn ? typed.shown : 0
  const skipping = useRef(false)
  // The latest, without starting the line again when only the listener changes.
  const typing = useRef(onTyping)
  useEffect(() => {
    typing.current = onTyping
  })

  useEffect(() => {
    skipping.current = false
    if (!text) return
    typing.current?.(true)
    let count = 0
    const timer = setInterval(() => {
      count = skipping.current ? text.length : count + 1
      setTyped({ text, turn, shown: count })
      if (!skipping.current && count % 2 === 0 && /\w/.test(text[count - 1] ?? '')) blip()
      if (count >= text.length) {
        clearInterval(timer)
        typing.current?.(false)
      }
    }, MS_PER_LETTER)
    return () => {
      clearInterval(timer)
      typing.current?.(false)
    }
  }, [text, turn])

  return {
    shown,
    finished: shown >= text.length,
    skip() {
      skipping.current = true
    },
  }
}
