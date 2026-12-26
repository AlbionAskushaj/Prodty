import { describe, expect, it } from 'vitest'
import { loadState } from './store'

describe('a camp saved while he still asked for a name', () => {
  it('loads awake and unnamed, with everything else as it was', () => {
    localStorage.setItem('prodty.state.v1', JSON.stringify({ phase: 'naming', wizardName: null, embers: 20 }))
    expect(loadState()).toMatchObject({ phase: 'ready', wizardName: null, embers: 20 })
  })

  it('leaves a name that was already given', () => {
    localStorage.setItem('prodty.state.v1', JSON.stringify({ phase: 'ready', wizardName: 'Bill' }))
    expect(loadState().wizardName).toBe('Bill')
  })
})
