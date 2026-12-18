import type { Box, Point } from './types'

/** Room left between neighbours, in world units. */
export const TIDY_GAP = 32

/**
 * A new top-left for each box, so none overlaps another. Read top to bottom then left to right:
 * boxes whose heights overlap share a row, a row is laid left to right, rows are stacked, each
 * with `gap` between, and the group's top-left corner stays where it was. Run on its own result
 * it changes nothing. It knows nothing of what the boxes are. With `maxWidth`, a row that would run
 * wider than that from the group's left edge carries on in another row below it. `obstacles` are boxes
 * that stay where they are: a box that would come within `gap` of one steps right, past it.
 */
export function tidy(things: { id: string; box: Box }[], gap = TIDY_GAP, maxWidth = Infinity, obstacles: Box[] = []): Record<string, Point> {
  const out: Record<string, Point> = {}
  if (things.length === 0) return out
  const left = Math.min(...things.map((t) => t.box.x))
  const top = Math.min(...things.map((t) => t.box.y))

  // Rows: a box joins the row above it while it starts before that row's lowest edge.
  const rows: { id: string; box: Box }[][] = []
  let bottom = -Infinity
  for (const t of [...things].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x || a.id.localeCompare(b.id))) {
    if (rows.length > 0 && t.box.y < bottom) {
      rows[rows.length - 1].push(t)
      bottom = Math.max(bottom, t.box.y + t.box.h)
    } else {
      rows.push([t])
      bottom = t.box.y + t.box.h
    }
  }

  let y = top
  for (const row of rows) {
    let x = left
    let tallest = 0
    for (const t of row.sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y || a.id.localeCompare(b.id))) {
      // Never a row of nothing: a box wider than the room still stands at the row's start.
      if (x > left && x + t.box.w - left > maxWidth) {
        y += tallest + gap
        x = left
        tallest = 0
      }
      const near = (at: number) => obstacles.find((o) => at < o.x + o.w + gap && o.x < at + t.box.w + gap && y < o.y + o.h + gap && o.y < y + t.box.h + gap)
      for (let hit = near(x); hit; hit = near(x)) x = hit.x + hit.w + gap
      out[t.id] = { x, y }
      x += t.box.w + gap
      tallest = Math.max(tallest, t.box.h)
    }
    y += tallest + gap
  }
  return out
}
