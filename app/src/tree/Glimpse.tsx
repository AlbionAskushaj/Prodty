/**
 * The small true look at a board's contents, drawn in ink on its parchment. Only what the peek holds is
 * drawn, and only what fits whole: the rest is left out, and a shortened list says so.
 */
import type { ReactNode } from 'react'
import type { Peek } from './types'

export const INK = '#2a160b'
const TICK_GREEN = '#2f6a3a'
/** The room a row of dots takes under a list. */
const MORE_HIGH = 8
/** Up to this many on a tree, every board asks for the large sheet. */
export const FEW = 7

/** How many lines `text` takes in `width`, for letters `size` high. An estimate, a little on the generous side. */
export function wrapLines(text: string, width: number, size: number): number {
  const most = Math.max(1, Math.floor(width / (size * 0.44)))
  let lines = 1
  let used = 0
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const need = used ? used + 1 + word.length : word.length
    if (need <= most) used = need
    else {
      if (used) lines++
      lines += Math.ceil(word.length / most) - 1
      used = word.length % most || most
    }
  }
  return lines
}

/** A board with a good deal on it gets a long sheet. */
export function isBigPeek(peek: Peek | null): boolean {
  if (!peek) return false
  if (peek.kind === 'list') return peek.items.length >= 3
  if (peek.kind === 'cards') return peek.words.length >= 3
  return peek.kind === 'picture'
}

/** The size a board has had, while what is on it is the same (`own`); ticking a line does not change that. */
export interface Had { own: string; big: boolean }
export const ownContent = (title: string, due: string | undefined, peek: Peek | null): string =>
  JSON.stringify([title, due, peek], (key, value: unknown) => (key === 'done' ? undefined : value))
export const heldBig = (had: Had | undefined, own: string, wanted: boolean): boolean => (had && had.own === own ? had.big : wanted)

export function progressOf(summary: { done: number; total: number } | null, peek: Peek | null): { done: number; total: number } | null {
  if (summary && summary.total > 0) return { done: summary.done, total: summary.total }
  if (peek?.kind === 'list' && peek.items.length) return { done: peek.items.filter((i) => i.done).length, total: peek.items.length }
  return null
}

/** How many lines of a list fit whole in `height`, and whether dots are needed for the rest. */
export function listFit(count: number, height: number, row: number): { shown: number; more: boolean } {
  if (count * row <= height) return { shown: count, more: false }
  const shown = Math.max(0, Math.min(count - 1, Math.floor((height - MORE_HIGH) / row)))
  return { shown, more: shown > 0 }
}

/** The same for a row of boxes: the dots take the place of one. */
export function boxFit(count: number, width: number, cell: number): { shown: number; more: boolean } {
  const fit = Math.floor(width / cell)
  if (count <= fit) return { shown: count, more: false }
  const shown = Math.max(0, fit - 1)
  return { shown, more: shown > 0 }
}

/** An inked box, a little crooked, ticked when done. */
export function TickBox({ x, y, s, done }: { x: number; y: number; s: number; done: boolean }) {
  return (
    <>
      <path d={`M${x} ${y + 0.6}l${s} -.8 .5 ${s} -${s} .6z`} fill="#fff3d0" />
      {done && (
        <path d={`M${x + s * 0.18} ${y + s * 0.5}q${s * 0.2} ${s * 0.2} ${s * 0.28} ${s * 0.36}q${s * 0.25} -${s * 0.7} ${s * 0.78} -${s * 1.05}`} stroke={TICK_GREEN} strokeWidth={Math.max(2, s * 0.2)} />
      )}
    </>
  )
}

/** One line of handwriting too small to read. */
function Scribble({ x, y, w, i = 0 }: { x: number; y: number; w: number; i?: number }) {
  return <path d={`M${x} ${y}q${w * 0.25} ${-1 - (i % 2)} ${w * 0.5} -.2t${w * 0.5} ${((i % 3) - 1) * 0.7}`} opacity={0.82} />
}

