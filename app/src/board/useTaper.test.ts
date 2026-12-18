import { describe, expect, it } from 'vitest'
import { comeInSpot, firstSpot, freeSpot, stepAside, scrapBox, scrapPlace, scrapSide, seenIn, shouldFollow, spotsAcross, spotsBeside, TAPER_H, TAPER_W, taperBeside, taperBox, taperStart, worldFrame } from './useTaper'

const SHEET = { x: -1600, y: -1600, w: 4000, h: 3200 }

describe('where Taper stands', () => {
  it('is 200 tall, as wide as his picture allows', () => {
    expect(TAPER_H).toBe(200)
    expect(TAPER_W).toBe(101)
    expect(taperBox({ x: 5, y: 6 })).toEqual({ x: 5, y: 6, w: 101, h: 200 })
  })

  it('starts 140 to the left of the notes, a little above their top', () => {
    expect(taperStart({ x: 0, y: 0, w: 520, h: 160 }, SHEET)).toEqual({ x: -140 - TAPER_W, y: -20 })
  })

  it('starts at (-180, 120) on an empty board', () => {
    expect(taperStart(null, SHEET)).toEqual({ x: -180, y: 120 })
  })

  it('stands 60 to the left of a thing, or to its right at the sheet edge', () => {
    expect(taperBeside({ x: 900, y: 400, w: 240, h: 80 }, 60, SHEET)).toEqual({ x: 900 - 60 - TAPER_W, y: 380 })
    expect(taperBeside({ x: -1550, y: 0, w: 240, h: 80 }, 60, SHEET)).toEqual({ x: -1550 + 240 + 60, y: -20 })
  })

  it('follows a thing more than 700 from him', () => {
    const view = { x: -2000, y: -2000, w: 6000, h: 6000 }
    expect(shouldFollow({ x: 0, y: 0 }, { x: 600, y: 0, w: 100, h: 100 }, view)).toBe(false)
    expect(shouldFollow({ x: 0, y: 0 }, { x: 900, y: 0, w: 100, h: 100 }, view)).toBe(true)
  })

  it('follows a thing near him when he is not wholly on screen', () => {
    expect(shouldFollow({ x: 0, y: 0 }, { x: 200, y: 0, w: 100, h: 100 }, { x: 50, y: -500, w: 1000, h: 1000 })).toBe(true)
  })

  it('comes into view at the left-middle of the clear frame', () => {
    const at = comeInSpot({ x: 100, y: 50, z: 2 }, { x: 150, y: 64, w: 1000, h: 772 })
    expect(at.x).toBeCloseTo(100 + (150 + 24) / 2)
    expect(at.y).toBeCloseTo(50 + (64 + 386) / 2 - TAPER_H / 2)
  })
})

describe('his first spot', () => {
  const clear = { x: 12, y: 68, w: 366, h: 712 }
  const notes = { x: 0, y: 0, w: 520, h: 160 }
  // A phone's first view of the notes: they fill its width.
  const cam = { x: -36, y: -560, z: 0.66 }

  it('is beside the notes when that is in the view', () => {
    const wideCam = { x: -460, y: -380, z: 1 }
    const start = taperStart(notes, SHEET)
    expect(seenIn(start, wideCam, { x: 150, y: 64, w: 1086, h: 772 })).toBe(true)
    expect(firstSpot(start, notes, wideCam, { x: 150, y: 64, w: 1086, h: 772 })).toEqual(start)
  })

  it('is under the notes on a narrow screen with no room beside them', () => {
    const start = taperStart(notes, SHEET)
    expect(seenIn(start, cam, clear)).toBe(false)
    const at = firstSpot(start, notes, cam, clear)
    expect(at).toEqual({ x: 0, y: 220 })
    expect(seenIn(at, cam, clear)).toBe(true)
  })

  it('comes into view anywhere else', () => {
    const far = { x: 5000, y: 5000, z: 1 }
    expect(firstSpot(taperStart(notes, SHEET), notes, far, clear)).toEqual(comeInSpot(far, clear))
  })
})

