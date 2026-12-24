import 'fake-indexeddb/auto'
import { IndexeddbPersistence } from 'y-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import type { Task } from '../state/types'
import { addThing, fallThings, initBoard, readMeta, thingsOf } from './doc'
import { fillPeeks, peekFor, peekOf, peekReady, THUMB_MOST, writeLook } from './peek'
import { boardDbName, PICTURES_DB } from './reset'
import { seedBoard } from './seed'
import { openBoard, readSummary, writeSummary } from './storage'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

const task = (id: string, more: Partial<Task> = {}): Task => ({ id, treeId: 't', title: 'Study', createdAt: '2026-01-01', status: 'open', boardId: id, ...more })
function fresh() {
  const doc = new Y.Doc()
  initBoard(doc, 1)
  return doc
}
const at = { x: 0, y: 0, w: 200 }
const card = (doc: Y.Doc, text: string, id?: string) => addThing(doc, { kind: 'card', ...at, text }, { id })
const list = (doc: Y.Doc, items: string[]) =>
  addThing(doc, { kind: 'checklist', ...at, title: '', items: items.map((text, i) => ({ id: `i${i}`, text, done: false })) })
const picture = (doc: Y.Doc, pictureId: string) => addThing(doc, { kind: 'picture', ...at, h: 100, pictureId, caption: 'the receipt' })
const stroke = (doc: Y.Doc) => addThing(doc, { kind: 'stroke', x: 10, y: 10, w: 50, h: 25, points: [0, 0, 0.5, 50, 25, 0.5] })

async function stored(id: string, fill: (doc: Y.Doc) => void) {
  const board = await openBoard(id, () => 1)
  fill(board.doc)
  await board.keepAll()
  await board.close()
}
const exists = async (id: string) => (await indexedDB.databases()).some((d) => d.name === boardDbName(id))
async function updates(id: string) {
  const doc = new Y.Doc()
  const p = new IndexeddbPersistence(boardDbName(id), doc)
  await p.whenSynced
  const state = Y.encodeStateAsUpdate(doc)
  await p.destroy()
  return state
}

async function keepPicture(id: string) {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open(PICTURES_DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('pictures')
    request.onsuccess = () => resolve(request.result)
  })
  await new Promise((resolve) => {
    const tx = db.transaction('pictures', 'readwrite')
    tx.objectStore('pictures').put(new Blob(['abc'], { type: 'image/png' }), id)
    tx.oncomplete = resolve
  })
  db.close()
}
/** A canvas that answers with as many bytes as it has pixels, so only a small enough one passes. */
function fakeCanvas() {
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1600, height: 1200, close() {} }))
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      w: number
      h: number
      constructor(w: number, h: number) {
        this.w = w
        this.h = h
      }
      getContext() {
        return { fillRect() {}, drawImage() {} }
      }
      async convertToBlob() {
        return new Blob([new Uint8Array(this.w * this.h * 3)], { type: 'image/jpeg' })
      }
    },
  )
}

