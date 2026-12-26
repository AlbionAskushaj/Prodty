import { useTypedLine } from '../lib/typed'

interface DialogueProps {
  name: string | null
  text: string
  /** Changes whenever a new line starts, so the same words can be spoken twice. */
  turn: number
  thinking: boolean
  choices?: string[]
  onChoice: (choice: string) => void
  onTyping: (typing: boolean) => void
}

/**
 * What the wizard says, shown as subtitles over the scene (his name is for screen readers), his words arriving one
 * letter at a time with a blip, as in an old game. Tap to finish the line at once.
 */
export function Dialogue({ name, text, turn, thinking, choices, onChoice, onTyping }: DialogueProps) {
  const { shown, finished, skip } = useTypedLine(text, turn, onTyping)

  return (
    <div className="dialogue-wrap">
      <div className="dialogue" onClick={skip} role="status" aria-live="polite">
        <span className="speaker">{name ?? 'The wizard'}</span>
        <p>
          {thinking ? <span className="thinking">. . .</span> : text.slice(0, shown)}
          {/* The unseen remainder keeps the lines from jumping as letters arrive. */}
          {!thinking && <span className="unseen">{text.slice(shown)}</span>}
        </p>
      </div>
      {finished && !thinking && choices && choices.length > 0 && (
        <div className="choices">
          {choices.map((choice, i) => (
            <button key={choice} type="button" className={`pill ${i === 0 ? 'solid' : ''}`} onClick={() => onChoice(choice)}>
              {choice}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
