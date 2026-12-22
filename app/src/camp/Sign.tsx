import type { CSSProperties } from 'react'
import type { Board } from './light'

interface SignProps {
  name: string
  count: number
  /** Where its two ropes are tied, how big it is lettered and the widest it may be, in scene units. */
  board: Board
  /** The least height a fingertip needs, in scene units. */
  press: number
  delay: string
  onOpen: () => void
}

/** A name board of split bark, hung on two ropes from a bough. */
export function Sign({ name, count, board, press, delay, onOpen }: SignProps) {
  const style = {
    left: board.x,
    top: board.y,
    fontSize: board.size,
    maxWidth: board.width,
    animationDelay: delay,
    '--press': `${press}px`,
  } as CSSProperties
  return (
    <button type="button" className="tree-tag" style={style} onClick={onOpen} tabIndex={-1} aria-hidden="true">
      <i className="v-rope" />
      <i className="v-rope v-right" />
      <svg viewBox="0 0 100 40" preserveAspectRatio="none">
        <path className="v-bark" d="M2 3 35 0 70 2 98 0 100 16 97 39 55 40 20 38 1 40 0 22Z" />
        <path className="v-wood" d="M5 5 40 3.5 95 4.5 96 34 50 35.5 4.5 34.5Z" fill="url(#v-wood)" />
        <path className="v-grain" d="M8 12q26 -4 44 0t38 -1M26 31q26 3 56 -1" />
        <path className="v-peg" d="M20 7h.01M80 7h.01" />
      </svg>
      <span className="v-name">{name}</span>
      {count > 0 && <span className="count">{count}</span>}
    </button>
  )
}
