import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import {
  addItem, addThing, createUndo, fallThings, growSheet, initBoard, patchThings, pickUp, progress, raise,
  readMeta, readThing, removeItem, setItemDone, setItemText, setText, thingsOf,
} from './doc'
import { FIRST_SHEET } from './types'

function fresh() {
  const doc = new Y.Doc()
  initBoard(doc, 7)
  return doc
}

const note = (text = 'hello') => ({ kind: 'writing' as const, x: 0, y: 0, w: 300, text })
const list = (title = 'list') => ({ kind: 'checklist' as const, x: 0, y: 0, w: 300, title, items: [] })
const get = (doc: Y.Doc, id: string) => readThing(thingsOf(doc).get(id)!)

function exchange(a: Y.Doc, b: Y.Doc) {
  const ua = Y.encodeStateAsUpdate(a, Y.encodeStateVector(b))
  const ub = Y.encodeStateAsUpdate(b, Y.encodeStateVector(a))
  Y.applyUpdate(b, ua, 'remote')
  Y.applyUpdate(a, ub, 'remote')
}

describe('board document', () => {
  it('initBoard keeps an existing seed', () => {
    const doc = fresh()
    initBoard(doc, 99)
    const meta = readMeta(doc)
    expect(meta.seed).toBe(7)
    expect(meta.sheet).toEqual(FIRST_SHEET)
    expect(meta.seeded).toBe(false)
  })

  it('growSheet only grows', () => {
    const doc = fresh()
    growSheet(doc, { x: 0, y: 0, w: 100, h: 100 })
    expect(readMeta(doc).sheet).toEqual(FIRST_SHEET)
    growSheet(doc, { x: -2400, y: 0, w: 1000, h: 100 })
    expect(readMeta(doc).sheet).toEqual({ x: -2400, y: -1600, w: 4800, h: 3200 })
  })

  it('addThing stamps layer, maker and time', () => {
    const doc = fresh()
    const a = get(doc, addThing(doc, note('a')))
    const b = get(doc, addThing(doc, note('b')))
    expect([a.layer, b.layer]).toEqual([1, 2])
    for (const t of [a, b]) {
      expect(t.by).toBe('me')
      expect(Number.isNaN(Date.parse(t.at))).toBe(false)
      expect(t.scale).toBe(1)
      expect(t.turn).toBe(0)
      expect(t.color).toBe('plain')
    }
  })

  it('addThing accepts a chosen id', () => {
    const doc = fresh()
    expect(addThing(doc, note(), { id: 'abc' })).toBe('abc')
    expect(get(doc, 'abc').id).toBe('abc')
  })

  it('falling keeps the thing', () => {
    const doc = fresh()
    const id = addThing(doc, note('keep me'))
    fallThings(doc, [id])
    expect(thingsOf(doc).has(id)).toBe(true)
    expect(get(doc, id).fallen?.by).toBe('me')
    pickUp(doc, [id])
    expect(get(doc, id).fallen).toBeUndefined()
  })

  it('progress counts standing checklists only', () => {
    const doc = fresh()
    const one = addThing(doc, list('one'))
    const first = addItem(doc, one, 'a')
    addItem(doc, one, 'b')
    const third = addItem(doc, one, 'c')
    setItemDone(doc, one, first, true)
    setItemDone(doc, one, third, true)
    const two = addThing(doc, list('two'))
    addItem(doc, two, 'x')
    addItem(doc, two, 'y')
    expect(progress(doc)).toEqual({ done: 2, total: 5 })
    fallThings(doc, [two])
    expect(progress(doc)).toEqual({ done: 2, total: 3 })
  })

  it('addItem puts a new item after the one named', () => {
    const doc = fresh()
    const id = addThing(doc, list())
    const a = addItem(doc, id, 'a')
    addItem(doc, id, 'c')
    addItem(doc, id, 'b', a)
    const t = get(doc, id)
    expect(t.kind === 'checklist' && t.items.map(i => i.text)).toEqual(['a', 'b', 'c'])
  })

  it('removeItem removes an empty line', () => {
    const doc = fresh()
    const id = addThing(doc, list())
    addItem(doc, id, 'a')
    const blank = addItem(doc, id, '')
    removeItem(doc, id, blank)
    const t = get(doc, id)
    expect(t.kind === 'checklist' && t.items.map(i => i.text)).toEqual(['a'])
  })

  it('removeItem leaves a line that has words', () => {
    const doc = fresh()
    const id = addThing(doc, list())
    const a = addItem(doc, id, 'keep me')
    removeItem(doc, id, a)
    let t = get(doc, id)
    expect(t.kind === 'checklist' && t.items.map(i => i.text)).toEqual(['keep me'])
    setItemText(doc, id, a, '')
    removeItem(doc, id, a)
    t = get(doc, id)
    expect(t.kind === 'checklist' && t.items).toEqual([])
  })

  it('setText merges two people typing', () => {
    const a = new Y.Doc()
    const b = new Y.Doc()
    initBoard(a, 1)
    const id = addThing(a, note('chapter 3'))
    exchange(a, b)
    setText(a, id, 'text', 'read chapter 3')
    setText(b, id, 'text', 'chapter 3 slides')
    exchange(a, b)
    expect(get(a, id)).toMatchObject({ text: 'read chapter 3 slides' })
    expect(get(b, id)).toMatchObject({ text: 'read chapter 3 slides' })
  })

  it('a move of three things is one undo', () => {
    const doc = fresh()
    const undo = createUndo(doc)
    const ids = [1, 2, 3].map(n => addThing(doc, { ...note(), x: n * 10, y: n * 10 }))
    undo.stopCapturing()
    patchThings(doc, Object.fromEntries(ids.map(id => [id, { x: 500, y: 500 }])))
    expect(ids.map(id => get(doc, id).x)).toEqual([500, 500, 500])
    undo.undo()
    expect(ids.map(id => get(doc, id).x)).toEqual([10, 20, 30])
    expect(ids.map(id => get(doc, id).y)).toEqual([10, 20, 30])
  })

  it('typing within half a second is one undo', () => {
    const doc = fresh()
    const undo = createUndo(doc)
    const id = addThing(doc, note('a'))
    undo.stopCapturing()
    setText(doc, id, 'text', 'ab')
    setText(doc, id, 'text', 'abc')
    expect(get(doc, id)).toMatchObject({ text: 'abc' })
    undo.undo()
    expect(get(doc, id)).toMatchObject({ text: 'a' })
  })

  it('undo leaves other people alone', () => {
    const doc = fresh()
    const undo = createUndo(doc)
    const id = addThing(doc, note('theirs'), { origin: 'remote' })
    expect(undo.canUndo()).toBe(false)
    patchThings(doc, { [id]: { x: 50 } })
    undo.stopCapturing()
    doc.transact(() => { thingsOf(doc).get(id)!.set('y', 999) }, 'remote')
    undo.undo()
    expect(get(doc, id).x).toBe(0)
    expect(get(doc, id).y).toBe(999)
    expect(thingsOf(doc).has(id)).toBe(true)
  })

  it('raise to front and back', () => {
    const doc = fresh()
    const a = addThing(doc, note('a'))
    const b = addThing(doc, note('b'))
    const c = addThing(doc, note('c'))
    raise(doc, [a], 'front')
    expect(get(doc, a).layer).toBeGreaterThan(Math.max(get(doc, b).layer, get(doc, c).layer))
    raise(doc, [c], 'back')
    expect(get(doc, c).layer).toBeLessThan(Math.min(get(doc, a).layer, get(doc, b).layer))
  })
})
