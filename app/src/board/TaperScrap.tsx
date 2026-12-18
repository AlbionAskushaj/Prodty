import { memo, useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { createPortal } from 'react-dom'
import { useTypedLine } from '../lib/typed'

interface TaperScrapProps {
  wizardName: string | null
  speech: { text: string; turn: number; choices?: string[] }
  thinking: boolean
  /** A passing line from the board, said in his place for a few seconds. */
  notice: string | null
  /** Beside him on the paper, or at a fixed size just above his line. */
  place: 'world' | 'line'
  side: 'left' | 'right'
  /** Where it goes on the paper. Until there is one, it shows above his line. */
  slot: HTMLDivElement | null
  onChoice(choice: string): void
  /** Pressing the scrap above his line flies to him. */
  onGo(): void
}

/** How long his words stay, then how long they take to fade. */
const STAY_MS = 8000
const STAY_PER_LETTER_MS = 60
const FADE_MS = 600

/**
 * His words on a scrap of paper. Only words said while the board is open show here; what he said at
 * the camp stays there. They fade after a while, unless they ask something, and a passing line from the
 * board covers them for its time.
 */
export const TaperScrap = memo(function TaperScrap({ wizardName, speech, thinking, notice, place, side, slot, onChoice, onGo }: TaperScrapProps): JSX.Element | null {
  const opened = useRef(speech.turn)
  // The turn whose words have begun to fade, and the turn whose words are gone.
  const [fading, setFading] = useState<number | null>(null)
  const [gone, setGone] = useState<number | null>(null)
  const asks = !!speech.choices && speech.choices.length > 0
  const current = speech.turn !== opened.current && gone !== speech.turn && !!speech.text
  const { shown, finished } = useTypedLine(current ? speech.text : '', speech.turn)

  // New words start the time again. Words that ask something stay until they are answered.
  useEffect(() => {
    if (speech.turn === opened.current || asks) return
    const stay = STAY_MS + STAY_PER_LETTER_MS * speech.text.length
    const fade = window.setTimeout(() => setFading(speech.turn), stay)
    const end = window.setTimeout(() => setGone(speech.turn), stay + FADE_MS)
    return () => {
      clearTimeout(fade)
      clearTimeout(end)
    }
  }, [speech.turn, speech.text, asks])

  // A passing line puts away words that ask nothing; words that ask come back when it has passed.
  useEffect(() => {
    if (notice && !asks) setGone(speech.turn)
  }, [notice, asks, speech.turn])

  let say: JSX.Element | null = null
  if (notice) {
    say = (
      <span className="board-notice" role="status">
        {notice}
      </span>
    )
  } else if (thinking) {
    say = (
      <span className="taper-words" role="status">
        <span className="thinking">. . .</span>
      </span>
    )
  } else if (current) {
    say = (
      <span className="taper-words" role="status" aria-live="polite">
        {speech.text.slice(0, shown)}
        {/* The unseen remainder keeps the lines from jumping as letters arrive. */}
        <span className="unseen">{speech.text.slice(shown)}</span>
      </span>
    )
  }
  if (!say) return null

  const choices = !notice && !thinking && current && finished && asks ? speech.choices : undefined
  const onPaper = place === 'world' && !!slot
  const paper = (
    <div className={`taper-scrap ${onPaper ? side : 'fixed'}${fading === speech.turn && !notice && !thinking ? ' fading' : ''}`}>
      {onPaper ? (
        say
      ) : (
        <button type="button" className="taper-go" aria-label={`Go to ${wizardName ?? 'the wizard'}`} onClick={onGo}>
          {say}
        </button>
      )}
      {choices && (
        <div className="taper-choices">
          {choices.map((choice, i) => (
            <button key={choice} type="button" className={`pill ${i === 0 ? 'solid' : ''}`} onClick={() => onChoice(choice)}>
              {choice}
            </button>
          ))}
        </div>
      )}
    </div>
  )
  return onPaper ? createPortal(paper, slot) : paper
})
