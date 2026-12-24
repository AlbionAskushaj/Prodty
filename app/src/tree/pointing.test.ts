import { describe, expect, it } from 'vitest'
import { mouseWatch } from './pointing'

const at = (clientX: number, clientY: number, timeStamp = 0, pointerType = 'mouse') => ({ clientX, clientY, timeStamp, pointerType })

describe('mouseWatch', () => {
  it('counts a mouse only once it has been seen to move', () => {
    const mouse = mouseWatch()
    expect(mouse.moved(at(5, 5))).toBe(false)
    expect(mouse.moved(at(5, 5))).toBe(false)
    expect(mouse.moved(at(9, 5))).toBe(true)
    expect(mouse.moved(at(9, 5))).toBe(false)
  })
  it('never counts a finger, or the mouse events made up just after one', () => {
    const mouse = mouseWatch()
    expect(mouse.moved(at(1, 1, 0, 'touch'))).toBe(false)
    mouse.touch(100)
    expect(mouse.moved(at(40, 40, 150))).toBe(false)
    expect(mouse.moved(at(80, 90, 400))).toBe(false)
    // Long after, the first one only says where it is.
    expect(mouse.moved(at(80, 90, 5000))).toBe(false)
  })
})
