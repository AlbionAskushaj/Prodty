/** Where a note goes, from the measured places of the real things on the page. Everything is in screen pixels. */
export interface Rect {
  left: number
  top: number
  width: number
  height: number
}
export interface Spot {
  x: number
  y: number
}
export interface Fit {
  /** `top` is where the visible screen begins, which a phone's keyboard can move. */
  view: { width: number; height: number; top: number }
  note: { width: number; height: number }
  /** The snail rides `dx` along the note's top edge, its foot `sink` below it. */
  snail: { width: number; height: number; dx: number; sink: number }
}

const EDGE = 8
const STEP = 12
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))
/** How far the snail stands above the note. */
const rise = (fit: Fit) => fit.snail.height - fit.snail.sink

export function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

/** Above the letter and below the top of the screen, or nowhere. */
export function aboveLetter(fit: Fit, sheet: Rect): Spot | null {
  const x = Math.round(clamp(sheet.left + 10, EDGE, fit.view.width - fit.note.width - EDGE))
  const y = Math.round(sheet.top - fit.note.height - 6)
  return y - rise(fit) >= fit.view.top + 4 ? { x, y } : null
}

export function besideLetter(fit: Fit, sheet: Rect): Spot | null {
  const x = Math.round(sheet.left + sheet.width + 24)
  if (x + fit.note.width > fit.view.width - EDGE) return aboveLetter(fit, sheet)
  const y = Math.round(sheet.top + sheet.height - fit.note.height - 40)
  return y - rise(fit) >= fit.view.top + 4 ? { x, y } : aboveLetter(fit, sheet)
}

/**
 * The spot nearest the wanted one that is on the screen and clear of everything in `hard`, covering as little of
 * the `soft` things as there is room for. Null when there is nowhere.
 */
export function search(fit: Fit, want: Spot, hard: Rect[], soft: { rect: Rect; weight: number }[]): Spot | null {
  const { view, note, snail } = fit
  const lo = { x: EDGE, y: view.top + rise(fit) + 4 }
  const hi = { x: view.width - note.width - EDGE, y: view.top + view.height - note.height - EDGE }
  if (hi.x < lo.x || hi.y < lo.y) return null
  const first = { x: Math.round(clamp(want.x, lo.x, hi.x)), y: Math.round(clamp(want.y, lo.y, hi.y)) }
  const along = (from: number, a: number, b: number) => {
    const all = [from, b]
    for (let v = a; v < b; v += STEP) all.push(v)
    return all
  }
  let best: Spot | null = null
  let cost = Infinity
  for (const y of along(first.y, lo.y, hi.y)) {
    for (const x of along(first.x, lo.x, hi.x)) {
      const far = Math.hypot(x - first.x, y - first.y)
      if (far >= cost) continue
      const parts = [
        { left: x, top: y, width: note.width, height: note.height },
        { left: x + snail.dx, top: y - rise(fit), width: snail.width, height: snail.height },
      ]
      const under = (r: Rect) => overlap(parts[0], r) + overlap(parts[1], r)
      if (hard.some((r) => under(r) > 0)) continue
      const c = soft.reduce((sum, s) => sum + under(s.rect) * s.weight, far)
      if (c < cost) {
        cost = c
        best = { x: Math.round(x), y: Math.round(y) }
      }
    }
  }
  return best
}
