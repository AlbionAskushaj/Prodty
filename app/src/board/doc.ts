import * as Y from 'yjs'
import { FIRST_SHEET } from './types'
import type { BoardColor, BoardMeta, Box, ChecklistItem, StringEnd, Thing } from './types'

/** Origin of this person's own changes. It is the only origin undo tracks. */
export const LOCAL = 'local'
export const ME = 'me'

const INIT = 'init'
const TEXT_FIELDS = ['text', 'title', 'caption', 'name'] as const
type TextField = (typeof TEXT_FIELDS)[number]

type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
/** A thing as a caller describes it: the document fills in the rest. */
export type NewThing = DistOmit<Thing, 'id' | 'layer' | 'by' | 'at' | 'fallen' | 'scale' | 'turn' | 'color'>
  & { scale?: number; turn?: number; color?: BoardColor }

export type Patch = Partial<{
  x: number; y: number; w: number; h: number; scale: number; turn: number
  color: BoardColor; from: StringEnd; to: StringEnd
}>

function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

const metaOf = (doc: Y.Doc) => doc.getMap<unknown>('meta')
export const thingsOf = (doc: Y.Doc) => doc.getMap<Y.Map<unknown>>('things')

function unite(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

export function initBoard(doc: Y.Doc, seed: number): void {
  doc.transact(() => {
    const meta = metaOf(doc)
    if (!meta.has('version')) meta.set('version', 1)
    if (!meta.has('seed')) meta.set('seed', seed)
    if (!meta.has('sheet')) meta.set('sheet', { ...FIRST_SHEET })
    if (!meta.has('seeded')) meta.set('seeded', false)
  }, INIT)
}

export function readMeta(doc: Y.Doc): BoardMeta {
  const meta = metaOf(doc)
  return {
    version: 1,
    seed: (meta.get('seed') as number | undefined) ?? 0,
    sheet: { ...((meta.get('sheet') as Box | undefined) ?? FIRST_SHEET) },
    seeded: (meta.get('seeded') as boolean | undefined) ?? false,
  }
}

/** The sheet only ever gets bigger, and growing it is not something to undo. */
export function growSheet(doc: Y.Doc, to: Box): void {
  const now = readMeta(doc).sheet
  const next = unite(now, to)
  if (next.x === now.x && next.y === now.y && next.w === now.w && next.h === now.h) return
  doc.transact(() => metaOf(doc).set('sheet', next), INIT)
}

export function markSeeded(doc: Y.Doc): void {
  doc.transact(() => metaOf(doc).set('seeded', true), INIT)
}

function itemToYMap(item: ChecklistItem): Y.Map<unknown> {
  const m = new Y.Map<unknown>()
  m.set('id', item.id)
  m.set('done', item.done)
  m.set('text', new Y.Text(item.text))
  return m
}

export function addThing(doc: Y.Doc, thing: NewThing, opts: { id?: string; by?: string; origin?: string } = {}): string {
  const id = opts.id ?? newId()
  doc.transact(() => {
    const things = thingsOf(doc)
    let top = 0
    things.forEach(t => { top = Math.max(top, t.get('layer') as number) })
    const m = new Y.Map<unknown>()
    m.set('id', id)
    m.set('scale', 1)
    m.set('turn', 0)
    m.set('color', 'plain')
    for (const [key, value] of Object.entries(thing)) {
      if (value === undefined) continue
      if ((TEXT_FIELDS as readonly string[]).includes(key)) m.set(key, new Y.Text(value as string))
      else if (key === 'items') {
        const arr = new Y.Array<Y.Map<unknown>>()
        arr.push((value as ChecklistItem[]).map(itemToYMap))
        m.set(key, arr)
      } else m.set(key, value)
    }
    m.set('layer', top + 1)
    m.set('by', opts.by ?? ME)
    m.set('at', new Date().toISOString())
    things.set(id, m)
  }, opts.origin ?? LOCAL)
  return id
}

export function patchThings(doc: Y.Doc, patches: Record<string, Patch>): void {
  doc.transact(() => {
    const things = thingsOf(doc)
    for (const [id, patch] of Object.entries(patches)) {
      const m = things.get(id)
      if (!m) continue
      for (const [key, value] of Object.entries(patch)) {
        if (value !== undefined) m.set(key, value)
      }
    }
  }, LOCAL)
}

/** Smallest insert and delete that turns the old text into the new, so two people typing both survive. */
function rewrite(text: Y.Text, next: string): void {
  const old = text.toString()
  if (old === next) return
  let start = 0
  const most = Math.min(old.length, next.length)
  while (start < most && old[start] === next[start]) start++
  // Never cut between the two halves of one character.
  if (start > 0 && /[\ud800-\udbff]/.test(old[start - 1])) start--
  let tail = 0
  while (tail < most - start && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++
  if (tail > 0 && /[\udc00-\udfff]/.test(old[old.length - tail])) tail--
  const cut = old.length - tail - start
  if (cut > 0) text.delete(start, cut)
  const add = next.slice(start, next.length - tail)
  if (add) text.insert(start, add)
}

export function setText(doc: Y.Doc, id: string, field: TextField, next: string): void {
  const text = thingsOf(doc).get(id)?.get(field)
  if (!(text instanceof Y.Text)) return
  doc.transact(() => rewrite(text, next), LOCAL)
}

function itemsOf(doc: Y.Doc, checklistId: string): Y.Array<Y.Map<unknown>> | null {
  const items = thingsOf(doc).get(checklistId)?.get('items')
  return items instanceof Y.Array ? items : null
}

function findItem(items: Y.Array<Y.Map<unknown>>, itemId: string): number {
  return items.toArray().findIndex(m => m.get('id') === itemId)
}

export function addItem(doc: Y.Doc, checklistId: string, text: string, afterItemId?: string): string {
  const id = newId()
  doc.transact(() => {
    const items = itemsOf(doc, checklistId)
    if (!items) return
    const after = afterItemId ? findItem(items, afterItemId) : -1
    items.insert(after >= 0 ? after + 1 : items.length, [itemToYMap({ id, text, done: false })])
  }, LOCAL)
  return id
}

export function setItemText(doc: Y.Doc, checklistId: string, itemId: string, next: string): void {
  const items = itemsOf(doc, checklistId)
  if (!items) return
  const text = items.toArray()[findItem(items, itemId)]?.get('text')
  if (text instanceof Y.Text) doc.transact(() => rewrite(text, next), LOCAL)
}

export function setItemDone(doc: Y.Doc, checklistId: string, itemId: string, done: boolean): void {
  const items = itemsOf(doc, checklistId)
  if (!items) return
  const item = items.toArray()[findItem(items, itemId)]
  if (item) doc.transact(() => item.set('done', done), LOCAL)
}

/** Only an empty line can go (Backspace in a blank line). A line with words is never deleted, so typed text is not lost. */
export function removeItem(doc: Y.Doc, checklistId: string, itemId: string): void {
  const items = itemsOf(doc, checklistId)
  if (!items) return
  const at = findItem(items, itemId)
  if (at < 0) return
  const text = items.get(at).get('text')
  if (text instanceof Y.Text && text.length > 0) return
  doc.transact(() => items.delete(at, 1), LOCAL)
}

export function setTimer(doc: Y.Doc, id: string, patch: { minutes?: number; endsAt?: number | null }): void {
  const m = thingsOf(doc).get(id)
  if (!m) return
  doc.transact(() => {
    if (patch.minutes !== undefined) m.set('minutes', patch.minutes)
    if (patch.endsAt !== undefined) m.set('endsAt', patch.endsAt)
  }, LOCAL)
}

/** Keeps the chosen things in the order they already had, and puts them past every other thing. */
export function raise(doc: Y.Doc, ids: string[], to: 'front' | 'back'): void {
  doc.transact(() => {
    const things = thingsOf(doc)
    const chosen = ids
      .map(id => things.get(id))
      .filter((m): m is Y.Map<unknown> => m !== undefined)
      .sort((a, b) => (a.get('layer') as number) - (b.get('layer') as number))
    if (chosen.length === 0) return
    const layers: number[] = []
    things.forEach(t => layers.push(t.get('layer') as number))
    if (to === 'front') {
      const top = Math.max(...layers)
      chosen.forEach((m, i) => m.set('layer', top + 1 + i))
    } else {
      const bottom = Math.min(...layers)
      chosen.forEach((m, i) => m.set('layer', bottom - chosen.length + i))
    }
  }, LOCAL)
}

/** Nothing is ever deleted: a removed thing is marked fallen and can be picked up again. */
export function fallThings(doc: Y.Doc, ids: string[], by: string = ME): void {
  doc.transact(() => {
    const things = thingsOf(doc)
    const at = new Date().toISOString()
    for (const id of ids) {
      const m = things.get(id)
      if (m && !m.has('fallen')) m.set('fallen', { by, at })
    }
  }, LOCAL)
}

export function pickUp(doc: Y.Doc, ids: string[]): void {
  doc.transact(() => {
    const things = thingsOf(doc)
    for (const id of ids) things.get(id)?.delete('fallen')
  }, LOCAL)
}

export function progress(doc: Y.Doc): { done: number; total: number } {
  let done = 0
  let total = 0
  thingsOf(doc).forEach(m => {
    if (m.get('kind') !== 'checklist' || m.has('fallen')) return
    const items = m.get('items')
    if (!(items instanceof Y.Array)) return
    items.forEach(item => {
      total++
      if (item.get('done')) done++
    })
  })
  return { done, total }
}

/**
 * Undo covers things only, and only this person's own changes. Undoing your own add does
 * remove the thing from the document, which is not the same as removing it from the board:
 * redo brings it back, and that is the one place a thing leaves the document.
 */
export function createUndo(doc: Y.Doc): Y.UndoManager {
  return new Y.UndoManager(thingsOf(doc), { trackedOrigins: new Set([LOCAL]), captureTimeout: 500 })
}

/** Plain copy of one thing, text fields as strings. Used by the view. */
export function readThing(m: Y.Map<unknown>): Thing {
  const out: Record<string, unknown> = {}
  m.forEach((value, key) => {
    if (value instanceof Y.Text) out[key] = value.toString()
    else if (value instanceof Y.Array) {
      out[key] = value.toArray().map(item => ({
        id: item.get('id') as string,
        text: (item.get('text') as Y.Text).toString(),
        done: item.get('done') as boolean,
      }))
    } else out[key] = value
  })
  return out as unknown as Thing
}
