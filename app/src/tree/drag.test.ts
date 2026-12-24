import { describe, expect, it } from 'vitest'
import type { Task } from '../state/types'
import { arm, carriedWith, edgeSpeed, inHand } from './drag'

const task = (id: string, tied?: string, status: Task['status'] = 'open'): Task => ({ id, treeId: 't', title: id, createdAt: id, status, ...(tied ? { tied } : {}) })

describe('carriedWith', () => {
  const tasks = [task('c', 'b'), task('a'), task('b', 'a'), task('d', 'a', 'done'), task('e')]
  it('carries the whole family of a head, the head first', () => {
    expect([...carriedWith(tasks, 'a')]).toEqual(['a', 'b', 'c'])
  })
  it('carries only what hangs beneath one in the middle', () => {
    expect([...carriedWith(tasks, 'b')]).toEqual(['b', 'c'])
    expect([...carriedWith(tasks, 'e')]).toEqual(['e'])
  })
})

describe('edgeSpeed', () => {
  it('scrolls only near the top and the foot, and faster nearer', () => {
    expect(edgeSpeed(400, 844)).toBe(0)
    expect(edgeSpeed(100, 844)).toBeLessThan(0)
    expect(edgeSpeed(20, 844)).toBeLessThan(edgeSpeed(100, 844))
    expect(edgeSpeed(820, 844)).toBeGreaterThan(edgeSpeed(660, 844))
  })
})

describe('arm', () => {
  const none = { top: false, foot: false }
  it('does not scroll for a board lifted beside an edge and nudged sideways', () => {
    const armed = arm(none, 672, 665, 844)
    expect(armed.foot).toBe(false)
    expect(edgeSpeed(672, 844, armed)).toBe(0)
    expect(arm(none, 92, 100, 844).top).toBe(false)
  })
  it('scrolls once the finger has moved toward that edge, or has been outside it', () => {
    expect(arm(none, 690, 665, 844).foot).toBe(true)
    expect(arm(none, 70, 100, 844).top).toBe(true)
    const back = arm(arm(none, 500, 665, 844), 660, 665, 844)
    expect(edgeSpeed(660, 844, back)).toBeGreaterThan(0)
  })
})

describe('inHand', () => {
  const board = { w: 120, h: 90 }
  it('keeps a mouse on the point it took', () => {
    expect(inHand({ x: 500, y: 400 }, { x: 10, y: 50 }, board, 1, 1, false, 1440)).toEqual({ x: 490, y: 350 })
  })
  it('lifts it clear of a finger, to the side with more room, and keeps it on the screen', () => {
    for (const x of [20, 100, 195, 300, 380]) {
      const at = inHand({ x, y: 500 }, { x: 0, y: 40 }, board, 1, 0.8, true, 390)
      expect(at.y + board.h * 0.8).toBeLessThanOrEqual(470)
      expect(at.x - 48).toBeGreaterThanOrEqual(0)
      expect(at.x + 48).toBeLessThanOrEqual(390)
    }
    expect(inHand({ x: 300, y: 500 }, { x: 0, y: 40 }, board, 1, 0.8, true, 390).x).toBeLessThan(300)
    expect(inHand({ x: 80, y: 500 }, { x: 0, y: 40 }, board, 1, 0.8, true, 390).x).toBeGreaterThan(80)
  })
})
