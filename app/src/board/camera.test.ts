import { describe, it, expect } from 'vitest'
import {
  MIN_ZOOM, MAX_ZOOM, toScreen, toWorld, panBy, zoomAt, fit, clampToSheet, keepInView, between, worldTransform, clearFrame, fitClear,
  type Camera,
} from './camera'

describe('camera', () => {
  it('toWorld undoes toScreen', () => {
    const cam: Camera = { x: 120, y: -80, z: 2.5 }
    const p = { x: 333, y: -41 }
    const back = toWorld(cam, toScreen(cam, p))
    expect(back.x).toBeCloseTo(333, 6)
    expect(back.y).toBeCloseTo(-41, 6)
    expect(toScreen(cam, { x: 120, y: -80 })).toEqual({ x: 0, y: 0 })
  })

  it('panBy moves by screen pixels divided by zoom, without touching the old camera', () => {
    const cam: Camera = { x: 10, y: 10, z: 2 }
    expect(panBy(cam, 20, -40)).toEqual({ x: 0, y: 30, z: 2 })
    expect(cam).toEqual({ x: 10, y: 10, z: 2 })
  })

  it('zoomAt keeps the point under the pointer still', () => {
    const cam: Camera = { x: 50, y: 70, z: 1 }
    const at = { x: 300, y: 200 }
    const after = zoomAt(cam, at, 1.7)
    const a = toWorld(cam, at)
    const b = toWorld(after, at)
    expect(after.z).toBeCloseTo(1.7, 9)
    expect(b.x).toBeCloseTo(a.x, 6)
    expect(b.y).toBeCloseTo(a.y, 6)
  })

  it('zoom stops at MIN_ZOOM and MAX_ZOOM', () => {
    const cam: Camera = { x: 0, y: 0, z: 1 }
    expect(zoomAt(cam, { x: 10, y: 10 }, 1000).z).toBe(MAX_ZOOM)
    expect(zoomAt(cam, { x: 10, y: 10 }, 0.0001).z).toBe(MIN_ZOOM)
    const top = zoomAt(cam, { x: 10, y: 10 }, 1000)
    expect(toWorld(top, { x: 10, y: 10 }).x).toBeCloseTo(10, 6)
  })

  it('fit centres the box and never zooms past maxZoom', () => {
    const view = { w: 1440, h: 900 }
    const cam = fit({ x: 500, y: 300, w: 100, h: 100 }, view)
    expect(cam.z).toBe(1)
    const c = toScreen(cam, { x: 550, y: 350 })
    expect(c.x).toBeCloseTo(720, 6)
    expect(c.y).toBeCloseTo(450, 6)
    expect(fit({ x: 0, y: 0, w: 100, h: 100 }, view, 80, 2).z).toBe(2)
  })

  it('fit shrinks a big box to leave the padding', () => {
    // 2000 wide in 1440 with 80 each side: (1440 - 160) / 2000 = 0.64
    const cam = fit({ x: 0, y: 0, w: 2000, h: 100 }, { w: 1440, h: 900 })
    expect(cam.z).toBeCloseTo(0.64, 9)
  })

  it('clampToSheet lets the view reach the edge but not leave', () => {
    const sheet = { x: 0, y: 0, w: 1000, h: 800 }
    const view = { w: 400, h: 300 }
    // centre of view is x + 200, y + 150 at z 1
    expect(clampToSheet({ x: -5000, y: -5000, z: 1 }, sheet, view)).toEqual({ x: -200, y: -150, z: 1 })
    expect(clampToSheet({ x: 5000, y: 5000, z: 1 }, sheet, view)).toEqual({ x: 800, y: 650, z: 1 })
    const inside = { x: 100, y: 100, z: 1 }
    expect(clampToSheet(inside, sheet, view)).toEqual(inside)
    // zoomed out to 0.5 the view is 800 wide, so its centre is x + 400
    expect(clampToSheet({ x: 9999, y: 0, z: 0.5 }, sheet, view).x).toBe(600)
  })

  it('clampToSheet hands back the same camera when nothing has to move', () => {
    // 0.1 + 65 - 65 is not exactly 0.1 in floating point, so comparing corners would make a new camera
    const cam: Camera = { x: 0.1, y: 0.2, z: 3 }
    expect(clampToSheet(cam, { x: -1600, y: -1600, w: 4000, h: 3200 }, { w: 390, h: 844 })).toBe(cam)
  })

  it('keepInView does nothing when the box is already visible', () => {
    const cam: Camera = { x: 0, y: 0, z: 1 }
    const out = keepInView(cam, { x: 100, y: 100, w: 50, h: 50 }, { x: 0, y: 0, w: 400, h: 300 })
    expect(out).toBe(cam)
  })

  it('keepInView moves by the least amount', () => {
    const cam: Camera = { x: 10, y: 20, z: 2 }
    // visible is 400x300 on screen; box bottom lands at screen y 340, 40 below visible's bottom
    const box = { x: 60, y: 20 + 250 / 2, w: 40, h: 45 }
    const out = keepInView(cam, box, { x: 0, y: 0, w: 400, h: 300 })
    expect(out.x).toBe(10)
    expect(out.z).toBe(2)
    expect(out.y).toBeCloseTo(20 + (40 + 24) / 2, 9)
    const wide = keepInView(cam, box, { x: 0, y: 0, w: 400, h: 300 }, 10)
    expect(wide.y).toBeCloseTo(20 + (40 + 10) / 2, 9)
  })

  it('keepInView pulls a box above or left of the view back in', () => {
    const cam: Camera = { x: 100, y: 100, z: 1 }
    // box at world (90, 90) sits 10 px up and left of the view's corner
    const out = keepInView(cam, { x: 90, y: 90, w: 20, h: 20 }, { x: 0, y: 0, w: 400, h: 300 })
    expect(out.x).toBe(100 - (10 + 24))
    expect(out.y).toBe(100 - (10 + 24))
  })

  it('between ends at its ends', () => {
    const a: Camera = { x: 0, y: 0, z: 0.5 }
    const b: Camera = { x: 100, y: 200, z: 2 }
    expect(between(a, b, 0)).toEqual(a)
    expect(between(a, b, 1)).toEqual(b)
    const mid = between(a, b, 0.5)
    expect(mid.x).toBe(50)
    expect(mid.y).toBe(100)
    expect(mid.z).toBeCloseTo(1, 9)
  })

  it('worldTransform writes the css the world element needs', () => {
    expect(worldTransform({ x: 10, y: 20, z: 2 })).toBe('translate(-20px, -40px) scale(2)')
  })

  it('clearFrame on a wide screen keeps clear of the leaf buttons, the tool column, the small map and his line', () => {
    expect(clearFrame({ w: 1440, h: 900 }, true)).toEqual({ x: 150, y: 64, w: 1440 - 150 - 204, h: 900 - 64 - 64 })
  })

  it('clearFrame on a phone keeps clear of the top buttons and the bottom row', () => {
    expect(clearFrame({ w: 390, h: 844 }, false)).toEqual({ x: 12, y: 68, w: 390 - 24, h: 844 - 68 - 64 })
  })

  it('clearFrame never has a negative size on a tiny view', () => {
    const f = clearFrame({ w: 100, h: 80 }, true)
    expect(f.w).toBe(0)
    expect(f.h).toBe(0)
  })
  it('fitClear centres a box in the clear frame, not the whole screen', () => {
    const view = { w: 1440, h: 900 }
    const box = { x: 0, y: 0, w: 520, h: 160 }
    const cam = fitClear(box, view, true, 24, 1)
    const f = clearFrame(view, true)
    expect(cam.z).toBe(1)
    const mid = toScreen(cam, { x: 260, y: 80 })
    expect(mid.x).toBeCloseTo(f.x + f.w / 2)
    expect(mid.y).toBeCloseTo(f.y + f.h / 2)
  })

  it('fitClear zooms so the box and its pad fit inside the clear frame', () => {
    const view = { w: 390, h: 844 }
    const box = { x: -100, y: 50, w: 1000, h: 400 }
    const cam = fitClear(box, view, false, 12, 1)
    const f = clearFrame(view, false)
    expect(cam.z).toBeCloseTo((f.w - 24) / 1000)
    const tl = toScreen(cam, { x: box.x, y: box.y })
    const br = toScreen(cam, { x: box.x + box.w, y: box.y + box.h })
    expect(tl.x).toBeCloseTo(f.x + 12)
    expect(br.x).toBeCloseTo(f.x + f.w - 12)
    expect(tl.y).toBeGreaterThanOrEqual(f.y + 12)
    expect(br.y).toBeLessThanOrEqual(f.y + f.h - 12)
  })

  it('fitClear never zooms in past maxZoom', () => {
    const cam = fitClear({ x: 0, y: 0, w: 10, h: 10 }, { w: 1440, h: 900 }, true, 24, 1)
    expect(cam.z).toBe(1)
  })
})
