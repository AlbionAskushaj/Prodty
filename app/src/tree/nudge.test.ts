import { describe, expect, it } from 'vitest'
import { nudge } from './nudge'

const tag = { left: 100, right: 200, top: 100, bottom: 124 }

describe('where a name tag hangs', () => {
  it('stays put where it covers nothing', () => {
    expect(nudge(tag, [], 390)).toEqual({ x: 0, y: 0 })
  })
  it('moves off another board’s writing', () => {
    const title = { left: 90, right: 150, top: 105, bottom: 120 }
    const by = nudge(tag, [title], 390)
    expect(tag.left + by.x >= title.right || tag.top + by.y >= title.bottom).toBe(true)
  })
  it('never leaves the screen to do it', () => {
    const by = nudge({ ...tag, left: -20, right: 80 }, [], 390)
    expect(by.x).toBe(26)
  })
})