function Ink({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} fill="none" stroke={INK} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

/** Three dots by hand: there is more than is drawn here. */
const Dots = ({ x, y }: { x: number; y: number }) => (
  <path className="glimpse-more" d={`M${x} ${y}h.3M${x + 4.6} ${y - 0.7}h.3M${x + 9.1} ${y + 0.2}h.3`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
)

const clip = (text: string, most: number) => (text.length > most ? `${text.slice(0, Math.max(1, most - 1)).trimEnd()}…` : text)

/** Whether every card's words can be written on it whole. */
export function cardsFit(cards: string[], width: number, size: number): boolean {
  const card = (width / cards.length) * (cards.length === 1 ? 0.9 : 1.66)
  return cards.every((word) => word.length <= Math.floor(card / (size * 0.45)))
}

/** Words on little cards, strung together. Without `words` the cards are too small to read. */
export function CardsPicture({ cards, w, h, words, size }: { cards: string[]; w: number; h: number; words: boolean; size: number }) {
  const m = cards.length
  const at = cards.map((_, i) => [w * (m === 1 ? 0.5 : (i + 0.5) / m), h * (m === 1 ? 0.5 : i % 2 ? 0.68 : 0.31)])
  const cw = (w / m) * (words ? (m === 1 ? 0.9 : 1.66) : 0.86)
  const ch = words ? size * 1.9 : h * 0.42
  return (
    <Ink w={w} h={h}>
      {at.map(([x, y], i) => i > 0 && <path key={`s${i}`} d={`M${at[i - 1][0]} ${at[i - 1][1]}Q${(x + at[i - 1][0]) / 2} ${(y + at[i - 1][1]) / 2 + h * 0.16} ${x} ${y}`} stroke="#7a4b22" />)}
      {at.map(([px, y], i) => {
        const x = Math.max(1, Math.min(w - cw - 1, px - cw / 2))
        return (
          <g key={i} transform={`rotate(${[-3, 2, -2, 3, -1][i % 5]} ${px} ${y})`}>
            <path d={`M${x} ${y - ch / 2}l${cw} 1 -1 ${ch} -${cw - 1} -1z`} fill="#fff3d2" strokeWidth={1.2} />
            {words ? (
              <text x={x + cw / 2} y={y + size * 0.34} fontSize={size} textAnchor="middle" fill={INK} stroke="none">
                {clip(cards[i], Math.floor(cw / (size * 0.45)))}
              </text>
            ) : (
              <Scribble x={x + cw * 0.16} y={y + 2} w={cw * 0.62} i={i} />
            )}
          </g>
        )
      })}
    </Ink>
  )
}

export function InkPicture({ peek, w, h }: { peek: Extract<Peek, { kind: 'ink' }>; w: number; h: number }) {
  return (
    <svg viewBox={`-3 -3 ${peek.w + 6} ${peek.h + 6}`} width={w} height={h} fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {peek.lines.map((line, i) => (
        <polyline key={i} points={line.length === 2 ? `${line[0]},${line[1]} ${line[0] + 0.1},${line[1]}` : line.join(' ')} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  )
}

interface GlimpseProps {
  peek: Peek
  /** Room to draw in, in scene units. Nothing drawn goes past it. */
  width: number
  height: number
  big: boolean
  /** Whether there is width enough to write the words themselves. */
  readable: boolean
  /** The height of a written line that can be read at this scale. */
  row: number
}

export function Glimpse({ peek, width: W, height: H, big, readable, row }: GlimpseProps) {
  if (peek.kind === 'list') {
    const all = peek.items
    const lines = big && readable ? listFit(all.length, H, row) : { shown: 0, more: false }
    if (lines.shown) {
      const s = Math.min(row * 0.66, 11)
      return (
        <span className="glimpse-list" style={{ width: W, fontSize: row * 0.88 }}>
          {all.slice(0, lines.shown).map((q) => (
            <span key={q.id} className="glimpse-line" style={{ height: row, lineHeight: `${row}px` }}>
              <Ink w={s + 5} h={row}>
                <TickBox x={1.5} y={(row - s) / 2} s={s} done={q.done} />
              </Ink>
              <span>{q.text}</span>
            </span>
          ))}
          {lines.more && (
            <Ink w={W} h={MORE_HIGH}>
              <Dots x={3} y={MORE_HIGH / 2} />
            </Ink>
          )}
        </span>
      )
    }
    // A row of boxes, one for each line.
    if (H < 10) return null
    const cell = Math.min(16, Math.max(11, W / all.length))
    const s = Math.min(11, cell * 0.72, H - 3)
    const boxes = boxFit(all.length, W - 2, cell)
    if (!boxes.shown) return null
    const high = Math.min(H, 15)
    const wide = boxes.shown * cell + (boxes.more ? 15 : 0)
    return (
      <Ink w={wide} h={high}>
        {all.slice(0, boxes.shown).map((q, i) => (
          <TickBox key={q.id} x={i * cell + (cell - s) / 2} y={(high - s) / 2} s={s} done={q.done} />
        ))}
        {boxes.more && <Dots x={boxes.shown * cell + 2} y={(high + s) / 2 - 1} />}
      </Ink>
    )
  }
  if (peek.kind === 'picture') {
    const high = Math.min(H - 8, W * 0.55)
    if (high < 16) return null
    const room = W * 0.46
    // A caption is written only if the whole of it can be.
    const caption = peek.words && wrapLines(peek.words, room, 11) * 13 <= high ? peek.words : null
    return (
      <span className="glimpse-photo" style={{ height: high + 8 }}>
        <img className="paper-photo" src={peek.thumb} alt="" draggable={false} style={{ width: caption ? W * 0.44 : Math.min(W * 0.78, high * 1.5), height: high }} />
        {caption && (
          <span className="glimpse-caption" style={{ width: room }}>
            {caption}
          </span>
        )}
      </span>
    )
  }
  if (peek.kind === 'cards') return H < 20 ? null : <CardsPicture cards={peek.words} w={W * 0.94} h={Math.min(H, big ? 56 : 30)} words={big && readable && H >= 34 && cardsFit(peek.words, W * 0.94, 10.2)} size={10.2} />
  if (peek.kind === 'ink') return H < 16 ? null : <InkPicture peek={peek} w={W * 0.8} h={Math.min(H, 56)} />
  if (big && readable && H >= row) {
    return (
      <span className="glimpse-words" style={{ width: W, fontSize: row * 0.86, lineHeight: `${row}px`, WebkitLineClamp: Math.floor(H / row) }}>
        {peek.text}
      </span>
    )
  }
  // Writing too small to read: a line or two of it.
  if (H < 9) return null
  const lines = H >= 24 && peek.text.length > 26 ? 2 : 1
  const high = Math.min(H, lines * 13)
  return (
    <Ink w={W * 0.78} h={high}>
      {Array.from({ length: lines }, (_, i) => (
        <Scribble key={i} x={3} y={(high * (i + 0.66)) / lines} w={W * (i === lines - 1 ? Math.max(0.24, Math.min(0.68, peek.text.length / (lines * 34))) : 0.68)} i={peek.text.length + i} />
      ))}
    </Ink>
  )
}
