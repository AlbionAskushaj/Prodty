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
}

/** The room a tag needs, in letter heights of `size`. A title gets two lines at most, or one where there is little height. */
export function tagSize(brought: Task[], size: number, titleRows = 2): { w: number; h: number } {
  const { lines, more } = tagLines(brought)
  const long = Math.max(...lines.map((l) => Math.max(l.title.length * 0.47, l.day.length * 0.47)), more.length * 0.47)
  const inner = Math.min(Math.max(long + 0.6, 5.5), 10.5)
  const rows = lines.reduce((n, l) => n + Math.min(Math.ceil((l.title.length * 0.5) / inner), titleRows) + 1, more ? 1 : 0)
  return { w: (inner + 2.3) * size, h: (rows * 1.18 + (lines.length - 1) * 0.35 + 1.5) * size }
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

export type Side = 'left' | 'right' | 'above' | 'below'

/**
 * Pin a tag beside its animal: always wholly inside the room there is, never over the animal, and on whichever side
 * covers least of the signs, the leaves, Taper and the other tags.
 */
export function pinTag(animal: Box, tag: { w: number; h: number }, room: Box, keepClear: Box[]): Box & { side: Side } {
  const gap = Math.min(tag.h * 0.08, 7)
  const midX = animal.x + animal.w / 2
  const midY = animal.y + animal.h / 2
  const held = (v: number, from: number, length: number, size: number) => Math.max(from, Math.min(v, from + length - size))
  let best: (Box & { side: Side }) | undefined
  let least = Infinity
  for (const side of ['right', 'left', 'above', 'below'] as const) {
    for (const slide of [0, -0.25, 0.25, -0.5, 0.5, -0.8, 0.8]) {
      const beside = side === 'left' || side === 'right'
      const x = side === 'right' ? animal.x + animal.w + gap : side === 'left' ? animal.x - gap - tag.w : midX - tag.w / 2 + slide * tag.w
      const y = side === 'above' ? animal.y - gap - tag.h : side === 'below' ? animal.y + animal.h + gap : midY - tag.h / 2 + slide * tag.h
      const box = { x: held(x, room.x, room.w, tag.w), y: held(y, room.y, room.h, tag.h), w: tag.w, h: tag.h, side }
      const cost =
        overlap(box, animal) * 100 +
        keepClear.reduce((sum, b) => sum + overlap(box, b) * (b.matters ?? 1), 0) +
        Math.hypot(box.x - x, box.y - y) * 12 +
        Math.abs(slide) * (beside ? 40 : 60) +
        (beside ? 0 : 30)
      if (cost < least) [best, least] = [box, cost]
    }
  }
  return best!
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
    above: [across, tag.y + tag.h - size * 0.64],
    below: [across, tag.y + size * 0.64],
  }[tag.side]
  const toX = tag.side === 'right' ? animal.x + animal.w * 0.8 : tag.side === 'left' ? animal.x + animal.w * 0.2 : animal.x + animal.w / 2
  const toY = animal.y + animal.h * (tag.side === 'below' ? 0.9 : tag.side === 'above' ? 0.12 : 0.4)
  return { x, y, length: Math.hypot(toX - x, toY - y), turn: (Math.atan2(toY - y, toX - x) * 180) / Math.PI }
}

export type Placed = Animal | 'heron' | 'frog' | 'fox' | 'deer'
