import { describe, expect, it } from 'vitest'
import { closeAt, holdNote, spread } from './rules'

describe('the page waking', () => {
  it('is bare before the first breath, and the breath alone only reaches past the ember', () => {
    expect(spread(0, -1)).toBeLessThan(0)
    expect(spread(1, -1)).toBeGreaterThan(0)
    expect(spread(1, -1)).toBeLessThan(0.15)
  })
  it('goes on by itself once it is lit, without a jump, and has covered the page before the night closes in', () => {
    expect(spread(1, 0)).toBeCloseTo(spread(1, -1))
    expect(spread(1, 3)).toBeGreaterThan(spread(1, 1))
    expect(spread(1, 9)).toBe(4)
  })
  it('closes the night in from beyond the corners to the flame', () => {
    expect(closeAt(0)).toBeGreaterThan(2)
    expect(closeAt(1)).toBeCloseTo(0.02)
  })
})

describe('the note by the lantern', () => {
  it('says to press and hold, and to keep on, and is kind about letting go', () => {
    expect(holdNote(0, 0)).toBe('Press and hold the lantern')
    expect(holdNote(1, 0)).toBe('Keep holding')
    expect(holdNote(0, 2)).toBe('Hold it a little longer')
  })
})