describe('peekOf', () => {
  it('shows nothing for an empty board', () => {
    expect(peekOf(fresh())).toBeNull()
  })

  it('takes a checklist with lines first', () => {
    const doc = fresh()
    card(doc, 'one')
    card(doc, 'two')
    list(doc, [''])
    const thing = list(doc, ['Read ch 1', '  ', 'Read ch 2'])
    expect(peekOf(doc)).toEqual({ kind: 'list', thing, items: [{ id: 'i0', text: 'Read ch 1', done: false }, { id: 'i2', text: 'Read ch 2', done: false }] })
  })

  it('gives the first words of two or more cards, five at most', () => {
    const doc = fresh()
    for (let i = 0; i < 7; i++) card(doc, `card ${i} has a great many words in it`)
    const peek = peekOf(doc)
    expect(peek?.kind).toBe('cards')
    expect(peek && 'words' in peek && peek.words).toEqual([0, 1, 2, 3, 4].map((i) => `card ${i} has a great`))
  })

  it('gives one card or writing whole', () => {
    const doc = fresh()
    addThing(doc, { kind: 'writing', ...at, text: 'ring the bank' })
    expect(peekOf(doc)).toEqual({ kind: 'words', text: 'ring the bank' })
  })

  it('never shows the raw message by itself', () => {
    const doc = fresh()
    seedBoard(doc, { title: 'Quiz', said: 'ugh i have a quiz' })
    expect(peekOf(doc)).toBeNull()
    stroke(doc)
    expect(peekOf(doc)?.kind).toBe('ink')
  })

  it('draws ink in a box, leaving out what has fallen', () => {
    const doc = fresh()
    const gone = card(doc, 'gone')
    fallThings(doc, [gone])
    stroke(doc)
    expect(peekOf(doc)).toEqual({ kind: 'ink', w: 100, h: 50, lines: [[0, 0, 100, 50]] })
  })

  it('takes a picture before cards, with a small thumbnail', async () => {
    fakeCanvas()
    await keepPicture('p1')
    const doc = fresh()
    card(doc, 'one')
    card(doc, 'two')
    picture(doc, 'p1')
    const peek = await peekReady(doc)
    expect(peek).toMatchObject({ kind: 'picture', words: 'the receipt' })
    expect(peek && 'thumb' in peek && peek.thumb.startsWith('data:image/jpeg;base64,')).toBe(true)
    expect(peek && 'thumb' in peek && peek.thumb.length).toBeLessThanOrEqual(THUMB_MOST)
  })

  it('falls to the next thing when no thumbnail can be made', async () => {
    const doc = fresh()
    card(doc, 'one')
    picture(doc, 'missing')
    expect(await peekReady(doc)).toEqual({ kind: 'words', text: 'one' })
  })
})

describe('writeLook', () => {
  it('keeps progress and peek at once, even if the board is closed straight after', async () => {
    const doc = fresh()
    list(doc, ['a', 'b'])
    void writeLook('w1', doc)
    doc.destroy()
    expect(readSummary('w1')).toMatchObject({ done: 0, total: 2, peek: { kind: 'list' } })
  })
})

describe('peekFor', () => {
  it('reads the saved peek', () => {
    writeSummary('a', { peek: { kind: 'words', text: 'x' } })
    expect(peekFor(task('a', { note: 'n' }))).toEqual({ kind: 'words', text: 'x' })
  })
  it('uses the note of a leaf never opened, and nothing otherwise', () => {
    expect(peekFor(task('a', { boardId: undefined, note: 'Ask Sam' }))).toEqual({ kind: 'words', text: 'Ask Sam' })
    expect(peekFor(task('a', { boardId: undefined, said: 'hmm' }))).toBeNull()
  })
  it('invents nothing for an old summary without a peek', () => {
    writeSummary('a', { done: 1, total: 2 })
    expect(peekFor(task('a', { note: 'n' }))).toBeNull()
  })
})

describe('fillPeeks', () => {
  it('looks at an old board once and changes nothing on it', async () => {
    await stored('f1', (doc) => card(doc, 'hello there'))
    writeSummary('f1', { done: 0, total: 0, camera: { x: 1, y: 2, z: 1 } })
    const before = await updates('f1')
    expect(await fillPeeks([task('f1')])).toBe(true)
    expect(readSummary('f1')).toMatchObject({ peek: { kind: 'words', text: 'hello there' }, camera: { x: 1, y: 2, z: 1 } })
    expect(await updates('f1')).toEqual(before)
    expect(await fillPeeks([task('f1')])).toBe(false)
  })

  it('never creates or seeds a board', async () => {
    expect(await fillPeeks([task('f2', { note: 'n' }), task('f3', { boardId: undefined })])).toBe(false)
    expect(await exists('f2')).toBe(false)
    expect(await exists('f3')).toBe(false)
    expect(readSummary('f2')).toBeNull()

    await stored('f4', () => {})
    await fillPeeks([task('f4', { note: 'n' })])
    const board = await openBoard('f4', () => 2)
    expect(thingsOf(board.doc).size).toBe(0)
    expect(readMeta(board.doc).seeded).toBe(false)
    await board.close()
  })

  it('leaves a board alone when the device refuses', async () => {
    vi.stubGlobal('indexedDB', {
      open() {
        throw new Error('refused')
      },
    })
    expect(await fillPeeks([task('f5')])).toBe(false)
    expect(readSummary('f5')).toBeNull()
  })
})
