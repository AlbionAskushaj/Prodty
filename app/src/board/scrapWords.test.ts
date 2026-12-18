import { describe, expect, it } from 'vitest'
import { noticePutsAway } from './scrapWords'

describe('a passing notice and his words', () => {
  const plain = { turn: 3, asks: false }

  it('puts away the words showing as it begins, when they ask nothing', () => {
    expect(noticePutsAway(null, 'Tidied up.', plain)).toBe(3)
  })

  it('keeps words that ask something, to come back after it', () => {
    expect(noticePutsAway(null, 'Tidied up.', { turn: 3, asks: true })).toBeNull()
  })

  it('puts nothing away when no words were showing', () => {
    expect(noticePutsAway(null, 'Tidied up.', null)).toBeNull()
  })

  it('puts nothing away while it stays or is followed by another: words that came meanwhile wait for it', () => {
    expect(noticePutsAway('Tidied up.', 'That is not a picture.', { turn: 4, asks: false })).toBeNull()
    expect(noticePutsAway('Tidied up.', null, { turn: 4, asks: false })).toBeNull()
    expect(noticePutsAway(null, null, plain)).toBeNull()
  })
})
