import { beforeEach, describe, expect, it } from 'vitest'
import { resetAll } from './store'
import { createUnsent, UNSENT_KEY } from './unsent'

const open = (...tabs: string[]) => () => Promise.resolve(tabs)
const texts = async (from: { takeBack(): Promise<{ text: string }[]> }) => (await from.takeBack()).map((s) => s.text)

beforeEach(() => localStorage.clear())

describe('words he has not yet taken in', () => {
  it('come back to the next page once the one that sent them is gone', async () => {
    createUnsent('a', open('a')).keep('call gran')
    expect(await texts(createUnsent('b', open('b')))).toEqual(['call gran'])
    // Still unsent after another reload.
    expect(await texts(createUnsent('c', open('c')))).toEqual(['call gran'])
  })

  it('stay with a tab that is still open', async () => {
    createUnsent('a', open('a')).keep('call gran')
    expect(await texts(createUnsent('b', open('a', 'b')))).toEqual([])
  })

  it('are gone once his reply is applied, and not handed back while he thinks', async () => {
    const tab = createUnsent('a', open('a'))
    const id = tab.keep('call gran')
    expect(await texts(tab)).toEqual([])
    tab.done(id)
    expect(await texts(createUnsent('b', open('b')))).toEqual([])
  })

  it('go back to the box when no answer came, and are still kept', async () => {
    const tab = createUnsent('a', open('a'))
    expect(tab.failed(tab.keep('call gran'))?.text).toBe('call gran')
    expect(await texts(tab)).toEqual(['call gran'])
  })

  it('without a way to tell which tabs are open, go only to the same tab', async () => {
    const blind = () => Promise.resolve(null)
    createUnsent('a', blind).keep('call gran')
    expect(await texts(createUnsent('b', blind))).toEqual([])
    expect(await texts(createUnsent('a', blind))).toEqual(['call gran'])
  })

  it('are cleared by starting over', () => {
    createUnsent('a', open('a')).keep('call gran')
    resetAll()
    expect(localStorage.getItem(UNSENT_KEY)).toBeNull()
  })
})