describe('where his scrap goes', () => {
  const view = { w: 1440, h: 900 }
  const clear = { x: 150, y: 64, w: 1086, h: 772 }

  it('lies beside him on the paper when he is wholly on screen and the zoom is 0.5 or more', () => {
    expect(scrapPlace({ x: 600, y: 200 }, { x: 0, y: 0, z: 1 }, view, clear)).toEqual({ place: 'world', side: 'left' })
  })

  it('shows above his line when he is off screen, or the zoom is under 0.5', () => {
    expect(scrapPlace({ x: 2000, y: 200 }, { x: 0, y: 0, z: 1 }, view, clear).place).toBe('line')
    expect(scrapPlace({ x: 400, y: 200 }, { x: 0, y: 0, z: 0.4 }, view, clear).place).toBe('line')
  })

  it('flips to his right near the left edge of the view', () => {
    expect(scrapPlace({ x: 180, y: 200 }, { x: 0, y: 0, z: 1 }, view, clear).side).toBe('right')
  })
})

describe('his scrap keeps off the person\'s things', () => {
  const at = { x: 600, y: 200 }
  const size = { w: 260, h: 100 }
  const roomy = { x: -1000, y: -1000, w: 4000, h: 4000 }

  it('lies to his left, level with his lantern, or to his right, or above his head', () => {
    expect(scrapBox(at, 'left', size)).toEqual({ x: 330, y: 224, w: 260, h: 100 })
    expect(scrapBox(at, 'right', size)).toEqual({ x: 711, y: 224, w: 260, h: 100 })
    expect(scrapBox(at, 'above', size)).toEqual({ x: 600, y: 92, w: 260, h: 100 })
  })

  it('goes to his left when that is clear', () => {
    expect(scrapSide(at, size, roomy, [])).toBe('left')
  })

  it('goes above him when his left is under the controls and his right is on a thing', () => {
    const clear = { x: 400, y: -1000, w: 3000, h: 3000 }
    expect(scrapSide(at, size, clear, [{ x: 720, y: 230, w: 100, h: 50 }])).toBe('above')
  })

  it('with every place on a thing, takes the one that covers least', () => {
    const things = [
      { x: 330, y: 224, w: 50, h: 50 },
      { x: 711, y: 224, w: 100, h: 100 },
      { x: 600, y: 92, w: 20, h: 20 },
    ]
    expect(scrapSide(at, size, roomy, things)).toBe('above')
  })

  it('on a tie takes the earlier of left, right, above', () => {
    const things = [
      { x: 330, y: 224, w: 50, h: 50 },
      { x: 711, y: 224, w: 50, h: 50 },
      { x: 600, y: 92, w: 50, h: 50 },
    ]
    expect(scrapSide(at, size, roomy, things)).toBe('left')
  })

  it('reads the clear part of the screen in world terms', () => {
    // At zoom 2 from (100, 0) the screen's clear frame starts at world x 175: his left, from 230, is inside it.
    // With a thing there, his right and his head both run out of the frame, and neither covers a thing.
    const view = { w: 1440, h: 900 }
    const clear = { x: 150, y: 64, w: 1086, h: 772 }
    const cam = { x: 100, y: 0, z: 2 }
    expect(scrapPlace({ x: 500, y: 100 }, cam, view, clear, size, []).side).toBe('left')
  })

  it('with no free place, one inside the clear frame wins over one outside it, even covering more', () => {
    // As above: his left is in the frame but on a thing; his right and his head run out of the frame.
    const view = { w: 1440, h: 900 }
    const clear = { x: 150, y: 64, w: 1086, h: 772 }
    const cam = { x: 100, y: 0, z: 2 }
    expect(scrapPlace({ x: 500, y: 100 }, cam, view, clear, size, [{ x: 200, y: 100, w: 290, h: 100 }]).side).toBe('left')
    // Under the tool column a side covers nothing, and still loses to one in the frame that covers a little.
    const frame = { x: 400, y: -1000, w: 3000, h: 3000 }
    const things = [{ x: 711, y: 224, w: 20, h: 20 }, { x: 600, y: 92, w: 20, h: 20 }]
    expect(scrapSide(at, size, frame, things)).toBe('right')
  })
})

