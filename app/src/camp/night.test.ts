import { describe, expect, it } from 'vitest'
import { askedNight, nightKind, nightNumber, tonight } from './night'

const evening = (n: number, hour = 21) => new Date(2026, 0, 1 + n, hour)
const many = Array.from({ length: 4000 }, (_, n) => nightKind(evening(n), 99))

describe('the kind of night', () => {
  it('is odd about one night in six, and visited about one in four of those', () => {
    const odd = many.filter((k) => k !== 'clear')
    expect(odd.length / many.length).toBeGreaterThan(0.13)
    expect(odd.length / many.length).toBeLessThan(0.2)
    const visited = odd.filter((k) => k === 'visitor').length / odd.length
    expect(visited).toBeGreaterThan(0.18)
    expect(visited).toBeLessThan(0.32)
  })

  it('is never odd two nights in a row', () => {
    expect(many.some((k, n) => k !== 'clear' && many[n + 1] !== undefined && many[n + 1] !== 'clear')).toBe(false)
  })

  it('never keeps anyone waiting more than two months', () => {
    let gap = 0
    let longest = 0
    for (const k of many) longest = Math.max(longest, (gap = k === 'clear' ? gap + 1 : 0))
    expect(longest).toBeLessThan(62)
  })

  it('lasts from noon to noon, whatever the time', () => {
    for (let n = 0; n < 400; n++) {
      const same = [evening(n, 12), evening(n, 23), evening(n + 1, 0), evening(n + 1, 11)].map(nightNumber)
      expect(new Set(same).size).toBe(1)
      expect(nightNumber(evening(n + 1, 12))).toBe(same[0] + 1)
    }
  })

  it('is always clear on the first two nights', () => {
    const odd = many.findIndex((k) => k !== 'clear')
    expect(nightKind(evening(odd), 0)).toBe('clear')
    expect(nightKind(evening(odd), 1)).toBe('clear')
    expect(nightKind(evening(odd), 2)).not.toBe('clear')
  })

  it('can be asked for in the address', () => {
    expect(askedNight({ search: '?night=visitor', hash: '' })).toBe('visitor')
    expect(askedNight({ search: '?a=1&night=shadow', hash: '' })).toBe('shadow')
    expect(askedNight({ search: '', hash: '#visitor' })).toBe('visitor')
    expect(askedNight({ search: '?night=party', hash: '' })).toBe(null)
    expect(askedNight({ search: '', hash: '#reset' })).toBe(null)
    expect(askedNight({ search: '', hash: '' })).toBe(null)
  })

  it('counts the nights since he was woken', () => {
    const odd = many.findIndex((k, n) => n > 5 && k !== 'clear')
    const plain = { search: '', hash: '' }
    expect(tonight(evening(odd), evening(odd - 1), plain)).toBe('clear')
    expect(tonight(evening(odd), evening(odd - 2), plain)).not.toBe('clear')
    expect(tonight(evening(odd), evening(odd), { search: '?night=visitor', hash: '' })).toBe('visitor')
  })
})
