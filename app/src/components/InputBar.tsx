import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LogFrame, PasteIcon, WaxSeal } from './Icons'

interface InputBarProps {
  placeholder: string
  disabled: boolean
  onSend: (text: string) => void
  /** Words sent before that he never took in: put back once the box is free, never sent by itself. */
  returned?: { id: string; text: string }
  /** The returned words have been sent on, or cleared away. */
  onReturnedGone?: (id: string) => void
}

/** The one place anything goes in: a task, a thought, or a pasted block. */
export function InputBar({ placeholder, disabled, onSend, returned, onReturnedGone }: InputBarProps) {
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const [canPaste, setCanPaste] = useState(() => typeof navigator.clipboard?.readText === 'function')

  // The log is drawn at the bar's real size, so it can grow taller or wider without its ends distorting.
  const bar = useRef<HTMLFormElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const measure = () => setSize({ width: el.offsetWidth, height: el.offsetHeight })
    measure()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  function resize() {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    // scrollHeight leaves the borders out, and the height set here includes them.
    el.style.height = `${Math.min(el.scrollHeight + el.offsetHeight - el.clientHeight, 132)}px`
    // Past the tallest height it scrolls: keep the line being written in view.
    if (el.selectionEnd === el.value.length) el.scrollTop = el.scrollHeight
  }

  // Which returned words the box holds, so that sending or clearing it lets go of them.
  const holds = useRef<string | null>(null)
  useEffect(() => {
    if (!returned || text || holds.current === returned.id) return
    holds.current = returned.id
    setText(returned.text)
    requestAnimationFrame(resize)
  }, [returned, text])
  function letGo() {
    if (holds.current) onReturnedGone?.(holds.current)
    holds.current = null
  }

  function send() {
    const value = text.trim()
    if (!value || disabled) return
    onSend(value)
    letGo()
    setText('')
    requestAnimationFrame(resize)
  }

  async function paste() {
    try {
      const clip = await navigator.clipboard.readText()
      if (clip) {
        setText((current) => (current ? `${current}\n${clip}` : clip))
        requestAnimationFrame(resize)
        field.current?.focus()
      }
    } catch {
      // Reading the clipboard is refused here, so stop offering it. Pasting with the keyboard still works.
      setCanPaste(false)
    }
  }

  return (
    <form
      ref={bar}
      className={`input-bar ${disabled ? 'busy' : ''}`}
      aria-busy={disabled}
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      {size.width > 0 && <LogFrame width={size.width} height={size.height} />}
      {canPaste && (
        <button type="button" className="paste" onClick={paste} aria-label="Paste">
          <PasteIcon />
        </button>
      )}
      <textarea
        ref={field}
        rows={1}
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => {
          setText(event.target.value)
          if (!event.target.value) letGo()
          resize()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            send()
          }
        }}
      />
      <button type="submit" className="send" disabled={disabled || !text.trim()} aria-label="Send">
        <WaxSeal />
      </button>
    </form>
  )
}
