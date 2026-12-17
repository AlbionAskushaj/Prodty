import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { addThing, fallThings, initBoard, patchThings, raise } from './doc'
import { createBoardView } from './view'

const note = (text: string) => ({ kind: 'writing' as const, x: 0, y: 0, w: 300, text })

function fresh() {
  const doc = new Y.Doc()
  initBoard(doc, 7)
  return doc
}

describe('board view', () => {
  it('an untouched thing keeps its identity', () => {
    const doc = fresh()
    const a = addThing(doc, note('a'))
    const b = addThing(doc, note('b'))
    const view = createBoardView(doc)
    const before = view.getSnapshot()
    patchThings(doc, { [a]: { x: 40 } })
    const after = view.getSnapshot()
    expect(after.byId.get(b)).toBe(before.byId.get(b))
    expect(after.byId.get(a)).not.toBe(before.byId.get(a))
    expect(after.byId.get(a)?.x).toBe(40)
  })

  it('splits standing and fallen, standing sorted by layer', () => {
    const doc = fresh()
    const a = addThing(doc, note('a'))
    const b = addThing(doc, note('b'))
    const c = addThing(doc, note('c'))
    raise(doc, [a], 'front')
    fallThings(doc, [b])
    const snap = createBoardView(doc).getSnapshot()
    expect(snap.things.map(t => t.id)).toEqual([c, a])
    expect(snap.fallen.map(t => t.id)).toEqual([b])
    expect(snap.meta.seed).toBe(7)
  })

  it('notifies subscribers once per transaction', () => {
    const doc = fresh()
    const a = addThing(doc, note('a'))
    const b = addThing(doc, note('b'))
    const view = createBoardView(doc)
    let calls = 0
    const stop = view.subscribe(() => { calls++ })
    patchThings(doc, { [a]: { x: 1 }, [b]: { x: 2 } })
    expect(calls).toBe(1)
    stop()
    patchThings(doc, { [a]: { x: 3 } })
    expect(calls).toBe(1)
  })
})
