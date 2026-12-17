import { describe, expect, it } from 'vitest'
import { inMarquee, keepTurned, resizeFromCorner, scaleFromCorner, turnAbout, turnTo, widthFromSide } from './drag'

// A thing at (100, 200), 300 wide and 100 tall on screen at scale 2: 150 by 50 before scaling.
const box = { x: 100, y: 200, w: 300, h: 100 }

describe('drag', () => {
  it('scaling from a corner keeps the opposite corner still', () => {
    // Dragging the bottom-right corner out to double the size: the top-left stays.
    const se = scaleFromCorner(box, 'se', { x: 700, y: 400 }, 2)
    expect(se.x).toBeCloseTo(100, 9)
    expect(se.y).toBeCloseTo(200, 9)
    expect(se.scale).toBeCloseTo(4, 9)

    // Dragging the top-left corner in to half the size: the bottom-right stays at (400, 300).
    const nw = scaleFromCorner(box, 'nw', { x: 250, y: 250 }, 2)
    expect(nw.scale).toBeCloseTo(1, 9)
    expect(nw.x + 150).toBeCloseTo(400, 9)
    expect(nw.y + 50).toBeCloseTo(300, 9)

    // The top-right corner: the bottom-left stays at (100, 300).
    const ne = scaleFromCorner(box, 'ne', { x: 700, y: 100 }, 2)
    expect(ne.scale).toBeCloseTo(4, 9)
    expect(ne.x).toBeCloseTo(100, 9)
    expect(ne.y + 200).toBeCloseTo(300, 9)

    // The bottom-left corner: the top-right stays at (400, 200).
    const sw = scaleFromCorner(box, 'sw', { x: -200, y: 400 }, 2)
    expect(sw.scale).toBeCloseTo(4, 9)
    expect(sw.x + 600).toBeCloseTo(400, 9)
    expect(sw.y).toBeCloseTo(200, 9)

    // A pointer off the diagonal scales by how far it reaches along it.
    const off = scaleFromCorner(box, 'se', { x: 400, y: 400 }, 1)
    const along = ((300 * 300) + (200 * 100)) / ((300 * 300) + (100 * 100))
    expect(off.scale).toBeCloseTo(along, 9)
  })

  it('scale stops at 0.2', () => {
    const tiny = scaleFromCorner(box, 'se', { x: 101, y: 201 }, 2)
    expect(tiny.scale).toBe(0.2)
    // Still from the kept corner.
    expect(tiny.x).toBeCloseTo(100, 9)
    expect(tiny.y).toBeCloseTo(200, 9)
    const flipped = scaleFromCorner(box, 'nw', { x: 900, y: 900 }, 2)
    expect(flipped.scale).toBe(0.2)
    // 0.2 is a tenth of 2, so the box is 30 by 10 and its bottom-right is still (400, 300).
    expect(flipped.x + 30).toBeCloseTo(400, 9)
    expect(flipped.y + 10).toBeCloseTo(300, 9)
  })

  it('widening from the west side moves x and keeps the east edge', () => {
    // The east edge is at 400. Pulling the west side to 0 makes it 400 on screen, 200 at scale 2.
    const west = widthFromSide(box, 'w', { x: 0, y: 250 }, 2)
    expect(west.w).toBeCloseTo(200, 9)
    expect(west.x).toBeCloseTo(0, 9)
    expect(west.x + west.w * 2).toBeCloseTo(400, 9)

    // The east side keeps x and the west edge.
    const east = widthFromSide(box, 'e', { x: 500, y: 9999 }, 2)
    expect(east.x).toBe(100)
    expect(east.w).toBeCloseTo(200, 9)
  })

  it('width stops at 80', () => {
    const east = widthFromSide(box, 'e', { x: 110, y: 250 }, 1)
    expect(east.w).toBe(80)
    expect(east.x).toBe(100)
    const west = widthFromSide(box, 'w', { x: 1000, y: 250 }, 2)
    expect(west.w).toBe(80)
    // 80 wide at scale 2 ends at the same east edge, 400.
    expect(west.x).toBeCloseTo(240, 9)
  })

  it('turnTo is 0 straight up, 90 to the right, and snaps to 15 when asked', () => {
    const c = { x: 50, y: 50 }
    expect(turnTo(c, { x: 50, y: -100 }, false)).toBeCloseTo(0, 9)
    expect(turnTo(c, { x: 300, y: 50 }, false)).toBeCloseTo(90, 9)
    expect(turnTo(c, { x: -300, y: 50 }, false)).toBeCloseTo(-90, 9)
    expect(Math.abs(turnTo(c, { x: 50, y: 400 }, false))).toBeCloseTo(180, 9)
    // A point so many degrees round from straight up. Snapping goes to the nearest 15.
    const at = (deg: number) => ({ x: c.x + Math.sin((deg * Math.PI) / 180) * 100, y: c.y - Math.cos((deg * Math.PI) / 180) * 100 })
    expect(turnTo(c, at(20), false)).toBeCloseTo(20, 9)
    expect(turnTo(c, at(20), true)).toBe(15)
    expect(turnTo(c, at(23), true)).toBe(30)
    expect(turnTo(c, at(-37), true)).toBe(-30)
    expect(turnTo(c, at(5), true)).toBe(0)
  })

  it('the marquee takes whatever it touches and nothing else', () => {
    const things = [
      { id: 'inside', box: { x: 10, y: 10, w: 20, h: 20 } },
      { id: 'across the edge', box: { x: 90, y: 40, w: 50, h: 20 } },
      { id: 'around it', box: { x: -100, y: -100, w: 400, h: 400 } },
      { id: 'beyond', box: { x: 150, y: 10, w: 20, h: 20 } },
      { id: 'below', box: { x: 10, y: 120, w: 20, h: 20 } },
    ]
    expect(inMarquee({ x: 0, y: 0, w: 100, h: 100 }, things)).toEqual(['inside', 'across the edge', 'around it'])
    // A marquee drawn up and to the left is the same box.
    expect(inMarquee({ x: 100, y: 100, w: -100, h: -100 }, things)).toEqual(['inside', 'across the edge', 'around it'])
    expect(inMarquee({ x: 500, y: 500, w: 10, h: 10 }, things)).toEqual([])
  })

  it('a turned thing scaled from a corner keeps its turned opposite corner still', () => {
    const turn = 30
    const mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
    const kept = turnAbout({ x: box.x, y: box.y }, mid, turn)
    // The pointer, in the thing's own unturned frame, at its doubled bottom-right corner.
    const next = scaleFromCorner(box, 'se', { x: 700, y: 400 }, 2)
    const now = { x: next.x, y: next.y, w: box.w * 2, h: box.h * 2 }
    const shift = keepTurned(box, now, { x: box.x, y: box.y }, turn)
    const moved = { x: now.x + shift.x, y: now.y + shift.y, w: now.w, h: now.h }
    const after = turnAbout({ x: moved.x, y: moved.y }, { x: moved.x + moved.w / 2, y: moved.y + moved.h / 2 }, turn)
    expect(after.x).toBeCloseTo(kept.x, 9)
    expect(after.y).toBeCloseTo(kept.y, 9)
  })

  it('an area resizes freely from a corner, the opposite corner still', () => {
    const area = { x: 0, y: 0, w: 400, h: 300 }
    expect(resizeFromCorner(area, 'se', { x: 600, y: 350 })).toEqual({ x: 0, y: 0, w: 600, h: 350 })
    expect(resizeFromCorner(area, 'nw', { x: 100, y: -50 })).toEqual({ x: 100, y: -50, w: 300, h: 350 })
    // Never smaller than 80 either way, and never turned inside out.
    expect(resizeFromCorner(area, 'ne', { x: -900, y: 900 })).toEqual({ x: 0, y: 220, w: 80, h: 80 })
  })
})
