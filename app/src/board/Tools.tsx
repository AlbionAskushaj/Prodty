import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import type { ToolId } from './context'
import { CardIcon, ChecklistIcon, PlusIcon, WriteIcon } from './icons'

// In the spec's order. Later parts add theirs here: Picture, Link, Pen, String, Timer.
const TOOLS: { id: ToolId; label: string; icon: () => JSX.Element }[] = [
  { id: 'write', label: 'Write', icon: WriteIcon },
  { id: 'card', label: 'Card', icon: CardIcon },
  { id: 'checklist', label: 'Checklist', icon: ChecklistIcon },
]

interface ToolsProps {
  wide: boolean
  /** The tool waiting for a click on the paper, on a wide screen. */
  armed: ToolId | null
  onChoose(tool: ToolId): void
}

/** A column on the left edge of a wide screen. On a phone, a round + that fans them out. */
export function Tools({ wide, armed, onChoose }: ToolsProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const fan = useRef<HTMLDivElement>(null)

  // Tapping anywhere else, or Escape, folds the fan away.
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!fan.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  const buttons = TOOLS.map(({ id, label, icon: Icon }) => (
    <button
      key={id}
      type="button"
      className="pill board-tool"
      aria-pressed={wide ? armed === id : undefined}
      onClick={() => {
        setOpen(false)
        onChoose(id)
      }}
    >
      <Icon />
      {label}
    </button>
  ))

  if (wide) {
    return (
      <div className="board-control board-tools" role="toolbar" aria-label="Tools" aria-orientation="vertical">
        {buttons}
      </div>
    )
  }
  return (
    <div className="board-control board-fan" ref={fan}>
      {open && <div className="board-fan-list">{buttons}</div>}
      <button
        type="button"
        className={`icon-button board-round solid${open ? ' open' : ''}`}
        aria-label="Add something"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <PlusIcon />
      </button>
    </div>
  )
}
