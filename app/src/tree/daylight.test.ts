import { describe, expect, it } from 'vitest'
import { forcedLight, lightAt, msToNextLight } from './daylight'

const at = (h: number, m = 0) => new Date(2026, 11, 24, h, m)

describe('the light on the stag', () => {
  it('is dawn from 6 in the morning until 6 in the evening, otherwise blue hour', () => {
    expect(lightAt(at(5, 59))).toBe('night')
    expect(lightAt(at(6))).toBe('dawn')
    expect(lightAt(at(17, 59))).toBe('dawn')
    expect(lightAt(at(18))).toBe('night')
    expect(lightAt(at(0))).toBe('night')
  })

  it('can be forced from the address', () => {
    expect(forcedLight('#dawn')).toBe('dawn')
    expect(forcedLight('#bluehour')).toBe('night')
    expect(forcedLight('')).toBeNull()
  })

  it('knows how long until it changes', () => {
    expect(msToNextLight(at(5, 59))).toBe(60_000)
    expect(msToNextLight(at(12))).toBe(6 * 3_600_000)
    expect(msToNextLight(at(18))).toBe(12 * 3_600_000)
  })
})
