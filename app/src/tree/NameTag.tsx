/**
 * A family's name, on a small wooden tag at the head's knot. Until it has one the tag only asks, faintly;
 * it is written where it is.
 */
import { useEffect, useRef, useState } from 'react'
import { FAMILY_LETTERS } from '../state/store'

interface NameTagProps {
  /** The head's title, for those who cannot see which board the tag is on. */
  of: string
  name?: string
  x: number
  y: number
  font: number
  onName: (name: string) => void
}

export function NameTag({ of, name, x, y, font, onName }: NameTagProps) {
  const [writing, setWriting] = useState(false)
  const [words, setWords] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  /** Set by a key, so the focus goes back to the tag; a press elsewhere keeps it where it went. */
  const back = useRef(false)
  useEffect(() => {
    if (writing) input.current?.focus({ preventScroll: true })
    else if (back.current) {
      back.current = false
      button.current?.focus({ preventScroll: true })
    }
  }, [writing])
  const done = (keep: boolean) => {
    if (!writing) return
    setWriting(false)
    if (keep) onName(words)
  }
  const style = { left: x, top: y, fontSize: font }

  if (writing) {
    return (
      <form
        className="name-tag writing-name"
        style={style}
        onSubmit={(e) => {
          e.preventDefault()
          back.current = true
          done(true)
        }}
      >
        <input
          ref={input}
          aria-label={`A name for ${of} and what hangs with it`}
          value={words}
          maxLength={FAMILY_LETTERS}
          size={14}
          enterKeyHint="done"
          onChange={(e) => setWords(e.target.value)}
          onBlur={() => done(true)}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.stopPropagation()
            back.current = true
            done(false)
          }}
        />
      </form>
    )
  }
  return (
    <button
      ref={button}
      type="button"
      className={name ? 'name-tag' : 'name-tag unnamed'}
      style={style}
      aria-label={name ? `${name}: change the name` : `Name ${of} and what hangs with it`}
      onClick={() => {
        setWords(name ?? '')
        setWriting(true)
      }}
    >
      {name ?? 'name these'}
    </button>
  )
}
