import { useEffect, useRef, useState } from 'react'
import type { Task } from '../state/types'
import { useBoardRef } from './context'
import { FallIcon, TickIcon } from './icons'

interface LeafButtonProps {
  task: Task
  wide: boolean
  /** Resolves once the ember has landed. */
  onDone: (taskId: string) => void | Promise<void>
  onDrop: (taskId: string) => void
}

/**
 * The leaf's own button: its name on a wide screen, a tick on a phone. It opens Done, Let it go and Not yet.
 * Done brings Taper into view first, so the ember flies from here to his lantern; when it lands, a blossom.
 */
export function LeafButton({ task, wide, onDone, onDrop }: LeafButtonProps) {
  const board = useBoardRef()
  const [open, setOpen] = useState(false)
  // From Done until the ember lands.
  const [finishing, setFinishing] = useState(false)
  const alive = useRef(true)
  const holder = useRef<HTMLSpanElement>(null)
  const closed = task.status !== 'open' || finishing
  const word = task.status === 'done' ? 'Finished' : task.status === 'dropped' ? 'Let go' : null
  const blossom = task.status === 'done' && !finishing ? <img className="board-blossom" src="art/blossom.webp" alt="" draggable={false} /> : null

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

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
  const done = async () => {
    setFinishing(true)
    try {
      await board.current.taper.comeIntoView()
      // Even when Back was pressed while he walked over: the leaf is finished, and its ember flies at the tree.
      await onDone(task.id)
    } finally {
      if (alive.current) setFinishing(false)
    }
  }

  return (
    <span className="board-leaf" ref={holder}>
      {wide ? (
        <button
          type="button"
          className={`pill board-leaf-name ${closed ? 'closed' : ''}${blossom ? ' bloomed' : ''}`}
          data-task={task.id}
          disabled={closed}
          aria-expanded={closed ? undefined : open}
          onClick={() => setOpen(!open)}
        >
          {word ? (
            <>
              {blossom}
              {word}
            </>
          ) : (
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
          {blossom ?? (task.status === 'dropped' ? <FallIcon /> : <TickIcon />)}
        </button>
      )}
      {open && !closed && (
        <span className="board-menu" role="group" aria-label={task.title}>
          {!wide && <span className="board-menu-title">{task.title}</span>}
          {task.due && <span className="board-menu-due">By {task.due}</span>}
          <button type="button" className="pill solid" onClick={() => choose(() => void done())}>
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
