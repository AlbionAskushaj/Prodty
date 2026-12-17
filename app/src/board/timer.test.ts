import { describe, expect, it } from 'vitest'
import { boiled, clampMinutes, justBoiled, label, MAX_MINUTES, MIN_MINUTES, PRESETS, remaining } from './timer'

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

  it('justBoiled is true only in the moments after it boils, so a return never chimes', () => {
    expect(justBoiled(t - 500, t)).toBe(true)
    expect(justBoiled(t - 10_000, t)).toBe(false)
    expect(justBoiled(t + 500, t)).toBe(false)
    expect(justBoiled(null, t)).toBe(false)
  })
})
