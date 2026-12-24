/**
 * With only a few things on a tree, each board takes the large sheet where it hangs, so long as that
 * covers nothing. Nothing moves: a board with no room for it keeps the sheet it was given.
 */
import type { Task } from '../state/types'
import { crosses, layout, solid } from './layout'
import type { Box, Hung, Scene, Size } from './types'

/** How far down a wide scene a board may reach, above the plants at the front. */
const FLOOR: Record<Size, number> = { wide: 770 / 900, phone: 1 }
const GAP = 4

const meets = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

/** Small steps a knot that has no saved place may take to make room, nearest first. */
const STEPS: [number, number][] = [0, 14, -14, 28, -28, 44, -44, 62, -62]
  .flatMap((dx) => [0, 14, -14, 30, 48, -30, 68].map((dy): [number, number] => [dx, dy]))
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
/** The longest a rope may be, as in layout. */
const ROPE: Record<Size, number> = { wide: 150, phone: 120 }

export function grow(hung: Hung[], tasks: Task[], scene: Scene, size: Size, wants: (id: string) => boolean): Hung[] {
  const out = [...hung]
  for (let i = 0; i < out.length; i++) {
    const was = out[i]
    const task = tasks.find((t) => t.id === was.id)
    if (was.big || !task || !wants(was.id)) continue
    // The large sheet this one would be given, asked of a tree with nothing else on it.
    const large = layout([{ ...task, spots: undefined, tied: undefined }], scene, size, () => true).hung[0]
    if (!large?.big) continue
    // One that has a saved place, or is tied to another or has one tied to it, stays just where it is.
    const fixed = task.spots?.[size] || !was.bough || out.some((o) => o.under === was.id)
    for (const [dx, dy] of fixed ? [[0, 0]] : STEPS) {
      const next: Hung = { ...was, x: was.x + dx, y: was.y + dy, w: large.w, h: large.h, sheet: large.sheet, big: true }
      if ((dx || dy) && (next.y < next.bough!.y || Math.hypot(next.x - next.bough!.x, next.y - next.bough!.y) > ROPE[size])) continue
      const box = solid(next, size)
      const inside = box.x >= 0 && box.y >= 0 && box.x + box.w <= scene.w && box.y + box.h <= scene.h * FLOOR[size]
      const clear =
        inside &&
        !scene.keepClear.some((k) => meets(box, k, 0) || (!!next.bough && crosses(next.bough, next, k))) &&
        out.every((o) => {
          if (o === was) return true
          const other = solid(o, size)
          return !meets(box, other, GAP) && !(o.bough && crosses(o.bough, o, box)) && !(next.bough && crosses(next.bough, next, other))
        })
      if (!clear) continue
      out[i] = next
      break
    }
  }
  return out
}
