import type { Animal, Neighbour } from '../state/neighbours'
import type { Task } from '../state/types'
import type { Camera } from './light'

/** The rules of who is seen in the valley and what their tags say, apart from how they are drawn. */

/** Milliseconds between one arrival and the next, when several things were finished at once. */
export const APART = 700

/** Finished tasks the valley may already know about: not those whose ember is still flying, nor those about to arrive. */
export function settled(tasks: Task[], embersInFlight: number, arrived: string[]): Set<string> {
  const done = tasks.filter((t) => t.status === 'done').sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
  const coming = new Set(arrived)
  return new Set(
    done
      .slice(Math.max(embersInFlight, 0))
      .filter((t) => !coming.has(t.id))
      .map((t) => t.id),
  )
}

/** Put new arrivals at the back of the line, each once, in the order their embers landed. */
export function lineUp(waiting: string[], arrived: string[], came: ReadonlySet<string>): string[] {
  return [...new Set([...waiting, ...arrived])].filter((id) => !came.has(id))
}

/** "3 December", by the person's own clock. */
export function dayOf(iso: string | undefined, timeZone?: string): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return ''
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone }).format(new Date(iso))
}

export interface Line {
  id: string
  title: string
  day: string
}

/** What a neighbour's tag says: everything it brought, or the newest three and how many more. */
export function tagLines(brought: Task[]): { lines: Line[]; more: string } {
  const lines = brought.slice(0, 3).map((t) => ({ id: t.id, title: t.title, day: dayOf(t.closedAt) }))
  return { lines, more: brought.length > 3 ? `and ${brought.length - 3} more` : '' }
}

/** What a screen reader calls a neighbour: "Owl, brought: Dentist, 3 December". */
export function spokenName({ animal, brought }: Neighbour): string {
  const { lines, more } = tagLines(brought)
  const said = lines.map(({ title, day }) => (day ? `${title}, ${day}` : title))
  return `${animal[0].toUpperCase()}${animal.slice(1)}, brought: ${[...said, ...(more ? [more] : [])].join('; ')}`
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
  /** How much worse than the rest it is to cover this. */
  matters?: number
  is?: 'taper' | 'sign'
}

export interface Paper {
  w: number
  h: number
  /** How many lines each title may take before it ends in an ellipsis. */
  rows: number
  /** How many titles are cut short on it. */
  cut: number
}

/**
 * The papers a tag could be written on, in letter heights of `size`: from the narrowest its words allow to the widest.
 * A title gets two lines at most. In a list it may be cut to one, where that is what it takes to cover less.
 */
