import { describe, expect, it } from 'vitest'
import { boxFit, cardsFit, heldBig, isBigPeek, listFit, ownContent, progressOf, wrapLines } from './Glimpse'

describe('wrapLines', () => {
  it('counts the lines words need', () => {
    expect(wrapLines('Call the bakery', 200, 16)).toBe(1)
    expect(wrapLines('Ask Priya for the logo files', 100, 16)).toBeGreaterThan(1)
  })
  it('counts a word too long for one line as more than one', () => {
    expect(wrapLines('Antidisestablishmentarianism', 70, 16)).toBeGreaterThan(1)
  })
})

describe('isBigPeek', () => {
  const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `${i}`, text: 'a', done: false }))
  it('gives a long sheet to what has most on it', () => {
    expect(isBigPeek({ kind: 'list', thing: 't', items: items(3) })).toBe(true)
    expect(isBigPeek({ kind: 'picture', thumb: 'x' })).toBe(true)
    expect(isBigPeek({ kind: 'words', text: 'short' })).toBe(false)
    expect(isBigPeek(null)).toBe(false)
  })
})

describe('progressOf', () => {
  it('prefers the board count, which covers every list on it', () => {
    const peek = { kind: 'list' as const, thing: 't', items: [{ id: 'a', text: 'a', done: true }] }
    expect(progressOf({ done: 2, total: 5 }, peek)).toEqual({ done: 2, total: 5 })
    expect(progressOf(null, peek)).toEqual({ done: 1, total: 1 })
    expect(progressOf({ done: 0, total: 0 }, null)).toBeNull()
  })
})

describe('listFit', () => {
  it('draws the whole list when it fits, with no dots', () => {
    expect(listFit(3, 45, 14)).toEqual({ shown: 3, more: false })
  })
  it('keeps room for dots under a shortened list', () => {
    expect(listFit(5, 45, 14)).toEqual({ shown: 2, more: true })
  })
  it('writes nothing rather than a sliced line', () => {
    expect(listFit(4, 12, 14)).toEqual({ shown: 0, more: false })
  })
})

describe('boxFit', () => {
  it('gives the dots the place of a box', () => {
    expect(boxFit(9, 70, 11)).toEqual({ shown: 5, more: true })
    expect(boxFit(4, 70, 14)).toEqual({ shown: 4, more: false })
  })
})

describe('a size held while the screen is open', () => {
  const list = (done: boolean) => ownContent('Taxes', undefined, { kind: 'list', thing: 't', items: [{ id: 'a', text: 'Send', done }] })
  it('stays when only the others change, or a line is ticked', () => {
    expect(heldBig({ own: list(false), big: false }, list(true), true)).toBe(false)
  })
  it('is asked afresh when its own content changes', () => {
    expect(heldBig({ own: list(false), big: false }, ownContent('Taxes 2', undefined, null), true)).toBe(true)
    expect(heldBig(undefined, list(false), true)).toBe(true)
  })
})

describe('cardsFit', () => {
  it('writes on the cards only when none would be cut', () => {
    expect(cardsFit(['Atlas', 'Choir'], 130, 10)).toBe(true)
    expect(cardsFit(['The problem', 'What I tried', 'What worked', 'Ask me'], 130, 10)).toBe(false)
  })
})
