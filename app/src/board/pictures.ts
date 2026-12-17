import { PICTURES_DB } from './reset'

export const MAX_SIDE = 1600

/** A pinned picture: this wide to start with, in a frame with a line for words under it. */
export const PICTURE_W = 320
export const FRAME_PAD = 10
export const CAPTION_H = 36

/** The frame's whole height for a picture of this shape at `PICTURE_W`. */
export function frameHeight(w: number, h: number): number {
  return Math.round((PICTURE_W - 2 * FRAME_PAD) * (h / w)) + 2 * FRAME_PAD + CAPTION_H
}

const STORE = 'pictures'

export type PictureProblem = 'not-a-picture' | 'unreadable' | 'not-kept'

export class PictureError extends Error {
  problem: PictureProblem
  constructor(problem: PictureProblem) {
    super(problem)
    this.name = 'PictureError'
    this.problem = problem
  }
}

/** Shrinks the long side to `max` and leaves a smaller picture alone. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const long = Math.max(w, h)
  if (long <= max) return { w, h }
  const k = max / long
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

function encode(canvas: OffscreenCanvas | HTMLCanvasElement, type: string): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality: 0.85 }).catch(() => null)
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85))
}

const isType = (blob: Blob | null, type: string): blob is Blob => !!blob && blob.type === type

/** Only a picture's own type says it plainly is not one. No type, or a catch-all, is tried. */
const plainlyNot = (type: string) => type !== '' && type !== 'application/octet-stream' && !type.startsWith('image/')

async function shrink(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const bitmap = await createImageBitmap(file)
  try {
    const { w, h } = fitWithin(bitmap.width, bitmap.height, MAX_SIDE)
    const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
    const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (!context) throw new PictureError('unreadable')
    context.drawImage(bitmap, 0, 0, w, h)
    let blob = await encode(canvas, 'image/webp')
    if (!isType(blob, 'image/webp')) {
      // Some browsers answer a webp request with a png. Jpeg has no clear parts, so paper goes behind
      // the picture first, or they turn black. A png is the last resort: bigger, but always possible.
      context.globalCompositeOperation = 'destination-over'
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, w, h)
      blob = await encode(canvas, 'image/jpeg')
      if (!isType(blob, 'image/jpeg')) blob = await encode(canvas, 'image/png')
    }
    if (!blob || blob.size === 0 || !blob.type.startsWith('image/')) throw new PictureError('unreadable')
    return { blob, w, h }
  } finally {
    bitmap.close()
  }
}

/** Every way this can fail reaches the person as a PictureError, never as a raw error. */
export async function preparePicture(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  if (plainlyNot(file.type)) throw new PictureError('not-a-picture')
  try {
    return await shrink(file)
  } catch (error) {
    throw error instanceof PictureError ? error : new PictureError('unreadable')
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(PICTURES_DB, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    } catch (error) {
      reject(error)
    }
  })
}

function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** Stored pictures are never deleted, except by ?reset. */
export async function savePicture(p: { blob: Blob; w: number; h: number }): Promise<string> {
  const id = newId()
  try {
    const db = await openDb()
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put(p.blob, id)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
    } finally {
      db.close()
    }
  } catch {
    throw new PictureError('not-kept')
  }
  // The blob is in hand, so the picture can show without being read back.
  urls.set(id, URL.createObjectURL(p.blob))
  trim()
  return id
}

/** The words said for each way a picture can fail. */
export const PICTURE_LINES: Record<PictureProblem, string> = {
  'not-a-picture': 'That is not a picture I can pin. Try a photo or a screenshot.',
  unreadable: 'I could not make that picture out. Try saving it as a photo first.',
  'not-kept': 'I could not keep that picture on this device.',
}

// Addresses for showing stored pictures. A picture on screen holds its address; one that has left the
// screen keeps it a while, so coming back neither flashes nor decodes again. Past this many unheld
// addresses the oldest are given up, and all of them when the board closes.
const IDLE_URLS = 24
const urls = new Map<string, string>()
const holders = new Map<string, number>()
const loading = new Map<string, Promise<string | null>>()
let epoch = 0

function forget(id: string): void {
  const url = urls.get(id)
  if (url) URL.revokeObjectURL(url)
  urls.delete(id)
}

function trim(): void {
  const idle = [...urls.keys()].filter((id) => !holders.get(id))
  for (const id of idle.slice(0, Math.max(0, idle.length - IDLE_URLS))) forget(id)
}

/** The address if it is already made. A picture drawn again after being off screen starts from this. */
export function peekPictureUrl(id: string): string | null {
  return urls.get(id) ?? null
}

/** Says a picture is on screen, so its address is kept. Call the answer when it leaves. */
export function holdPicture(id: string): () => void {
  holders.set(id, (holders.get(id) ?? 0) + 1)
  let held = true
  return () => {
    if (!held) return
    held = false
    const left = (holders.get(id) ?? 1) - 1
    if (left > 0) {
      holders.set(id, left)
      return
    }
    holders.delete(id)
    // Newest at the end, so the longest unseen goes first.
    const url = urls.get(id)
    if (url) {
      urls.delete(id)
      urls.set(id, url)
    }
    trim()
  }
}

/** The board is closing: every address is given back. */
export function releasePictures(): void {
  for (const id of [...urls.keys()]) forget(id)
  holders.clear()
  loading.clear()
  epoch++
}

export async function pictureUrl(id: string): Promise<string | null> {
  const known = urls.get(id)
  if (known) return known
  const started = loading.get(id)
  if (started) return started
  const mine = epoch
  const load = (async () => {
    try {
      const db = await openDb()
      try {
        const blob = await new Promise<unknown>((resolve, reject) => {
          const request = db.transaction(STORE).objectStore(STORE).get(id)
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        if (!(blob instanceof Blob) || mine !== epoch) return null
        const url = URL.createObjectURL(blob)
        urls.set(id, url)
        trim()
        return url
      } finally {
        db.close()
      }
    } catch {
      return null
    }
  })()
  loading.set(id, load)
  try {
    return await load
  } finally {
    if (loading.get(id) === load) loading.delete(id)
  }
}
