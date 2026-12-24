import type * as Y from 'yjs'
import type { Task } from '../state/types'
import type { Peek } from '../tree/types'
import { progress, readThing, thingsOf } from './doc'
import { PICTURES_DB } from './reset'
import { openKept, readSummary, writeSummary } from './storage'
import type { Thing } from './types'

const MOST_ITEMS = 40
const MOST_TEXT = 200
const MOST_CARDS = 5
const CARD_WORDS = 5
const CARD_LETTERS = 32
/** A thumbnail's address is never longer than this. */
export const THUMB_MOST = 12 * 1024
/** The long side of the box ink is measured in. */
const INK_SIDE = 100
const INK_LINES = 40
const INK_POINTS = 300

/** Thumbnails made this visit, by picture. A stored picture never changes, so neither does its thumbnail. */
const thumbs = new Map<string, string>()

const clip = (text: string, most: number) => {
  const letters = [...text.trim()]
  return letters.length > most ? `${letters.slice(0, most - 1).join('').trimEnd()}…` : letters.join('')
}
const firstWords = (text: string) => clip(text.trim().split(/\s+/).slice(0, CARD_WORDS).join(' '), CARD_LETTERS)

function standing(doc: Y.Doc): Thing[] {
  const all: Thing[] = []
  thingsOf(doc).forEach((m) => {
    if (!m.has('fallen')) all.push(readThing(m))
  })
  return all.sort((a, b) => a.layer - b.layer)
}

function listPeek(things: Thing[]): Peek | null {
  const lists = things.flatMap((t) => {
    if (t.kind !== 'checklist') return []
    const items = t.items.filter((i) => i.text.trim())
    return items.length ? [{ thing: t.id, items }] : []
  })
  const list = lists.find((l) => l.items.some((i) => !i.done)) ?? lists[0]
  if (!list) return null
  return { kind: 'list', thing: list.thing, items: list.items.slice(0, MOST_ITEMS).map((i) => ({ id: i.id, text: clip(i.text, MOST_TEXT), done: i.done })) }
}

const picturesOn = (things: Thing[]) => things.filter((t) => t.kind === 'picture').reverse()

function picturePeek(things: Thing[]): Peek | null {
  for (const t of picturesOn(things)) {
    const thumb = thumbs.get(t.pictureId)
    if (!thumb) continue
    const words = clip(t.caption, MOST_TEXT)
    return { kind: 'picture', thumb, ...(words ? { words } : {}) }
  }
  return null
}

function wordsPeek(things: Thing[]): Peek | null {
  const cards = things.filter((t) => t.kind === 'card' && t.text.trim())
  if (cards.length >= 2) return { kind: 'cards', words: cards.slice(0, MOST_CARDS).map((t) => firstWords((t as { text: string }).text)) }
  // One card or writing, the newest. The message it all came from is never shown by itself.
  const said = (t: Thing) =>
    t.id === 'seed-said' ? '' : t.kind === 'card' || t.kind === 'writing' ? t.text : t.kind === 'link' ? t.title || t.url : ''
  const one = [...things].reverse().find((t) => said(t).trim())
  return one ? { kind: 'words', text: clip(said(one), MOST_TEXT) } : null
}

function inkPeek(things: Thing[]): Peek | null {
  const strokes = things.flatMap((t) => {
    if (t.kind !== 'stroke') return []
    const line: [number, number][] = []
    for (let i = 0; i + 1 < t.points.length; i += 3) line.push([t.x + t.points[i] * t.scale, t.y + t.points[i + 1] * t.scale])
    return line.length ? [line] : []
  })
  if (!strokes.length) return null
  const kept = strokes.slice(-INK_LINES)
  const all = kept.flat()
  const left = Math.min(...all.map((p) => p[0]))
  const top = Math.min(...all.map((p) => p[1]))
  const w = Math.max(...all.map((p) => p[0])) - left || 1
  const h = Math.max(...all.map((p) => p[1])) - top || 1
  const k = INK_SIDE / Math.max(w, h)
  const each = Math.max(2, Math.floor(INK_POINTS / kept.length))
  const lines = kept.map((line) => {
    const count = Math.min(each, line.length)
    const out: number[] = []
    for (let i = 0; i < count; i++) {
      const p = line[count === 1 ? 0 : Math.round((i * (line.length - 1)) / (count - 1))]
      out.push(Math.round((p[0] - left) * k), Math.round((p[1] - top) * k))
    }
    return out
  })
  return { kind: 'ink', w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), lines }
}

/**
 * The most telling thing standing on a board. A picture counts once its thumbnail has been made:
 * `peekReady` makes it first. Lines of ink are flat x, y, x, y in a box `w` by `h`.
 */
export function peekOf(doc: Y.Doc): Peek | null {
  const things = standing(doc)
  return listPeek(things) ?? picturePeek(things) ?? wordsPeek(things) ?? inkPeek(things)
}

