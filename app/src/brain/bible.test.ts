import { describe, expect, it } from 'vitest'
import { characterBible } from './bible'

describe('the bible while he has no name', () => {
  it('gives him none, never has him ask, and hints at no other', () => {
    const unnamed = characterBible(null)
    expect(unnamed).toContain('no name to give, and never asks to be given one')
    expect(unnamed).not.toMatch(/named him|born|true name|real name/i)
  })

  it('is as before once he is named', () => {
    expect(characterBible('Bill')).toContain('The person has named him Bill. He answers to it warmly, though it is not the name he was born with')
  })
})
