import { describe, expect, it } from 'vitest'
import { animalFor, neighbours } from './neighbours'
import type { Task, Tree } from './types'

const tree = (id: string, name: string): Tree => ({ id, name, color: 'rust', createdAt: '2026-12-01T00:00:00Z' })
const task = (id: string, title: string, closedAt?: string, treeId = 't'): Task => ({
  id,
  treeId,
  title,
  createdAt: '2026-12-01T00:00:00Z',
  status: closedAt ? 'done' : 'open',
  ...(closedAt ? { closedAt } : {}),
})

describe('which animal brings an errand', () => {
  it.each([
    ['Go to the dentist', 'owl'],
    ['Do my taxes', 'badger'],
    ['Pay the electricity bill', 'badger'],
    ['Buy groceries', 'mouse'],
    ['Do the laundry', 'raccoon'],
    ['Study for the math exam', 'mole'],
    ['Email the professor', 'squirrel'],
    ['Call grandma', 'squirrel'],
    ['Do the washing up', 'otter'],
    ['Clean my room', 'otter'],
    ['Go for a run', 'bear'],
    ['Practise guitar', 'goose'],
    ['Pay rent', 'magpie'],
    ['Pack for the trip', 'rabbit'],
    ['Ask Sam about the thing', 'hedgehog'],
    ['Book flights', 'rabbit'],
    ['Book a haircut', 'hedgehog'],
    ['Finish the book', 'mole'],
    ['Run errands', 'hedgehog'],
    ['Run 5k', 'bear'],
    ['Move the meeting', 'hedgehog'],
    ['Move out of the flat', 'magpie'],
    ['Job applications', 'badger'],
  ])('%s: %s', (title, animal) => expect(animalFor(title)).toBe(animal))

  it('looks at whole words only', () => {
    expect(animalFor('Prune the roses')).toBe('hedgehog')
    expect(animalFor('Think about the carpet')).toBe('hedgehog')
  })

  it('falls back on the name of the tree', () => {
    expect(animalFor('Unit 4', 'School')).toBe('mole')
    expect(animalFor('The low E string', 'Music')).toBe('goose')
    expect(animalFor('Buy groceries', 'School')).toBe('mouse')
  })
})

describe('who lives in the valley', () => {
  it('nobody before anything is finished, and never for what was let go', () => {
    const dropped: Task = { ...task('a', 'Dentist', '2026-12-02T00:00:00Z'), status: 'dropped' }
    expect(neighbours({ trees: [tree('t', 'Me')], tasks: [task('b', 'Laundry'), dropped] })).toEqual([])
  })

  it('has each animal once, with all it brought, newest first', () => {
    const tasks = [
      task('a', 'Dentist', '2026-12-02T00:00:00Z'),
      task('b', 'Groceries', '2026-12-03T00:00:00Z'),
      task('c', 'Doctor', '2026-12-04T00:00:00Z'),
    ]
    const here = neighbours({ trees: [tree('t', 'Me')], tasks })
    expect(here.map((n) => n.animal)).toEqual(['owl', 'mouse'])
    expect(here[0].brought.map((t) => t.id)).toEqual(['c', 'a'])
  })
})
