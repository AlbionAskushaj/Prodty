import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMotion, cullMargin, needsRefresh } from './motion'
import type { Camera } from './camera'

// A page made by hand: frames run only when the test says, and the clock moves only when the test moves it.
function rig(reduced = false) {
  let clock = 0
  let nextId = 1
  const frames = new Map<number, (now: number) => void>()
  const painted: Camera[] = []
  const stills: Camera[] = []
  const motion = createMotion({
    onView: () => {},
    onStill: (cam) => stills.push(cam),
    size: { w: 800, h: 600 },
    frame(step) {
      const id = nextId++
      frames.set(id, step)
      return id
    },
    cancelFrame: (id) => frames.delete(id),
    now: () => clock,
    reducedMotion: () => reduced,
  })
  motion.mount({ paint: (cam) => painted.push(cam), setMoving: () => {} })
  /** Moves the clock on and runs the frames that were waiting. */
  const tick = (ms: number) => {
    clock += ms
    const waiting = [...frames]
    frames.clear()
    for (const [, step] of waiting) step(clock)
  }
  return { motion, tick, painted, stills, frames }
}

// Whether a promise has finished, without waiting on it for ever.
async function finished(promise: Promise<void>): Promise<boolean> {
  let done = false
  void promise.then(() => {
    done = true
  })
  await Promise.resolve()
  await Promise.resolve()
  return done
}

const A: Camera = { x: 0, y: 0, z: 1 }
const B: Camera = { x: 200, y: 100, z: 1 }
const C: Camera = { x: -300, y: -200, z: 1 }

describe('createMotion', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('a glide that runs to its end resolves', async () => {
    const { motion, tick } = rig()
    motion.set(A)
    const glide = motion.fly(B, 100)
    expect(await finished(glide)).toBe(false)
    tick(50)
    expect(await finished(glide)).toBe(false)
    tick(60)
    expect(await finished(glide)).toBe(true)
    expect(motion.get()).toEqual(B)
  })

  it('a glide cut short by another glide resolves', async () => {
    const { motion, tick } = rig()
    motion.set(A)
    const first = motion.fly(B, 100)
    tick(30)
    const second = motion.fly(C, 100)
    expect(await finished(first)).toBe(true)
    tick(200)
    expect(await finished(second)).toBe(true)
    expect(motion.get()).toEqual(C)
  })

  it('a glide cut short by set resolves', async () => {
    const { motion, tick } = rig()
    motion.set(A)
    const glide = motion.fly(B, 100)
    tick(30)
    motion.set(C)
    expect(await finished(glide)).toBe(true)
    // The cut-short glide does not keep moving the camera afterwards.
    tick(200)
    expect(motion.get()).toEqual(C)
  })

  it('a glide cut short by leaving resolves', async () => {
    const { motion, tick } = rig()
    motion.set(A)
    const glide = motion.fly(B, 100)
    tick(30)
    motion.stop()
    expect(await finished(glide)).toBe(true)
  })

  it('reduced motion jumps and resolves at once', async () => {
    const { motion, frames } = rig(true)
    motion.set(A)
    const glide = motion.fly(B, 100)
    expect(motion.get()).toEqual(B)
    expect(frames.size).toBe(0)
    expect(await finished(glide)).toBe(true)
  })

  it('a still camera is kept once movement ends', () => {
    const { motion, tick, stills } = rig()
    motion.set(A)
    void motion.fly(B, 100)
    tick(110)
    vi.advanceTimersByTime(200)
    expect(stills.at(-1)).toEqual(B)
  })
})

describe('refreshing what is drawn', () => {
  const view = { w: 1000, h: 600 }
  const at = { x: 0, y: 0, z: 1 }
  it('has a thinner margin on a wide screen than on a phone', () => {
    expect(cullMargin({ w: 1440, h: 900 })).toBe(0.3)
    expect(cullMargin({ w: 390, h: 844 })).toBe(0.5)
  })
  it('waits while the camera has moved less than half the margin', () => {
    expect(needsRefresh(at, { x: 140, y: 0, z: 1 }, view, 0.3)).toBe(false)
    expect(needsRefresh(at, { x: 0, y: 80, z: 1 }, view, 0.3)).toBe(false)
  })
  it('asks on either axis once half the margin is crossed, measured in screen pixels', () => {
    expect(needsRefresh(at, { x: 160, y: 0, z: 1 }, view, 0.3)).toBe(true)
    expect(needsRefresh(at, { x: 0, y: -100, z: 1 }, view, 0.3)).toBe(true)
    // At half zoom the same world distance is half the screen distance.
    const far = { x: 0, y: 0, z: 0.5 }
    expect(needsRefresh(far, { x: 160, y: 0, z: 0.5 }, view, 0.3)).toBe(false)
    expect(needsRefresh(far, { x: 320, y: 0, z: 0.5 }, view, 0.3)).toBe(true)
  })
  it('asks when a zoom grows the view by half the margin', () => {
    expect(needsRefresh(at, { x: 0, y: 0, z: 0.9 }, view, 0.3)).toBe(false)
    expect(needsRefresh(at, { x: 0, y: 0, z: 0.8 }, view, 0.3)).toBe(true)
    expect(needsRefresh(at, { x: 0, y: 0, z: 1.3 }, view, 0.3)).toBe(true)
  })
  it('tells the page before the timer when a fast pan crosses it', () => {
    const views: Camera[] = []
    let clock = 0
    const m = createMotion({ onView: (v) => views.push(v.cam), onStill: () => {}, size: { w: 1440, h: 900 }, frame: () => 1, cancelFrame: () => {}, now: () => clock, reducedMotion: () => false })
    m.mount({ paint: () => {}, setMoving: () => {} })
    m.set({ x: 0, y: 100, z: 1 })
    expect(views).toHaveLength(0)
    m.set({ x: 0, y: 200, z: 1 })
    expect(views).toHaveLength(1)
    expect(views[0].y).toBe(200)
    m.stop()
  })
})
