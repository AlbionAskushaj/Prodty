interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

const MARGIN = 6

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/** How far a name tag moves, in pixels: aside, or lower on its rope, the least that covers no writing. */
export function nudge(tag: Rect, writing: Rect[], screen: number): { x: number; y: number } {
  const wide = tag.right - tag.left
  const tall = tag.bottom - tag.top
  // Kept on the screen whatever else it does.
  const inside = (x: number) => Math.max(MARGIN - tag.left, Math.min(screen - MARGIN - tag.right, x))
  const tries = [[0, 0], [-0.3, 0], [0.3, 0], [-0.55, 0], [0.55, 0], [0, 0.7], [0, 1.3], [-0.55, 0.7], [0.55, 0.7], [-0.9, 0], [0.9, 0], [0, -0.8]]
  let best = { x: inside(0), y: 0 }
  let least = Infinity
  for (const [across, down] of tries) {
    const x = inside(across * wide)
    const y = down * tall
    const moved = { left: tag.left + x, right: tag.right + x, top: tag.top + y, bottom: tag.bottom + y }
    const hides = writing.reduce((all, other) => all + overlap(moved, other), 0)
    if (hides < least) [best, least] = [{ x, y }, hides]
    if (!hides) break
  }
  return best
}
