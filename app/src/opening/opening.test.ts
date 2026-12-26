import { describe, expect, it } from 'vitest'
import { withoutOpening } from './address'
import { handoverDue } from './rules'

const at = (search: string, hash = '') => withoutOpening({ pathname: '/p/', search, hash })

describe('asking for the opening again', () => {
  it('takes only its own part out of the address', () => {
    expect(at('', '#opening')).toBe('/p/')
    expect(at('?night=shadow', '#opening')).toBe('/p/?night=shadow')
    expect(at('?opening&a=1', '#visitor')).toBe('/p/?a=1#visitor')
    expect(at('', '#reset')).toBeNull()
    expect(at('')).toBeNull()
  })
})

describe('leaving the fire', () => {
  it('waits for his line to be read, then for his answer, but not for long', () => {
    expect(handoverDue(5, true)).toBe(false)
    expect(handoverDue(7.5, true)).toBe(true)
    expect(handoverDue(7.5, false)).toBe(false)
    expect(handoverDue(8.5, false)).toBe(true)
  })
})
