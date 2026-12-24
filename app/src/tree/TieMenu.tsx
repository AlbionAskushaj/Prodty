/**
 * The keyboard's way to tie boards: the menu key or Shift+F10 on a board offers to tie it, or to hang it by
 * itself. What it may be tied to is chosen from a parchment list like the others.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Task } from '../state/types'
import { ParchmentList } from './Hollow'
import type { Light, Size } from './types'

interface TieMenuProps {
  task: Task
  /** Where the board is, in window pixels. */
  from: DOMRect
  /** The boards it may be tied beneath. */
  hosts: Task[]
  /** It is tied now, so it can be hung by itself. */
  tied: boolean
  size: Size
  light: Light
  onTie: (host: string) => void
  onAlone: () => void
  onClose: () => void
}

export function TieMenu({ task, from, hosts, tied, size, light, onTie, onAlone, onClose }: TieMenuProps) {
  const [choosing, setChoosing] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (choosing) return
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) close.current()
    }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [choosing])

  if (choosing) return <ParchmentList title="Tie to…" tasks={hosts} size={size} light={light} onOpen={onTie} onClose={onClose} pick />

  const items = [
    ...(hosts.length ? [{ key: 'tie', words: 'Tie to…', go: () => setChoosing(true) }] : []),
    ...(tied ? [{ key: 'alone', words: 'Hang by itself', go: onAlone }] : []),
  ]
  const step = (by: number) => {
    const all = [...(menu.current?.querySelectorAll('button') ?? [])]
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    all[(at + by + all.length) % all.length]?.focus()
  }

  return createPortal(
    <div
      ref={menu}
      className="tie-menu"
      role="menu"
      aria-label={task.title}
      style={{ left: Math.max(8, Math.min(window.innerWidth - 248, from.left + from.width / 2 - 120)), top: Math.max(8, Math.min(window.innerHeight - 260, from.top + 30)) }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault()
          onClose()
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          step(e.key === 'ArrowDown' ? 1 : -1)
        }
      }}
    >
      {items.map((item) => (
        <button key={item.key} type="button" role="menuitem" onClick={item.go}>
          {item.words}
        </button>
      ))}
    </div>,
    document.body,
  )
}
