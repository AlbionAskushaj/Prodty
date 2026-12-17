import { useEffect, useRef, useState } from 'react'
import type { Task } from '../state/types'
import { TickIcon } from './icons'

interface LeafButtonProps {
  task: Task
  wide: boolean
  onDone: (taskId: string) => void
  onDrop: (taskId: string) => void
}

/** The leaf's own button: its name on a wide screen, a tick on a phone. It opens Done, Let it go and Not yet. */
export function LeafButton({ task, wide, onDone, onDrop }: LeafButtonProps) {
  const [open, setOpen] = useState(false)
  const holder = useRef<HTMLSpanElement>(null)
  const closed = task.status !== 'open'
  const word = task.status === 'done' ? 'Finished' : task.status === 'dropped' ? 'Let go' : null

  // A tap anywhere else, or Escape, puts the menu away.
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!holder.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const choose = (then: () => void) => {
    setOpen(false)
    then()
  }

  return (
    <span className="board-leaf" ref={holder}>
      {wide ? (
        <button
          type="button"
          className={`pill board-leaf-name ${closed ? 'closed' : ''}`}
          data-task={task.id}
          disabled={closed}
          aria-expanded={closed ? undefined : open}
          onClick={() => setOpen(!open)}
        >
          {word ?? (
            <>
              {task.title}
              <span className="board-caret" aria-hidden="true">▾</span>
            </>
          )}
        </button>
      ) : (
        <button
          type="button"
          className={`icon-button board-round ${closed ? 'closed' : ''}`}
          data-task={task.id}
          disabled={closed}
          aria-expanded={closed ? undefined : open}
          aria-label={word ?? `${task.title}: done, let it go or not yet`}
          onClick={() => setOpen(!open)}
        >
          <TickIcon />
        </button>
      )}
      {open && !closed && (
        <span className="board-menu" role="group" aria-label={task.title}>
          {!wide && <span className="board-menu-title">{task.title}</span>}
          {task.due && <span className="board-menu-due">By {task.due}</span>}
          <button type="button" className="pill solid" onClick={() => choose(() => onDone(task.id))}>
            Done
          </button>
          <button type="button" className="pill" onClick={() => choose(() => onDrop(task.id))}>
            Let it go
          </button>
          <button type="button" className="pill ghost" onClick={() => setOpen(false)}>
            Not yet
          </button>
        </span>
      )}
    </span>
  )
}
