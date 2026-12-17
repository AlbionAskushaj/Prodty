/** Any space or control character, before, inside or after: an address has none. */
function hasSpaceOrControl(text: string): boolean {
  if (/\s/.test(text)) return true
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0
    if (code <= 0x20 || (code >= 0x7f && code <= 0x9f)) return true
  }
  return false
}
/** After the scheme comes a host, not more slashes. */
const HOST_FOLLOWS = /^https?:\/\/[^/\\?#]/i

/**
 * The whole trimmed text as one web address, or null. Only http and https count; "www." gets https.
 * Everything else, other schemes included, is null, so it can only ever be words. A link that hides
 * where it goes (a name and password before the host) is refused too.
 */
export function parseLink(text: string): URL | null {
  const t = text.trim()
  if (!t || hasSpaceOrControl(t)) return null
  let address = t
  if (/^www\./i.test(t)) address = `https://${t}`
  else if (!HOST_FOLLOWS.test(t)) return null
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  if (siteOf(url) === '') return null
  return url
}

/** The site's name for a card, from the address alone. Nothing is fetched. */
export function siteOf(url: URL): string {
  return url.hostname.replace(/^www\./i, '').replace(/\.$/, '')
}

/**
 * What an anchor's href may be, from what a card has stored. A stored value that is not a link
 * (a second tab, an old document) gives null and shows as plain words with no anchor.
 */
export function safeHref(stored: string): string | null {
  return parseLink(stored)?.href ?? null
}
