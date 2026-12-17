import { parseLink } from './link'

export type Pasted =
  | { kind: 'pictures'; files: Blob[] }
  | { kind: 'link'; url: URL }
  | { kind: 'text'; text: string }
  | null

/**
 * One rule for paste, drop and the picker: a picture type is a picture; no type, or a catch-all
 * type, is tried (preparePicture decides by decoding); any other type is not a picture.
 */
export function isPictureFile(file: Blob): boolean {
  return file.type.startsWith('image/') || file.type === '' || file.type === 'application/octet-stream'
}

/** What a paste means: picture files win; then a lone link; then text; else nothing. */
export function readPaste(data: { files: File[]; text: string }): Pasted {
  const candidates = data.files.filter(isPictureFile)
  const text = data.text.trim()
  // A file of unknown type is only a guess, so words beside it are taken instead.
  const sure = candidates.some((f) => f.type.startsWith('image/'))
  if (candidates.length > 0 && (sure || text === '')) return { kind: 'pictures', files: candidates }
  if (text === '') return null
  const url = parseLink(text)
  return url ? { kind: 'link', url } : { kind: 'text', text }
}
