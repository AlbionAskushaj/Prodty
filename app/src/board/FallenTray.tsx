import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import { ME } from './doc'
import { CloseIcon } from './icons'
import { parseLink, siteOf } from './link'
import type { Thing } from './types'

const KINDS: Record<Thing['kind'], string> = {
  writing: 'Writing',
  card: 'Card',
  checklist: 'Checklist',
  picture: 'Picture',
  link: 'Link',
  stroke: 'Drawing',
  string: 'String',
  area: 'Area',
  timer: 'Kettle',
}
const MOST_WORDS = 8
const MOST_LETTERS = 60

/** The first few words, enough to know it again. */
function firstWords(thing: Thing): string {
  let words = ''
  if (thing.kind === 'writing' || thing.kind === 'card') words = thing.text
  else if (thing.kind === 'checklist') words = thing.title.trim() || thing.items.find((i) => i.text.trim())?.text || ''
  else if (thing.kind === 'picture') words = thing.caption
  else if (thing.kind === 'link') {
    const url = parseLink(thing.url)
    words = thing.title.trim() || (url ? siteOf(url) : thing.url)
  }
  else if (thing.kind === 'area') words = thing.name
  else if (thing.kind === 'timer') words = `${thing.minutes} minutes`
  const all = words.trim().split(/\s+/).filter(Boolean)
  let out = all.slice(0, MOST_WORDS).join(' ')
  if (out.length > MOST_LETTERS) out = out.slice(0, MOST_LETTERS).trimEnd()
  return out.length < all.join(' ').length ? `${out}…` : out
}

/** Who took it off and when, in plain words. */
function whoAndWhen(fallen: { by: string; at: string }, now = Date.now()): string {
  const who = fallen.by === ME ? 'You' : fallen.by
  const at = new Date(fallen.at)
  const minutes = Math.floor((now - at.getTime()) / 60000)
  let when: string
  if (!Number.isFinite(minutes)) when = ''
  else if (minutes < 1) when = 'just now'
  else if (minutes < 60) when = `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  else if (at.toDateString() === new Date(now).toDateString()) when = `at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  else when = `on ${at.toLocaleDateString([], { day: 'numeric', month: 'long' })}`
  return `${who} took it off ${when}`.trim()
}

interface FallenTrayProps {
  /** Fallen things with something in them, the latest first. */
  things: Thing[]
  onPickUp(id: string): void
  onClose(): void
}

/**
 * Things taken off the map. Nothing on a board is ever lost: each waits here, and Pick up puts it
 * back where it was.
 */
export function FallenTray({ things, onPickUp, onClose }: FallenTrayProps): JSX.Element {
  const tray = useRef<HTMLElement>(null)

  // A tap anywhere else, or Escape, puts it away. Its own button in the tools opens and closes it.
  useEffect(() => {
    const away = (e: PointerEvent) => {
      const target = e.target as Element
      if (!tray.current?.contains(target) && !target.closest?.('[data-tray-toggle]')) onClose()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', key)
    }
  }, [onClose])

  return (
    <section ref={tray} className="board-control board-tray" aria-label="Fallen things">
      <header className="board-tray-head">
        <h2>Fallen</h2>
        <button type="button" className="board-tray-close" aria-label="Put the tray away" onClick={onClose}>
          <CloseIcon />
        </button>
      </header>
      <p className="board-tray-note">Taken off the map and kept here. Pick one up to put it back where it was.</p>
      <ul>
        {things.map((t) => (
          <li key={t.id}>
            <span className="board-tray-words">
              <b>{KINDS[t.kind]}</b>
              {firstWords(t) && <span> · {firstWords(t)}</span>}
            </span>
            {t.fallen && <span className="board-tray-when">{whoAndWhen(t.fallen)}</span>}
            <button type="button" className="pill" onClick={() => onPickUp(t.id)}>
              Pick up
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
