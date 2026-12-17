import { describe, expect, it } from 'vitest'
import { parseLink, safeHref, siteOf } from './link'

describe('parseLink', () => {
  it.each([
    ['https://example.com/a?b=1', 'https://example.com/a?b=1'],
    ['  http://example.com  ', 'http://example.com/'],
    ['www.example.com', 'https://www.example.com/'],
    ['HTTPS://Example.com/Path', 'https://example.com/Path'],
    ['WWW.example.com/x', 'https://www.example.com/x'],
    ['\nhttps://example.com\n', 'https://example.com/'],
  ])('accepts %s', (text, href) => {
    expect(parseLink(text)?.href).toBe(href)
  })

  it.each([
    'javascript:alert(1)',
    'data:text/html,<b>x</b>',
    'file:///etc/passwd',
    'hello world',
    'notes.txt',
    'https://a.com and more',
    '',
    // Other schemes, in other spellings.
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'vbscript:msgbox(1)',
    'data:image/png;base64,AAAA',
    'blob:https://example.com/1234',
    'ftp://example.com/file',
    'mailto:me@example.com',
    // Control characters, before, inside or after.
    '\u0000https://example.com',
    'java\tscript:alert(1)',
    'https://exa\u0000mple.com',
    'https://example.com\u0007',
    'https://example.com/\u007f',
    'https://example.com/a\u0085b',
    // Not a whole address.
    'www.',
    'https://',
    'http:///nothing',
    'see www.example.com',
    // An address that hides where it goes.
    'https://google.com@evil.example/',
  ])('refuses %j', (text) => {
    expect(parseLink(text)).toBeNull()
  })
})

describe('siteOf', () => {
  it('names the site from the address, without www', () => {
    expect(siteOf(new URL('https://www.example.com/page'))).toBe('example.com')
    expect(siteOf(new URL('http://docs.example.org:8080/x'))).toBe('docs.example.org')
  })
})

describe('safeHref', () => {
  it('gives an href only for what is a link, so anything else shows as plain words', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a')
    for (const stored of ['javascript:alert(1)', ' javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '', 'just words']) {
      expect(safeHref(stored)).toBeNull()
    }
  })
})
