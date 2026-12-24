/**
 * A family's name, on a small wooden tag tied to the rope above the head's knot. Until it has one the tag
 * asks for it; it is written where it is, and widens as it is written.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { FAMILY_LETTERS } from '../state/store'
import { Plank } from './Plank'
import { Rope } from './Rope'

interface NameTagProps {
  /** The head's title, for those who cannot see which board the tag is on. */
  of: string
  name?: string
  x: number
  y: number
  font: number
  /** Scene units to a pixel. */
  scale: number
  onName: (name: string) => void
  onWriting?: (writing: boolean) => void
}

/** How far above the knot the tag's foot is, and how close to the screen's edge it may come, in pixels. */
const ABOVE = 11
const MARGIN = 6

export function NameTag({ of, name, x, y, font, scale, onName, onWriting }: NameTagProps) {
  const [writing, setWriting] = useState(false)
  const [words, setWords] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const tag = useRef<HTMLElement | null>(null)
  /** Set by a key, so the focus goes back to the tag; a press elsewhere keeps it where it went. */
  const back = useRef(false)
  /** The name there was before writing began, for Escape. */
  const was = useRef('')
  /** What is being written, to be kept if the tag is taken away before it is finished. */
  const unsaved = useRef<string | null>(null)
  const latest = useRef({ onName, onWriting })
  useEffect(() => {
    latest.current = { onName, onWriting }
  })
  useEffect(
    () => () => {
      if (unsaved.current === null) return
      latest.current.onName(unsaved.current)
      latest.current.onWriting?.(false)
      unsaved.current = null
    },
    [],
  )
  useEffect(() => {
    if (writing) input.current?.focus({ preventScroll: true })
    else if (back.current) {
      back.current = false
      button.current?.focus({ preventScroll: true })
    }
  }, [writing])
  // By the edge of the screen it moves in far enough to be read whole.
  useLayoutEffect(() => {
    const el = tag.current
    if (!el) return
    el.style.marginLeft = '0px'
    const drawn = el.getBoundingClientRect()
    const by = drawn.left < MARGIN ? MARGIN - drawn.left : drawn.right > window.innerWidth - MARGIN ? window.innerWidth - MARGIN - drawn.right : 0
    // A board that is off the screen altogether keeps its tag with it.
    if (by && drawn.right > 0 && drawn.left < window.innerWidth) el.style.marginLeft = `${by / scale}px`
  })

  const done = (keep: boolean) => {
    if (unsaved.current === null) return
    unsaved.current = null
    setWriting(false)
    onWriting?.(false)
    onName(keep ? words : was.current)
  }
  const style = { left: x, top: y - ABOVE / scale, fontSize: font, '--touch': `${44 / scale}px` } as CSSProperties
  const cords = (
    <svg className="name-cords" width="1" height="1" fill="none" aria-hidden="true">
      <Rope d={`M${-13 / scale} -3L0 ${ABOVE / scale}L${13 / scale} -3`} width={2.2 / scale} />
    </svg>
  )

  if (writing) {
    return (
      <form
        ref={(el) => {
          tag.current = el
        }}
        className="name-tag writing-name"
        style={style}
        onSubmit={(e) => {
          e.preventDefault()
          back.current = true
          done(true)
        }}
      >
        {cords}
        <Plank />
        <span className="name-field">
          {/* Unseen, and as wide as what is typed: it is what widens the tag. */}
          <span className="name-width" aria-hidden="true">
            {words}
          </span>
          <input
            ref={input}
            aria-label={`A name for ${of} and what hangs with it`}
            value={words}
            maxLength={FAMILY_LETTERS}
            size={1}
            enterKeyHint="done"
            onChange={(e) => {
              setWords(e.target.value)
              unsaved.current = e.target.value
              // Kept as it is typed, so that nothing loses it: not a reload, not the page going away.
              // An emptied field waits until it is finished with.
              if (e.target.value.trim()) onName(e.target.value)
            }}
            onBlur={() => done(true)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return
              e.stopPropagation()
              back.current = true
              done(false)
            }}
          />
        </span>
      </form>
    )
  }
  return (
    <button
      ref={(el) => {
        button.current = el
        tag.current = el
      }}
      type="button"
      className={name ? 'name-tag' : 'name-tag unnamed'}
      style={style}
      aria-label={name ? `${name}: change the name` : `Name ${of} and what hangs with it`}
      onClick={() => {
        setWords(name ?? '')
        was.current = name ?? ''
        unsaved.current = name ?? ''
        onWriting?.(true)
        setWriting(true)
      }}
    >
      {cords}
      <Plank />
      <span className="name-words">{name ?? 'name these'}</span>
    </button>
  )
}
