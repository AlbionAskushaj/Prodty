import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { createUndo, fallThings, initBoard, readMeta } from './doc'
import { seedBoard } from './seed'
import { createBoardView } from './view'

function fresh() {
  const doc = new Y.Doc()
  initBoard(doc, 7)
  return doc
}

const standing = (doc: Y.Doc) => createBoardView(doc).getSnapshot().things

const quiz = {
  title: 'Study for the quiz',
  note: 'Chapters one to three. The professor said to focus on chapter three.',
  said: 'i have a quiz thursday, need to study ch 1-3, prof said focus on ch 3',
}

describe('seedBoard', () => {
  it('gives the seeded cards fixed ids', () => {
    const doc = fresh()
    seedBoard(doc, quiz)
    expect(standing(doc).map((t) => t.id).sort()).toEqual(['seed-note', 'seed-said'])
  })

  it('two tabs seeding the same board at once end with one note and one said card', () => {
    const a = fresh()
    const b = new Y.Doc()
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
    seedBoard(a, quiz)
    seedBoard(b, quiz)
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b))
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
    for (const doc of [a, b]) {
      const things = standing(doc)
      expect(things).toHaveLength(2)
      expect(things.filter((t) => t.kind === 'card' && t.text === quiz.note)).toHaveLength(1)
      expect(things.filter((t) => t.kind === 'card' && t.text === quiz.said)).toHaveLength(1)
    }
  })

  it('puts the note and the original words on cards', () => {
    const doc = fresh()
    seedBoard(doc, quiz)
    const things = standing(doc)
    expect(things).toHaveLength(2)
    const [note, said] = things
    expect(note.kind).toBe('card')
    expect(said.kind).toBe('card')
    if (note.kind !== 'card' || said.kind !== 'card') return
    expect(note.text).toBe(quiz.note)
    expect([note.x, note.y]).toEqual([0, 0])
    expect(note.color).toBe('plain')
    expect(said.text).toBe(quiz.said)
    expect([said.x, said.y]).toEqual([280, 30])
    expect(said.color).toBe('gold')
    for (const card of things) {
      expect(card.w).toBe(240)
      expect(Math.abs(card.turn)).toBeLessThanOrEqual(2.5)
    }
    expect(readMeta(doc).seeded).toBe(true)
  })

  it('skips the words when they are just the title', () => {
    const doc = fresh()
    seedBoard(doc, { title: 'Email the registrar', note: 'About the transcript.', said: 'Email the registrar' })
    const things = standing(doc)
    expect(things).toHaveLength(1)
    expect(things[0].kind === 'card' && things[0].text).toBe('About the transcript.')
  })

  it('seeds once', () => {
    const doc = fresh()
    seedBoard(doc, quiz)
    fallThings(doc, standing(doc).map((t) => t.id))
    seedBoard(doc, quiz)
    expect(standing(doc)).toHaveLength(0)
  })

  it('is not an undo step', () => {
    const doc = fresh()
    const undo = createUndo(doc)
    seedBoard(doc, quiz)
    expect(undo.undoStack.length).toBe(0)
  })
})
