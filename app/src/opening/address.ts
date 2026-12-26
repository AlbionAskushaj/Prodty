/**
 * `#opening` or `?opening` plays the opening again over the camp that is there. Gives back the address with
 * that taken out again, or null when it was not asked for.
 */
export function withoutOpening({ pathname, search, hash }: { pathname: string; search: string; hash: string }): string | null {
  const params = new URLSearchParams(search)
  if (hash !== '#opening' && !params.has('opening')) return null
  params.delete('opening')
  const query = params.toString()
  return pathname + (query ? `?${query}` : '') + (hash === '#opening' ? '' : hash)
}