export function tagPapers(brought: Task[], size: number): Paper[] {
  const { lines, more } = tagLines(brought)
  const needed = Math.max(...lines.flatMap((l) => [l.title.length * 0.47, l.day.length * 0.45]), more.length * 0.45) + 0.4
  const date = Math.max(...lines.map((l) => l.day.length * 0.45), 4) + 0.4
  const papers: Paper[] = []
  for (const inner of new Set([14, 10.5, 9, 7.8, 6.6].map((most) => Math.max(Math.min(needed, most), date))))
    for (const rows of lines.length > 1 ? [2, 1] : [2]) {
      const wants = lines.map((l) => Math.ceil((l.title.length * 0.5) / inner))
      const tall = wants.reduce((n, want) => n + Math.min(want, rows) + 1, more ? 1 : 0)
      papers.push({
        w: (inner + 2.1) * size,
        h: (tall * 1.14 + (lines.length - 1) * 0.2 + 1.05) * size,
        rows,
        cut: wants.filter((want) => want > rows).length,
      })
    }
  return papers
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

export const apart = (a: Box, b: Box) => overlap(a, b) === 0

export type Side = 'left' | 'right' | 'above' | 'below'
export type Pinned = Box & { side: Side; rows: number }

/**
 * Pin a tag near its animal, on whichever paper and in whichever spot covers least. It is always wholly inside the room
 * there is and never over its animal; over Taper, or over two signs, only when there is nowhere else at all.
 */
export function pinTag(animal: Box, papers: Paper[], room: Box, keepClear: Box[]): Pinned {
  const midX = animal.x + animal.w / 2
  const midY = animal.y + animal.h / 2
  const fits = papers.filter((p) => p.h <= room.h && p.w <= room.w)
  const usable = fits.length ? fits : [papers.reduce((a, b) => (a.h < b.h ? a : b))]
  const gap = Math.min(...usable.map((p) => p.h)) * 0.07
  let best: Pinned | undefined
  let least = Infinity
  for (const { w, h, rows, cut } of usable) {
    const [xs, ys] = [
      [animal.x + animal.w + gap, animal.x - gap - w, midX - w / 2],
      [animal.y - gap - h, animal.y + animal.h + gap, midY - h / 2],
    ]
    for (let i = 0; i <= 14; i++) {
      xs.push(room.x + ((room.w - w) * i) / 14)
      ys.push(room.y + ((room.h - h) * i) / 14)
    }
    for (const x of xs) {
      if (x < room.x || x + w > room.x + room.w) continue
      for (const y of ys) {
        if (y < room.y || y + h > room.y + room.h) continue
        const away = {
          right: x - animal.x - animal.w,
          left: animal.x - x - w,
          above: animal.y - y - h,
          below: y - animal.y - animal.h,
        }
        const side = (['right', 'left', 'above', 'below'] as const).reduce((a, b) => (away[b] > away[a] ? b : a))
        if (away[side] < 0) continue
        const box = { x, y, w, h }
        // A title cut to "Pay the..." says nothing, so that costs nearly as much as covering a sign.
        let cost = (w * h) / 14 + cut * w * 60
        cost += Math.hypot(Math.max(away.right, away.left, 0), Math.max(away.above, away.below, 0)) * w * 0.35
        // Its hole should be somewhere near the animal, not at the far end of a long string.
        cost += (side === 'right' || side === 'left' ? Math.abs(y + h / 2 - midY) : Math.abs(x + w / 2 - midX)) * w * 0.03
        let signs = 0
        for (const b of keepClear) {
          const over = overlap(box, b)
          if (!over) continue
          cost += over * (b.matters ?? 1)
          if (b.is === 'taper') cost += 1e6 + over * 100
          if (b.is === 'sign' && ++signs > 1) cost += 1e5
        }
        if (cost < least) [best, least] = [{ ...box, side, rows }, cost]
      }
    }
  }
  const [paper] = usable
  return best ?? { x: room.x, y: room.y, w: paper.w, h: paper.h, rows: paper.rows, side: 'above' }
}

/** The part of the view a tag may use: inside the window, under the sign and the brass button, over his words. */
export function tagRoom(view: Camera, chrome: number): Box {
  const edge = 8 / view.scale
  const top = 68 / view.scale
  return { x: view.left + edge, y: view.top + top, w: view.width - edge * 2, h: view.height - top - (chrome + 4) / view.scale }
}

/** The bit of string from the hole in a tag to its animal: where it starts, how long it is and which way it runs. */
export function stringTo(animal: Box, tag: Box & { side: Side }, size: number) {
  const across = Math.max(tag.x + size, Math.min(animal.x + animal.w / 2, tag.x + tag.w - size))
  const [x, y] = {
    right: [tag.x + size * 0.84, tag.y + tag.h / 2],
    left: [tag.x + tag.w - size * 0.84, tag.y + tag.h / 2],
    above: [across, tag.y + tag.h - size * 0.36],
    below: [across, tag.y + size * 0.36],
  }[tag.side]
  const toX = tag.side === 'right' ? animal.x + animal.w * 0.8 : tag.side === 'left' ? animal.x + animal.w * 0.2 : animal.x + animal.w / 2
  const toY = animal.y + animal.h * (tag.side === 'below' ? 0.9 : tag.side === 'above' ? 0.12 : 0.4)
  return { x, y, length: Math.hypot(toX - x, toY - y), turn: (Math.atan2(toY - y, toX - x) * 180) / Math.PI }
}

export type Placed = Animal | 'heron' | 'frog' | 'fox' | 'deer'
