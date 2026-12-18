import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { createPortal } from 'react-dom'
import { useTypedLine } from '../lib/typed'
import { noticePutsAway } from './scrapWords'
import type { Showing } from './scrapWords'
import type { ScrapSide } from './useTaper'

interface TaperScrapProps {
  wizardName: string | null
  speech: { text: string; turn: number; choices?: string[] }
  thinking: boolean
  /** A passing line from the board, said in his place for a few seconds. */
  notice: string | null
  /** Beside him on the paper, or at a fixed size just above his line. */
  place: 'world' | 'line'
  side: ScrapSide
  /** Its size on the paper, so he can keep it off the person's things. */
  onSize(size: { w: number; h: number }): void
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
 * board covers them for its time. Words that arrive meanwhile wait for it to pass.
 */
export const TaperScrap = memo(function TaperScrap({ wizardName, speech, thinking, notice, place, side, onSize, slot, onChoice, onGo }: TaperScrapProps): JSX.Element | null {
  const opened = useRef(speech.turn)
  // The turn whose words have begun to fade, and the turn whose words are gone.
  const [fading, setFading] = useState<number | null>(null)
  const [gone, setGone] = useState<number | null>(null)
  const asks = !!speech.choices && speech.choices.length > 0
  const current = speech.turn !== opened.current && gone !== speech.turn && !!speech.text
  const { shown, finished } = useTypedLine(current ? speech.text : '', speech.turn)

  // New words start the time again, or the end of a notice does. Words that ask something stay until they are answered.
  const noticing = !!notice
  useEffect(() => {
    if (speech.turn === opened.current || asks || noticing) return
    const stay = STAY_MS + STAY_PER_LETTER_MS * speech.text.length
    const fade = window.setTimeout(() => setFading(speech.turn), stay)
    const end = window.setTimeout(() => setGone(speech.turn), stay + FADE_MS)
    return () => {
      clearTimeout(fade)
      clearTimeout(end)
    }
  }, [speech.turn, speech.text, asks, noticing])

  // A passing line puts away the words showing as it began, if they ask nothing. Words that ask, and
  // words that arrive during it, show when it has passed.
  const showing = useRef<Showing | null>(null)
  useLayoutEffect(() => {
    if (!notice) showing.current = current && !thinking ? { turn: speech.turn, asks } : null
  })
  const before = useRef<string | null>(null)
  useEffect(() => {
    const away = noticePutsAway(before.current, notice, showing.current)
    before.current = notice
    if (away !== null) setGone(away)
  }, [notice])

  // Measured on the paper only: above his line it is drawn at another size.
  const measure = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return
      const watch = new ResizeObserver(() => onSize({ w: el.offsetWidth, h: el.offsetHeight }))
      watch.observe(el)
      return () => watch.disconnect()
    },
    [onSize],
  )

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
    <div ref={onPaper ? measure : undefined} className={`taper-scrap ${onPaper ? side : 'fixed'}${fading === speech.turn && !notice && !thinking ? ' fading' : ''}`}>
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
