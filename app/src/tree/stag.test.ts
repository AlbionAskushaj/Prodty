import { describe, expect, it } from 'vitest'
import { FLAME, PARCH, STAG, crowd, fit } from './stag'
import type { Size } from './types'

const sizes: Size[] = ['wide', 'phone']

describe('the stag, measured', () => {
  it('has plenty of boughs, every one inside the scene', () => {
    for (const size of sizes) {
      const { w, h, boughs } = STAG[size]
      expect(boughs.length).toBeGreaterThanOrEqual(50)
      for (const b of boughs) {
        expect(b.x > 0 && b.x < w && b.y > 0 && b.y < h).toBe(true)
      }
      expect(FLAME[size][0]).toBeLessThan(w)
    }
  })

  it('opens a narrow laptop window where most boughs are', () => {
    const scene = { w: 1000, h: 900, keepClear: [], boughs: [100, 600, 650, 700, 750].map((x) => ({ x, y: 100, wood: 10 })) }
    expect(crowd(scene, 200)).toBe(575)
    expect(crowd(scene, 2000)).toBe(0)
    const half = fit('wide', 960, 1040)
    expect(half.left).toBeGreaterThanOrEqual(0)
    expect(half.left).toBeLessThanOrEqual(1592 * half.scale - 960)
  })

  it('keeps each parchment writing area on the sheet', () => {
    for (const p of Object.values(PARCH)) {
      expect(p.left + p.width).toBeLessThan(1)
      expect(p.top).toBeGreaterThan(0.2)
      expect(p.top).toBeLessThan(0.48)
    }
  })

  it('fills a wide window and opens a phone at the foot', () => {
    const wide = fit('wide', 1440, 900)
    expect(1592 * wide.scale).toBeGreaterThanOrEqual(1440)
    expect(900 * wide.scale).toBeGreaterThanOrEqual(900)
    const phone = fit('phone', 390, 844)
    expect(phone).toEqual({ scale: 1, left: 0, top: 934 })
    // A phone-width window taller than the whole picture is still filled.
    expect(fit('phone', 390, 2000).scale * 1778).toBeGreaterThanOrEqual(2000)
  })
})
