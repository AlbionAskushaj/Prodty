import { describe, expect, it } from 'vitest'
import { PLACE_NAMES } from './places'
import { placesFor } from './which'

const trees = (...names: string[]) => names.map((name, i) => ({ id: `t${i}`, name }))
const placed = (...names: string[]) => Object.values(placesFor(trees(...names)))

describe('which place a tree is', () => {
  it('goes by what the tree is about, whole words, any case', () => {
    expect(placed('My WORK', 'Home & garden', 'Uni exams', 'Gym', 'Someday', 'The band')).toEqual(PLACE_NAMES)
    expect(placed('Homework')).toEqual(['library'])
    // "art" inside another word says nothing.
    expect(placed('Party')).toEqual(['stag'])
  })

  it('gives a name that says nothing the first place no earlier tree has', () => {
    expect(placed('Work', 'Misc', 'Other')).toEqual(['stag', 'turtle', 'library'])
    expect(placed('Travel', 'Misc')).toEqual(['harbour', 'stag'])
    expect(placed('a', 'b', 'c', 'd', 'e', 'f', 'g')).toEqual([...PLACE_NAMES, 'stag'])
  })

  it('never changes an older tree when a new one is planted', () => {
    const names = ['Misc', 'Work', 'Other', 'House', 'Zed', 'Music', 'Q', 'R', 'Health']
    for (let n = 1; n < names.length; n++) {
      const before = placesFor(trees(...names.slice(0, n)))
      expect(placesFor(trees(...names.slice(0, n + 1)))).toMatchObject(before)
    }
  })
})
