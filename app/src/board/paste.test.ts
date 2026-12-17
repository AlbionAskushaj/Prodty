import { describe, expect, it } from 'vitest'
import { isPictureFile, readPaste } from './paste'

const png = new File(['x'], 'shot.png', { type: 'image/png' })
const text = new File(['hello'], 'notes.txt', { type: 'text/plain' })

describe('readPaste', () => {
  it('picture files win over text', () => {
    const got = readPaste({ files: [png], text: 'https://example.com' })
    expect(got).toEqual({ kind: 'pictures', files: [png] })
  })

  it('a file that is not a picture is ignored in favour of the text', () => {
    expect(readPaste({ files: [text], text: 'some words' })).toEqual({ kind: 'text', text: 'some words' })
    expect(readPaste({ files: [text, png], text: '' })).toEqual({ kind: 'pictures', files: [png] })
  })

  it('a lone link is a link', () => {
    const got = readPaste({ files: [], text: '  https://example.com/page \n' })
    expect(got?.kind).toBe('link')
    if (got?.kind === 'link') expect(got.url.href).toBe('https://example.com/page')
  })

  it('a link inside a sentence is text', () => {
    expect(readPaste({ files: [], text: 'see https://example.com for more' })).toEqual({ kind: 'text', text: 'see https://example.com for more' })
  })

  it('an unsafe address is text, never a link', () => {
    expect(readPaste({ files: [], text: 'javascript:alert(1)' })).toEqual({ kind: 'text', text: 'javascript:alert(1)' })
    expect(readPaste({ files: [], text: '<img src=x onerror=alert(1)>' })?.kind).toBe('text')
  })

  it('nothing useful is null', () => {
    expect(readPaste({ files: [], text: '' })).toBeNull()
    expect(readPaste({ files: [], text: '  \n ' })).toBeNull()
    expect(readPaste({ files: [text], text: '' })).toBeNull()
  })
})

describe('isPictureFile', () => {
  it('trusts a picture type, and reads a missing type by its name', () => {
    expect(isPictureFile(png)).toBe(true)
    expect(isPictureFile(new File(['x'], 'IMG_1.JPG', { type: '' }))).toBe(true)
    expect(isPictureFile(new File(['x'], 'notes', { type: '' }))).toBe(false)
    expect(isPictureFile(text)).toBe(false)
    expect(isPictureFile(new File(['x'], 'photo.png', { type: 'text/plain' }))).toBe(false)
  })
})
