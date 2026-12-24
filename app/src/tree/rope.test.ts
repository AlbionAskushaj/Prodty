import { describe, expect, it } from 'vitest'
import { tiedTo } from './Rope'

describe('tiedTo', () => {
  it('ends on the wood, from under it to its top', () => {
    const { turns } = tiedTo(10, -60, 20)
    expect(turns).toHaveLength(3)
    // Under is 18 below the top of the wood at -70.
    expect(turns[1]).toMatch(/^M7 -48C/)
    expect(turns[1]).toMatch(/12 -69$/)
  })
  it('never starts a turn below the knot it comes from', () => {
    expect(tiedTo(0, 0, 44).turns[0]).toMatch(/^M-8 4C/)
  })
})
