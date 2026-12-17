import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { addThing, createUndo, fallThings, initBoard, readThing, setText, thingsOf } from './doc'
import { createSizeBook } from './measure'
import { isBlank, stepHistory, stepOff } from './placing'
import type { Box, Thing } from './types'

const card = (id: string, x: number, y: number, extra: Partial<Thing> = {}): Thing =>
  ({ id, kind: 'card', x, y, w: 240, text: '', scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '', ...extra }) as Thing

const centred = (cx: number, cy: number, w: number, h: number): Box => ({ x: cx - w / 2, y: cy - h / 2, w, h })

/** True when the new box leaves the corner patch of `other` wholly uncovered. */
const cornerClear = (b: Box, other: Box, patch = 48) =>
  b.x >= other.x + patch || b.y >= other.y + patch || b.x + b.w <= other.x || b.y + b.h <= other.y

describe('stepOff', () => {
  it('stays put when nothing is there', () => {
    const sizes = createSizeBook()
    expect(stepOff({ x: 10, y: 20, w: 240, h: 80 }, [card('a', 600, 600)], sizes)).toEqual({ x: 10, y: 20 })
  })

  it('steps off a thing of the same size at the same spot', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 240, h: 80 })
    const spot = stepOff({ x: 0, y: 0, w: 240, h: 80 }, [card('a', 0, 0)], sizes)
    expect(spot.x).toBeGreaterThan(0)
    expect(spot.x % 24).toBe(0)
    expect(spot.y - 0).toBe(spot.x - 0)
  })

  it('a taller checklist centred on a card steps until the card still shows', () => {
    const sizes = createSizeBook()
    // A card centred on (100, 100), measured.
    const under = centred(100, 100, 240, 80)
    sizes.set('a', { w: under.w, h: under.h })
    const start = centred(100, 100, 260, 160)
    const spot = stepOff(start, [card('a', under.x, under.y)], sizes)
    expect(cornerClear({ ...start, ...spot }, under)).toBe(true)
    expect((spot.x - start.x) % 24).toBe(0)
  })

  it('reads sizes from the size book, scale applied', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 100, h: 50 })
    // At scale 3 the thing reaches 300 × 150, so its corner is under a box starting at (0, 0).
    const start = { x: 0, y: 0, w: 260, h: 160 }
    const spot = stepOff(start, [card('a', 0, 0, { scale: 3 })], sizes)
    expect(spot).not.toEqual({ x: 0, y: 0 })
  })

  it('does not count fallen things', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 240, h: 80 })
    const fallen = card('a', 0, 0, { fallen: { by: 'me', at: '' } })
    expect(stepOff({ x: 0, y: 0, w: 240, h: 80 }, [fallen], sizes)).toEqual({ x: 0, y: 0 })
  })

  it('ink, string and areas push nothing aside', () => {
    const sizes = createSizeBook()
    const loose = [
      { id: 's', kind: 'stroke', x: -500, y: -500, w: 2000, h: 2000, points: [0, 0, 0.5], scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '' },
      { id: 'l', kind: 'string', x: 0, y: 0, w: 0, from: { x: 0, y: 0 }, to: { x: 400, y: 300 }, scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '' },
      { id: 'a', kind: 'area', x: 0, y: 0, w: 1200, h: 900, name: 'chapter 1', scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '' },
    ] as Thing[]
    expect(stepOff({ x: 0, y: 0, w: 240, h: 80 }, loose, sizes)).toEqual({ x: 0, y: 0 })
    expect(stepOff({ x: 0, y: 0, w: 240, h: 80 }, loose, sizes, { x: -100, y: -100, w: 800, h: 600 })).toEqual({ x: 0, y: 0 })
  })

  it('keeps every corner clear among several things', () => {
    const sizes = createSizeBook()
    const things = [card('a', 0, 0), card('b', 280, 30), card('c', 120, 40)]
    for (const t of things) sizes.set(t.id, { w: 240, h: 110 })
    const start = centred(240, 90, 260, 160)
    const spot = stepOff(start, things, sizes)
    const placed = { ...start, ...spot }
    for (const t of things) expect(cornerClear(placed, { x: t.x, y: t.y, w: 240, h: 110 })).toBe(true)
  })
})

