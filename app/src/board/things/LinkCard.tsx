import { useState } from 'react'
import type { JSX } from 'react'
import { useBoardRef } from '../context'
import { addThing, setText } from '../doc'
import { parseLink, safeHref, siteOf } from '../link'
import { TextField } from '../TextField'
import type { Thing } from '../types'

type LinkThing = Extract<Thing, { kind: 'link' }>

const NOT_YET = 'That does not look like a link yet.'

/** The one-line field a link starts as. It becomes a card when what is in it is a real link. */
function LinkDraft({ thing }: { thing: LinkThing }): JSX.Element {
  const board = useBoardRef()
  const [text, setTextNow] = useState('')
  const [hint, setHint] = useState(false)
  const make = () => {
    const b = board.current
    const url = parseLink(text)
    if (!url) {
      setHint(true)
      return
    }
    const { x, y, w } = thing
    b.act(() => addThing(b.doc, { kind: 'link', x, y, w, url: url.href, title: '' }, { id: thing.id }))
    b.select([thing.id])
    b.edit(null)
  }
  return (
    <div className="link-draft">
      <TextField
        className="link-field"
        value={text}
        placeholder="Paste or type a link"
        onChange={(next) => {
          setTextNow(next.replace(/[\r\n]+/g, ''))
          setHint(false)
        }}
        onEnter={make}
        autoFocus
        ownUndo
      />
      {hint && (
        <p className="link-hint" role="status">
          {NOT_YET}
        </p>
      )}
    </div>
  )
}

/**
 * A web address pinned on a card: the site's name, the whole address, a label if there is one, and an
 * Open button. The button's address comes from the stored text each time it is drawn, only if that
 * text is a safe link; anything else is shown as plain words with nothing to press.
 */
export function LinkCard({ thing, editing }: { thing: LinkThing; editing: boolean }): JSX.Element {
  const board = useBoardRef()
  if (editing && thing.url === '') return <LinkDraft thing={thing} />
  const parsed = parseLink(thing.url)
  const href = safeHref(thing.url)
  return (
    <div className="link-card">
      {parsed && href ? (
        <>
          <p className="link-site">{siteOf(parsed)}</p>
          <p className="link-address">{href}</p>
        </>
      ) : (
        <p className="thing-text link-address">{thing.url}</p>
      )}
      {editing ? (
        <TextField
          className="link-label"
          value={thing.title}
          placeholder="A label, if you like"
          onChange={(next) => setText(board.current.doc, thing.id, 'title', next)}
          autoFocus
        />
      ) : (
        thing.title && <p className="link-label">{thing.title}</p>
      )}
      {href && (
        <a className="pill link-open" href={href} target="_blank" rel="noopener noreferrer" draggable={false}>
          Open
        </a>
      )}
    </div>
  )
}
