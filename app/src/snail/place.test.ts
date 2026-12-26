import { describe, expect, it } from 'vitest'
import { aboveLetter, besideLetter, overlap, search } from './place'
import type { Fit, Rect } from './place'

const rect = (left: number, top: number, width: number, height: number): Rect => ({ left, top, width, height })
const wide: Fit = { view: { width: 1440, height: 900, top: 0 }, note: { width: 276, height: 128 }, snail: { width: 82, height: 46, dx: 18, sink: 4 } }
const phone: Fit = { view: { width: 390, height: 844, top: 0 }, note: { width: 272, height: 123 }, snail: { width: 76, height: 54, dx: 166, sink: 1 } }

describe('the letter', () => {
  it('sits right of the letter on a wide screen', () => {
    expect(besideLetter(wide, rect(450, 766, 540, 98))).toEqual({ x: 1014, y: 696 })
  })
  it('sits above the letter on a phone, and stays above a letter that grows', () => {
    expect(aboveLetter(phone, rect(20, 704, 350, 104))).toEqual({ x: 30, y: 575 })
    expect(aboveLetter(phone, rect(20, 600, 350, 208))?.y).toBe(471)
  })
  it('is not shown when there is no room under the top of the screen', () => {
    expect(aboveLetter({ ...phone, view: { width: 390, height: 844, top: 300 } }, rect(20, 400, 350, 104))).toBeNull()
  })
  it('goes above when the right has no room', () => {
    const fit = { ...wide, view: { width: 900, height: 700, top: 0 } }
    const at = besideLetter(fit, rect(180, 566, 540, 98))
    expect(at && at.y + 128).toBeLessThanOrEqual(566)
  })
})

describe('finding open ground', () => {
  const covers = (at: { x: number; y: number }, thing: Rect) => overlap(rect(at.x, at.y, 276, 128), thing) + overlap(rect(at.x + 18, at.y - 42, 82, 46), thing)
  it('takes the wanted spot when it is free', () => {
    expect(search(wide, { x: 500, y: 300 }, [], [])).toEqual({ x: 500, y: 300 })
  })
  it('keeps off what must not be covered, snail and all', () => {
    const wizard = rect(400, 200, 400, 300)
    const at = search(wide, { x: 500, y: 300 }, [wizard], [])!
    expect(covers(at, wizard)).toBe(0)
  })
  it('keeps off a leaf when there is room not to, and stays on the screen', () => {
    const leaf = rect(520, 320, 40, 40)
    const at = search(wide, { x: 2000, y: -50 }, [], [{ rect: leaf, weight: 1000 }])!
    expect(at.x + 276).toBeLessThanOrEqual(1440)
    expect(at.y - 42).toBeGreaterThanOrEqual(0)
    expect(covers(search(wide, { x: 500, y: 300 }, [], [{ rect: leaf, weight: 1000 }])!, leaf)).toBe(0)
  })
  it('gives nothing when everything is taken', () => {
    expect(search(wide, { x: 0, y: 0 }, [rect(0, 0, 1440, 900)], [])).toBeNull()
  })
})
