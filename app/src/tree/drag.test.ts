import { describe, expect, it } from 'vitest'
import type { Task } from '../state/types'
import { carriedWith, edgeSpeed } from './drag'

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
