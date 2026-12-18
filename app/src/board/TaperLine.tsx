import { memo, useRef, useState } from 'react'
import type { JSX } from 'react'
import { SendIcon } from '../components/Icons'

interface TaperLineProps {
  wizardName: string | null
  thinking: boolean
  /** Why the stand-in is answering instead of Claude, when it is. */
  fault: string | null
  /** A line that stands while it is true, such as the board not being kept. */
  standing: string | null
  onSend(text: string): void
}

/** Three lines of words, then the line scrolls inside itself. */
const MOST_HEIGHT = 84

/**
 * One slim line to talk to him, as the camp's line does. It is not a thing: every key typed in it is
 * its own, undo included. Standing lines, such as the stand-in answering, show quietly above it.
 */
export const TaperLine = memo(function TaperLine({ wizardName, thinking, fault, standing, onSend }: TaperLineProps): JSX.Element {
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const label = `Tell ${wizardName ?? 'the wizard'}…`

  const resize = () => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MOST_HEIGHT)}px`
  }

  const send = () => {
    const value = text.trim()
    if (!value || thinking) return
    onSend(value)
    setText('')
    requestAnimationFrame(resize)
  }

  return (
    <>
      {standing && <p className="taper-quiet">{standing}</p>}
      {fault && <p className="taper-quiet">He is answering by simple rules just now, not by thinking ({fault}).</p>}
      <form
        className="board-control taper-line"
        data-taper-line=""
        data-own-keys=""
        data-own-undo=""
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <span className="taper-line-dot" aria-hidden="true" />
        <textarea
          ref={field}
          rows={1}
          value={text}
          placeholder={label}
          aria-label={label}
          readOnly={thinking}
          aria-busy={thinking}
          enterKeyHint="send"
          onChange={(e) => {
            setText(e.target.value)
            resize()
          }}
          onKeyDown={(e) => {
            // Safari ends a composition with an Enter that reports keyCode 229 and isComposing false.
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        <button type="submit" className="taper-send" disabled={thinking || !text.trim()} aria-label="Send">
          <SendIcon />
        </button>
      </form>
    </>
  )
})
