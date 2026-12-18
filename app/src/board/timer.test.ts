import { describe, expect, it } from 'vitest'
import { boiled, clampMinutes, label, MAX_MINUTES, MIN_MINUTES, PRESETS, remaining, setterScale, shouldSound, toWatch } from './timer'
import type { Thing } from './types'

describe('the kettle clock', () => {
  const t = 1_800_000_000_000

  it('remaining is null until started, and never negative', () => {
    expect(remaining(null, t)).toBeNull()
    expect(remaining(t + 5000, t)).toBe(5000)
    expect(remaining(t - 5000, t)).toBe(0)
  })

  it('boiled once the time has passed', () => {
    expect(boiled(null, t)).toBe(false)
    expect(boiled(t + 1, t)).toBe(false)
    expect(boiled(t, t)).toBe(true)
    expect(boiled(t - 60_000, t)).toBe(true)
  })

  it.each([
    [760000, '12:40'],
    [5000, '0:05'],
    [3900000, '1:05:00'],
    [0, '0:00'],
    [4200, '0:05'],
  ])('label(%i) is %s', (ms, words) => {
    expect(label(ms)).toBe(words)
  })

  it('clampMinutes keeps to 1..180 and whole minutes', () => {
    expect(MIN_MINUTES).toBe(1)
    expect(MAX_MINUTES).toBe(180)
    expect(PRESETS).toEqual([5, 15, 25, 45])
    expect(clampMinutes(0)).toBe(1)
    expect(clampMinutes(-4)).toBe(1)
    expect(clampMinutes(181)).toBe(180)
    expect(clampMinutes(24.6)).toBe(25)
    expect(clampMinutes(Number.NaN)).toBe(25)
  })
})

describe('which kettles sound', () => {
  const t = 1_800_000_000_000
  const kettle = (id: string, endsAt: number | null, fallen = false): Thing =>
    ({ id, kind: 'timer', x: 0, y: 0, w: 140, scale: 1, turn: 0, layer: 0, color: 'plain', by: 'me', at: '', minutes: 1, endsAt, ...(fallen ? { fallen: { by: 'me', at: '' } } : {}) }) as Thing

  it('a kettle found already boiled is never watched', () => {
    expect(toWatch([kettle('a', t - 1), kettle('b', t)], t)).toEqual([])
  })

  it('a kettle going is watched once, to sound when its time comes', () => {
    const [w, ...rest] = toWatch([kettle('a', t + 60_000)], t)
    expect(rest).toEqual([])
    expect(w.key).toBe(`a@${t + 60_000}`)
    expect(w.delay).toBeGreaterThanOrEqual(60_000)
    expect(shouldSound(t + 60_000, t + 60_000 + 20, w.key, new Set())).toBe(true)
  })

  it('one that boils 61 seconds late (a laptop that slept) stays silent, 59 does not', () => {
    expect(shouldSound(t, t + 61_000, 'a@1', new Set())).toBe(false)
    expect(shouldSound(t, t + 59_000, 'a@1', new Set())).toBe(true)
  })

  it('the same key sounds once', () => {
    const sounded = new Set(['a@1'])
    expect(shouldSound(t, t + 100, 'a@1', sounded)).toBe(false)
  })

  it('one stopped, fallen or with no end is not watched, so it never sounds', () => {
    expect(toWatch([kettle('a', null), kettle('b', t + 5000, true)], t)).toEqual([])
  })

  it('two kettles boiling together are each watched', () => {
    expect(toWatch([kettle('a', t + 5000), kettle('b', t + 5000)], t).map((w) => w.key)).toEqual([`a@${t + 5000}`, `b@${t + 5000}`])
  })
})

describe('setterScale', () => {
  it('never draws smaller than normal size, and grows to hold it, up to a cap', () => {
    expect(setterScale(1, 1)).toBe(1)
    expect(setterScale(2, 1)).toBe(1)
    expect(setterScale(0.66, 1)).toBeCloseTo(1 / 0.66)
    expect(setterScale(0.1, 1)).toBe(2.5)
  })
})

