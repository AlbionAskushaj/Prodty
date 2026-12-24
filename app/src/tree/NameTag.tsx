/**
 * A family's name, on a small wooden tag tied to the rope above the head's knot. Until it has one the tag
 * asks for it; it is written where it is, and widens as it is written.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { FAMILY_LETTERS } from '../state/store'
import { nudge } from './nudge'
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
  /** Only a name that was changed is saved: opening a borrowed one and leaving it must not copy it. */
  const changed = useRef(false)
  const latest = useRef({ onName, onWriting })
  useEffect(() => {
    latest.current = { onName, onWriting }
  })
  useEffect(
    () => () => {
      if (unsaved.current === null) return
      if (changed.current) latest.current.onName(unsaved.current)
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
  // It moves in from the screen's edge to be read whole, and off any other board's writing.
  useLayoutEffect(() => {
    const el = tag.current
    if (!el) return
    el.style.marginLeft = '0px'
    el.style.marginTop = '0px'
    const drawn = el.getBoundingClientRect()
    // A board that is off the screen altogether keeps its tag with it.
    if (drawn.right <= 0 || drawn.left >= window.innerWidth) return
    const writing = [...document.querySelectorAll('.tree-view .hang .writing .title, .tree-view .hang .writing .meta')].map((other) => other.getBoundingClientRect())
    const by = nudge(drawn, writing, window.innerWidth)
    if (by.x) el.style.marginLeft = `${by.x / scale}px`
    if (by.y) el.style.marginTop = `${by.y / scale}px`
  })

  const done = (keep: boolean) => {
    if (unsaved.current === null) return
    unsaved.current = null
    setWriting(false)
    onWriting?.(false)
    if (changed.current) onName(keep ? words : was.current)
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
              if (e.target.value !== was.current) changed.current = true
              // Kept as it is typed, so that nothing loses it: not a reload, not the page going away.
              // An emptied field waits until it is finished with.
              if (changed.current && e.target.value.trim()) onName(e.target.value)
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
        changed.current = false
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
