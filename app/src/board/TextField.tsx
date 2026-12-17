import { useLayoutEffect, useRef } from 'react'
import type { JSX, KeyboardEvent } from 'react'

interface TextFieldProps {
  value: string
  onChange(next: string): void
  placeholder?: string
  autoFocus?: boolean
  onEnter?(): void
  onBackspaceEmpty?(): void
  className?: string
  /** Ctrl or Cmd with Z undoes this field's own typing, not the board's. For a field that is not yet a thing. */
  ownUndo?: boolean
}

/**
 * A textarea that grows with what is in it, in both directions up to its parent's width. A hidden copy
 * of the words beside it sets the size, so the paper never scrolls inside a field.
 */
export function TextField({ value, onChange, placeholder, autoFocus, onEnter, onBackspaceEmpty, className, ownUndo }: TextFieldProps): JSX.Element {
  const field = useRef<HTMLTextAreaElement>(null)

  // Focused while the event that asked for it is still running, so a phone opens its keyboard.
  // The caret goes to the end, and nothing scrolls to find it: the board moves the camera instead.
  useLayoutEffect(() => {
    const el = field.current
    if (!autoFocus || !el) return
    el.focus({ preventScroll: true })
    el.setSelectionRange(el.value.length, el.value.length)
  }, [autoFocus])

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Safari ends a composition with an Enter that reports keyCode 229 and isComposing false.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'Enter' && !e.shiftKey && onEnter) {
      e.preventDefault()
      onEnter()
    } else if (e.key === 'Backspace' && value === '' && onBackspaceEmpty) {
      e.preventDefault()
      onBackspaceEmpty()
    }
  }

  return (
    <div className={`text-field${className ? ` ${className}` : ''}`} data-value={value || placeholder || ''} data-own-undo={ownUndo ? '' : undefined}>
      <textarea
        ref={field}
        rows={1}
        cols={1}
        value={value}
        placeholder={placeholder}
        spellCheck
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={keyDown}
      />
    </div>
  )
}
