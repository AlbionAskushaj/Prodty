import { useEffect, useRef, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import type { ToolId } from './context'
import { CardIcon, ChecklistIcon, CloseIcon, FallIcon, KettleIcon, LinkIcon, PenIcon, PictureIcon, PlusIcon, RedoIcon, StringIcon, TidyIcon, UndoIcon, WriteIcon } from './icons'

// In the spec's order.
const TOOLS: { id: ToolId; label: string; icon: () => JSX.Element }[] = [
  { id: 'write', label: 'Write', icon: WriteIcon },
  { id: 'card', label: 'Card', icon: CardIcon },
  { id: 'checklist', label: 'Checklist', icon: ChecklistIcon },
  { id: 'picture', label: 'Picture', icon: PictureIcon },
  { id: 'link', label: 'Link', icon: LinkIcon },
  { id: 'pen', label: 'Pen', icon: PenIcon },
  { id: 'string', label: 'String', icon: StringIcon },
  { id: 'timer', label: 'Timer', icon: KettleIcon },
]

/** Tools that stay in the hand until they are put down, at every size. */
export const HELD = new Set<ToolId>(['pen', 'string'])

interface ToolsProps {
  wide: boolean
  /** The tool waiting for a click on the paper on a wide screen, or the pen or string at any size. */
  armed: ToolId | null
  /** Puts the armed tool down. */
  onPutDown(): void
  onChoose(tool: ToolId): void
  canUndo: boolean
  canRedo: boolean
  onUndo(): void
  onRedo(): void
  /** How many fallen things the tray holds. Its button shows only when there are some. */
  fallen: number
  trayOpen: boolean
  onTray(): void
  /** The tray itself, beside the column on a wide screen. */
  tray?: ReactNode
  /** Whether there are two things or more to tidy; Tidy up waits until there are. */
  canTidy: boolean
  /** Tidies the whole board, only when asked. */
  onTidy(): void
}

/**
 * A column on the left edge of a wide screen, with Undo, Redo, Tidy up and the fallen tray at its foot.
 * On a phone, a round + that fans them out, with those at the top of the fan.
 */
export function Tools({ wide, armed, onPutDown, onChoose, canUndo, canRedo, onUndo, onRedo, fallen, trayOpen, onTray, tray, canTidy, onTidy }: ToolsProps): JSX.Element {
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
      aria-pressed={wide || HELD.has(id) ? armed === id : undefined}
      onClick={() => {
        setOpen(false)
        onChoose(id)
      }}
    >
      <Icon />
      {label}
    </button>
  ))

  // Undo and Redo leave the fan open, so several steps back take several taps and no more.
  const history = (
    <div className="board-history">
      <button type="button" className="pill board-step" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={onUndo}>
        <UndoIcon />
        {!wide && 'Undo'}
      </button>
      <button type="button" className="pill board-step" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={onRedo}>
        <RedoIcon />
        {!wide && 'Redo'}
      </button>
    </div>
  )
  const tidyButton = (
    <button
      type="button"
      className="pill board-tool"
      data-tidy=""
      disabled={!canTidy}
      onClick={() => {
        setOpen(false)
        onTidy()
      }}
    >
      <TidyIcon />
      Tidy up
    </button>
  )
  const trayButton = fallen > 0 && (
    <button
      type="button"
      className="pill board-tool"
      data-tray-toggle=""
      aria-label={`Fallen things: ${fallen}`}
      aria-expanded={trayOpen}
      onClick={() => {
        setOpen(false)
        onTray()
      }}
    >
      <FallIcon />
      Fallen <span className="board-count">{fallen}</span>
    </button>
  )

  if (wide) {
    return (
      <div className="board-control board-tools" role="toolbar" aria-label="Tools" aria-orientation="vertical">
        {buttons}
        <span className="board-tools-rule" aria-hidden="true" />
        {history}
        {tidyButton}
        {trayButton}
        {tray}
      </div>
    )
  }
  // On a phone the fan folds away, so a held pen or string shows here, with a way to put it down.
  const held = armed && HELD.has(armed) ? TOOLS.find((t) => t.id === armed) : null
  return (
    <>
      {held && (
        <button type="button" className="pill board-control board-held" aria-label={`Put the ${held.id} down`} onClick={onPutDown}>
          <held.icon />
          {held.label}
          <CloseIcon />
        </button>
      )}
      <div className="board-control board-fan" ref={fan}>
        {open && (
          <div className="board-fan-list">
            {history}
            {tidyButton}
            {trayButton}
            {buttons}
          </div>
        )}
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
    </>
  )
}
