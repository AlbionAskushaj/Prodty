import { memo, useMemo } from 'react'
import type { Camera } from './camera'
import { CELL, viewBox } from './geometry'
import { cellsIn, terrainCell } from './terrain'
import { FIRST_SHEET } from './types'
import type { Box } from './types'

// Where the sheet was folded: through the middle of the first sheet, so the creases never move as it grows.
const FOLD_X = FIRST_SHEET.x + FIRST_SHEET.w / 2
const FOLD_Y = FIRST_SHEET.y + FIRST_SHEET.h / 2
// Places a cup was once set down, away from where the notes begin. The seed picks one.
const TEA_RINGS = [{ x: -1050, y: 820 }, { x: 1650, y: -1000 }, { x: -1150, y: -980 }, { x: 1900, y: 950 }]

function overlap(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.w, b.x + b.w) - x
  const h = Math.min(a.y + a.h, b.y + b.h) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

/** One cell of the inked map. It depends only on the seed and where it is, so it is drawn once. */
const Cell = memo(function Cell({ seed, cx, cy, left, top }: { seed: number; cx: number; cy: number; left: number; top: number }) {
  const land = useMemo(() => terrainCell(seed, cx, cy), [seed, cx, cy])
  return (
    <svg
      className="board-cell"
      style={{ left, top }}
      width={CELL}
      height={CELL}
      viewBox={`${cx * CELL} ${cy * CELL} ${CELL} ${CELL}`}
      fill="none"
      stroke="#3a2a1c"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {land.shore && <path d={land.shore} fill="#9fb0ac" strokeWidth="4" />}
      {land.waves && <path d={land.waves} opacity="0.8" />}
      {land.rivers && (
        <>
          <path d={land.rivers} strokeWidth="15" />
          <path d={land.rivers} stroke="#bcc3b0" strokeWidth="9" />
        </>
      )}
      {land.trails && <path d={land.trails} strokeWidth="4" strokeDasharray="4 16" />}
      {land.peaks && <path d={land.peaks} fill="#e6cf9b" />}
      {land.trees && <path d={land.trees} fill="#d9c48d" />}
    </svg>
  )
})

/**
 * The paper: aged parchment with its grain, stains, ruled border, creases and a tea ring, and the
 * faint land inked on it. Only the cells near the screen are drawn.
 */
export function Sheet({ sheet, seed, view }: { sheet: Box; seed: number; view: { cam: Camera; w: number; h: number } }) {
  const near = overlap(viewBox(view.cam, view, 0.5), sheet)
  const cells = near ? cellsIn(near) : []
  const tea = TEA_RINGS[Math.abs(seed) % TEA_RINGS.length]
  const box = { left: sheet.x, top: sheet.y, width: sheet.w, height: sheet.h }

  return (
    <>
      <div className="board-sheet" style={box} />
      <div className="board-land" style={box} aria-hidden="true">
        {cells.map(({ cx, cy }) => (
          <Cell key={`${cx},${cy}`} seed={seed} cx={cx} cy={cy} left={cx * CELL - sheet.x} top={cy * CELL - sheet.y} />
        ))}
        <i className="board-crease down" style={{ left: FOLD_X - sheet.x }} />
        <i className="board-crease across" style={{ top: FOLD_Y - sheet.y }} />
        <svg className="board-tea" style={{ left: tea.x - sheet.x - 90, top: tea.y - sheet.y - 90 }} width="180" height="180" viewBox="-90 -90 180 180">
          <circle r="74" fill="none" stroke="#7a4a1c" strokeWidth="9" strokeDasharray="330 40" opacity="0.7" transform="rotate(37)" />
        </svg>
      </div>
      <div className="board-edge" style={box} aria-hidden="true" />
    </>
  )
}