describe('stepping through the history', () => {
  // Every standing blank writing, as the board reports them.
  const blankWritings = (doc: Y.Doc) => {
    const out: string[] = []
    thingsOf(doc).forEach((m, id) => {
      const t = readThing(m)
      if (t.kind === 'writing' && !t.fallen && isBlank(t)) out.push(id)
    })
    return out
  }

  // Writing that was rubbed out to nothing and then left, as the board does it: three steps.
  function rubbedOut() {
    const doc = new Y.Doc()
    initBoard(doc, 1)
    const undo = createUndo(doc)
    const id = addThing(doc, { kind: 'writing', x: 0, y: 0, w: 420, text: 'chapter three' })
    undo.stopCapturing()
    setText(doc, id, 'text', '')
    undo.stopCapturing()
    fallThings(doc, [id])
    const read = () => readThing(thingsOf(doc).get(id)!) as Extract<Thing, { kind: 'writing' }>
    return { doc, undo, read, unseen: () => blankWritings(doc) }
  }

  it('one undo after leaving rubbed-out writing brings back its words, never an empty writing', () => {
    const { undo, read, unseen } = rubbedOut()
    stepHistory(undo, true, unseen)
    expect(read().fallen).toBeUndefined()
    expect(read().text).toBe('chapter three')
  })

  it('one redo goes back to it fallen, past the empty moment', () => {
    const { undo, read, unseen } = rubbedOut()
    stepHistory(undo, true, unseen)
    stepHistory(undo, false, unseen)
    expect(read().fallen).toBeDefined()
    expect(undo.canRedo()).toBe(false)
  })

  it('an ordinary step is one step', () => {
    const doc = new Y.Doc()
    initBoard(doc, 1)
    const undo = createUndo(doc)
    const a = addThing(doc, { kind: 'card', x: 0, y: 0, w: 240, text: 'a' })
    undo.stopCapturing()
    addThing(doc, { kind: 'card', x: 0, y: 0, w: 240, text: 'b' })
    stepHistory(undo, true, () => [])
    expect(thingsOf(doc).size).toBe(1)
    expect(thingsOf(doc).has(a)).toBe(true)
  })

  it('a blank writing already standing before the step does not make one undo run on', () => {
    const doc = new Y.Doc()
    initBoard(doc, 1)
    const undo = createUndo(doc)
    // Left blank by a page closed mid-edit, or by another tab: not something this history made.
    addThing(doc, { kind: 'writing', x: 0, y: 0, w: 420, text: '' }, { origin: 'seed' })
    const cards = ['a', 'b', 'c'].map((text) => {
      undo.stopCapturing()
      return addThing(doc, { kind: 'card', x: 0, y: 0, w: 240, text })
    })
    stepHistory(undo, true, () => blankWritings(doc))
    expect(thingsOf(doc).has(cards[2])).toBe(false)
    expect(thingsOf(doc).has(cards[1])).toBe(true)
    stepHistory(undo, false, () => blankWritings(doc))
    expect(thingsOf(doc).has(cards[2])).toBe(true)
    expect(undo.canRedo()).toBe(false)
  })

  it('a thing with nothing in it is blank, whatever its kind', () => {
    const t = { id: 'a', x: 0, y: 0, w: 240, scale: 1, turn: 0, layer: 1, color: 'plain', by: 'me', at: '' } as const
    expect(isBlank({ ...t, kind: 'writing', text: '  ' })).toBe(true)
    expect(isBlank({ ...t, kind: 'card', text: 'x' })).toBe(false)
    expect(isBlank({ ...t, kind: 'checklist', title: '', items: [{ id: 'i', text: '', done: true }] })).toBe(true)
    expect(isBlank({ ...t, kind: 'checklist', title: '', items: [{ id: 'i', text: 'one', done: false }] })).toBe(false)
  })
})

describe('stepOff within a view', () => {
  const inside = (b: Box, view: Box) => b.x >= view.x && b.y >= view.y && b.x + b.w <= view.x + view.w && b.y + b.h <= view.y + view.h
  const covered = (b: Box, things: Thing[]) => things.filter((t) => !cornerClear(b, { x: t.x, y: t.y, w: 240, h: 80 })).length
  const view: Box = { x: 0, y: 0, w: 390, h: 600 }

  it('an empty view gives the start back unchanged', () => {
    const sizes = createSizeBook()
    const start = { x: 40, y: 100, w: 320, h: 280 }
    expect(stepOff(start, [], sizes, view)).toEqual({ x: 40, y: 100 })
    expect(stepOff(start, [card('far', 5000, 5000)], sizes, view)).toEqual({ x: 40, y: 100 })
  })

  it('never leaves the view, however many things stand in it', () => {
    const sizes = createSizeBook()
    const things: Thing[] = []
    // A pile down the diagonal, so a plain walk would run on far past the screen's edge.
    for (let i = 0; i < 30; i++) {
      things.push(card(`p${i}`, 24 * i, 24 * i))
      sizes.set(`p${i}`, { w: 240, h: 80 })
    }
    const start = { x: 35, y: 100, w: 320, h: 280 }
    const spot = stepOff(start, things, sizes, view)
    expect(inside({ ...start, ...spot }, view)).toBe(true)
  })

  it('with the view full, takes the in-view spot that covers the fewest corners', () => {
    const sizes = createSizeBook()
    const things: Thing[] = []
    for (let x = -24; x < 400; x += 24) {
      for (let y = -24; y < 620; y += 24) {
        const id = `g${x}_${y}`
        things.push(card(id, x, y))
        sizes.set(id, { w: 240, h: 80 })
      }
    }
    const start = { x: 35, y: 100, w: 320, h: 280 }
    const spot = stepOff(start, things, sizes, view)
    const box = { ...start, ...spot }
    expect(inside(box, view)).toBe(true)
    expect(covered(box, things)).toBeLessThanOrEqual(covered(start, things))
    // The corner of the view has the fewest, and nothing nearer the middle beats it.
    expect(covered(box, things)).toBeLessThanOrEqual(covered({ ...start, x: 35 + 24, y: 100 + 24 }, things))
  })

  it('a thing larger than the view needs only its top-left inside', () => {
    const sizes = createSizeBook()
    const start = { x: -300, y: -50, w: 900, h: 900 }
    const spot = stepOff(start, [], sizes, view)
    expect(spot.x).toBeGreaterThanOrEqual(view.x)
    expect(spot.y).toBeGreaterThanOrEqual(view.y)
    expect(spot.x).toBeLessThan(view.x + view.w)
    expect(spot.y).toBeLessThan(view.y + view.h)
  })

  it('still steps down and right first, as without a view', () => {
    const sizes = createSizeBook()
    sizes.set('a', { w: 240, h: 80 })
    const spot = stepOff({ x: 20, y: 40, w: 240, h: 80 }, [card('a', 20, 40)], sizes, view)
    expect(spot).toEqual({ x: 20 + 48, y: 40 + 48 })
  })
})

