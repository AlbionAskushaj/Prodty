import { parseLink } from './link'

export type Pasted =
  | { kind: 'pictures'; files: Blob[] }
  | { kind: 'link'; url: URL }
  | { kind: 'text'; text: string }
  | null

const PICTURE_NAME = /\.(png|jpe?g|gif|webp|avif|bmp|heic|heif|tiff?|ico|svg)$/i

/** A picture by its type; a file with no type at all is judged by its name, then tried. */
export function isPictureFile(file: Blob & { name?: string }): boolean {
  if (file.type.startsWith('image/')) return true
  return file.type === '' && PICTURE_NAME.test(file.name ?? '')
}

/** What a paste means: picture files win; then a lone link; then text; else nothing. */
export function readPaste(data: { files: File[]; text: string }): Pasted {
  const pictures = data.files.filter(isPictureFile)
  if (pictures.length > 0) return { kind: 'pictures', files: pictures }
  const text = data.text.trim()
  if (text === '') return null
  const url = parseLink(text)
  return url ? { kind: 'link', url } : { kind: 'text', text }
}