function storedPicture(id: string): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(PICTURES_DB, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('pictures')
      request.onerror = () => resolve(null)
      request.onsuccess = () => {
        const db = request.result
        try {
          const get = db.transaction('pictures').objectStore('pictures').get(id)
          get.onsuccess = () => {
            db.close()
            resolve(get.result instanceof Blob ? get.result : null)
          }
          get.onerror = () => {
            db.close()
            resolve(null)
          }
        } catch {
          db.close()
          resolve(null)
        }
      }
    } catch {
      resolve(null)
    }
  })
}

async function address(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return `data:${blob.type};base64,${btoa(text)}`
}

/** A small copy of a picture, decoded and encoded away from the page's own work where the browser can. */
async function makeThumb(pictureId: string): Promise<void> {
  if (thumbs.has(pictureId)) return
  try {
    const blob = await storedPicture(pictureId)
    if (!blob) return
    const bitmap = await createImageBitmap(blob)
    try {
      for (const side of [120, 88, 64, 40]) {
        const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
        const w = Math.max(1, Math.round(bitmap.width * k))
        const h = Math.max(1, Math.round(bitmap.height * k))
        const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
        const context = canvas.getContext('2d') as CanvasRenderingContext2D | null
        if (!context) return
        // Jpeg has no clear parts, so paper goes behind.
        context.fillStyle = '#f6e7c4'
        context.fillRect(0, 0, w, h)
        context.drawImage(bitmap, 0, 0, w, h)
        const small =
          'convertToBlob' in canvas
            ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 })
            : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.7))
        if (!small) return
        const url = await address(small)
        if (url.length <= THUMB_MOST) {
          thumbs.set(pictureId, url)
          return
        }
      }
    } finally {
      bitmap.close()
    }
  } catch {
    // No thumbnail: the board shows the next most telling thing instead.
  }
}

/**
 * `peekOf`, after making any thumbnail it needs. Everything is read from the board before the first
 * wait, so the board may be closed straight after calling.
 */
export function peekReady(doc: Y.Doc): Promise<Peek | null> {
  const things = standing(doc)
  const list = listPeek(things)
  if (list) return Promise.resolve(list)
  const pictures = picturesOn(things)
  const settle = () => picturePeek(things) ?? wordsPeek(things) ?? inkPeek(things)
  if (!pictures.length || thumbs.has(pictures[0].pictureId)) return Promise.resolve(settle())
  return makeThumb(pictures[0].pictureId).then(settle)
}

/** The newest write asked for on each board, so a slow thumbnail never writes over a newer look. */
const turns = new Map<string, number>()

/** Keeps a board's progress at once, and its peek as soon as it is ready. */
export async function writeLook(boardId: string, doc: Y.Doc): Promise<void> {
  const turn = (turns.get(boardId) ?? 0) + 1
  turns.set(boardId, turn)
  const count = progress(doc)
  const things = standing(doc)
  const first = picturesOn(things)[0]
  // Nothing to wait for: one write, done before the tree can look.
  if (listPeek(things) || !first || thumbs.has(first.pictureId)) {
    writeSummary(boardId, { ...count, peek: peekOf(doc) })
    return
  }
  writeSummary(boardId, count)
  const peek = await peekReady(doc)
  if (turns.get(boardId) === turn) writeSummary(boardId, { peek })
}

/** What the tree shows of a task. Null shows nothing. */
export function peekFor(task: Task): Peek | null {
  const summary = readSummary(task.boardId ?? task.id)
  if (summary) return summary.peek && typeof summary.peek === 'object' ? summary.peek : null
  // A leaf never opened has only what was said about it.
  const note = task.note?.trim()
  return note ? { kind: 'words', text: clip(note, MOST_TEXT) } : null
}

/** One run at a time, so no board is read twice over. */
let filling: Promise<unknown> = Promise.resolve()

async function fill(boardId: string): Promise<boolean> {
  const before = readSummary(boardId)
  if (before && 'peek' in before) return false
  const board = await openKept(boardId)
  if (!board) return false
  try {
    const count = progress(board.doc)
    const peek = await peekReady(board.doc)
    // The board may have been opened meanwhile, and its own look is newer.
    const now = readSummary(boardId)
    if (now && 'peek' in now) return false
    writeSummary(boardId, { ...count, peek })
    return true
  } finally {
    board.close()
  }
}

/** Looks once at each saved board that has no peek yet. Never makes, seeds or changes a board. */
export function fillPeeks(tasks: Task[]): Promise<boolean> {
  const run = filling.then(async () => {
    let changed = false
    for (const task of tasks) {
      try {
        if (await fill(task.boardId ?? task.id)) changed = true
      } catch {
        // A device that will not answer: this one waits for another day.
      }
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    return changed
  })
  filling = run
  return run
}
