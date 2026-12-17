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
  it('a picture type is a picture; no type or a catch-all is tried; anything else is not', () => {
    expect(isPictureFile(png)).toBe(true)
    expect(isPictureFile(new File(['x'], 'notes', { type: '' }))).toBe(true)
    expect(isPictureFile(new File(['x'], 'photo', { type: 'application/octet-stream' }))).toBe(true)
    expect(isPictureFile(text)).toBe(false)
    expect(isPictureFile(new File(['x'], 'photo.png', { type: 'application/pdf' }))).toBe(false)
  })
})

describe('readPaste with files of unknown type', () => {
  const untyped = new File(['x'], 'IMG_1', { type: '' })
  const octet = new File(['x'], 'IMG_2', { type: 'application/octet-stream' })

  it('on their own they are tried as pictures', () => {
    expect(readPaste({ files: [untyped, octet], text: '' })).toEqual({ kind: 'pictures', files: [untyped, octet] })
  })

  it('with text beside them, the text wins', () => {
    expect(readPaste({ files: [untyped], text: 'some words' })).toEqual({ kind: 'text', text: 'some words' })
    expect(readPaste({ files: [octet], text: 'https://example.com' })?.kind).toBe('link')
  })

  it('a typed picture still wins over text, and brings the untyped ones with it', () => {
    expect(readPaste({ files: [untyped, png], text: 'words' })).toEqual({ kind: 'pictures', files: [untyped, png] })
  })
})
