import { describe, expect, it } from 'vitest'
import { CUP_LINE, greeting } from './greeting'
import type { AppState } from './types'

const camp = (over: Partial<AppState> = {}): AppState => ({
  phase: 'ready', wizardName: 'Bill', embers: 0, pending: null, soundOn: true,
  trees: [{ id: 't', name: 'School', color: 'rust', createdAt: '2026-12-01T12:00:00Z' }],
  tasks: [{ id: 'a', treeId: 't', title: 'Essay', createdAt: '2026-12-01T12:00:00Z', status: 'open' }],
  ...over,
})

describe('his first words', () => {
  it('mentions the cup only when it is taken', () => {
    expect(greeting(camp(), 0, true)).toBe(CUP_LINE)
    expect(greeting(camp(), 0, false)).toContain('One leaf is waiting')
  })

  it('never puts the cup before what the person needs to be told', () => {
    expect(greeting(camp({ phase: 'asleep' }), 0, true)).toBe('')
    expect(greeting(camp({ wizardName: null, trees: [], tasks: [] }), 0, false)).not.toContain('answer to')
    expect(greeting(camp({ trees: [], tasks: [] }), 0, true)).toContain('What is on your mind?')
  })

  it('is kind about a quiet ember, and quiet when nothing is open', () => {
    expect(greeting(camp(), 3, false)).toContain('No matter')
    expect(greeting(camp({ tasks: [] }), 9, false)).toContain('The camp is quiet tonight')
  })
})