describe('where he goes to stand', () => {
  const frame = { x: 0, y: 0, w: 2000, h: 1500 }
  const box = { x: 800, y: 400, w: 240, h: 100 }

  it('beside a box: its left, its right, then under its left corner', () => {
    expect(spotsBeside(box, 60, SHEET)).toEqual([
      { x: 800 - 60 - TAPER_W, y: 380 },
      { x: 800 + 240 + 60, y: 380 },
      { x: 800, y: 400 + 100 + 60 },
    ])
  })

  it('never off the sheet', () => {
    const edge = { x: -1590, y: 0, w: 240, h: 100 }
    expect(spotsBeside(edge, 60, SHEET).every((p) => p.x >= SHEET.x)).toBe(true)
    expect(spotsBeside(edge, 60, SHEET)).toHaveLength(2)
  })

  it('takes the first spot on no thing and inside the clear frame', () => {
    const spots = spotsBeside(box, 60, SHEET)
    expect(freeSpot(spots, [box], frame)).toEqual(spots[0])
  })

  it('passes over a spot on a thing', () => {
    const spots = spotsBeside(box, 60, SHEET)
    const onLeft = { x: 600, y: 380, w: 200, h: 100 }
    expect(freeSpot(spots, [box, onLeft], frame)).toEqual(spots[1])
  })

  it('passes over a spot under the tools, outside the clear frame', () => {
    const spots = spotsBeside(box, 60, SHEET)
    const clear = { x: 700, y: 0, w: 1300, h: 1500 }
    expect(freeSpot(spots, [box], clear)).toEqual(spots[1])
  })

  it('with every spot on a thing, takes the one covering least, inside the frame before outside', () => {
    const spots = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 5000, y: 0 }]
    const things = [{ x: 0, y: 0, w: 101, h: 200 }, { x: 500, y: 0, w: 20, h: 20 }]
    expect(freeSpot(spots, things, frame)).toEqual({ x: 500, y: 0 })
  })

  it('looks all over the frame, nearest first, when beside is no good', () => {
    const across = spotsAcross(frame, { x: 900, y: 700 })
    expect(across.length).toBeGreaterThan(20)
    expect(across.every((p) => p.x >= frame.x && p.y >= frame.y && p.x + TAPER_W <= frame.x + frame.w && p.y + TAPER_H <= frame.y + frame.h)).toBe(true)
    const d = (p: { x: number; y: number }) => Math.hypot(p.x - 900, p.y - 700)
    expect(d(across[0])).toBeLessThanOrEqual(d(across[across.length - 1]))
  })

  it('reads the clear frame in world terms at a camera', () => {
    expect(worldFrame({ x: 100, y: 50, z: 2 }, { x: 150, y: 64, w: 1086, h: 772 })).toEqual({ x: 175, y: 82, w: 543, h: 386 })
  })
})

describe('when the card being written grows onto him', () => {
  const frame = { x: 0, y: 0, w: 2000, h: 1500 }
  const grown = { x: 800, y: 400, w: 240, h: 600 }

  it('stays put while the grown card does not meet him', () => {
    const at = { x: 800 - 60 - TAPER_W, y: 380 }
    expect(stepAside(at, grown, spotsBeside(grown, 60, SHEET), [grown], frame)).toBeNull()
  })

  it('once it meets him, picks a spot on no thing and inside the frame, beside the card first', () => {
    const at = { x: 820, y: 700 }
    const spots = spotsBeside(grown, 60, SHEET)
    const to = stepAside(at, grown, spots, [grown], frame)
    expect(to).toEqual(spots[0])
  })

  it('passes over spots on other things or outside the frame', () => {
    const at = { x: 820, y: 700 }
    const spots = spotsBeside(grown, 60, SHEET)
    const onLeft = { x: 500, y: 300, w: 240, h: 300 }
    const to = stepAside(at, grown, [...spots, ...spotsAcross(frame, spots[0])], [grown, onLeft], frame)
    expect(to).not.toBeNull()
    if (!to) return
    const me = taperBox(to)
    expect([grown, onLeft].some((t) => me.x < t.x + t.w && t.x < me.x + me.w && me.y < t.y + t.h && t.y < me.y + me.h)).toBe(false)
    expect(me.x >= frame.x && me.y >= frame.y && me.x + me.w <= frame.x + frame.w && me.y + me.h <= frame.y + frame.h).toBe(true)
  })

  it('stays where he is when no spot is free', () => {
    const at = { x: 820, y: 700 }
    const everything = { x: -5000, y: -5000, w: 10000, h: 10000 }
    expect(stepAside(at, grown, spotsBeside(grown, 60, SHEET), [grown, everything], frame)).toBeNull()
  })
})
