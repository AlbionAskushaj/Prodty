import { PICTURES_DB } from './reset'

export const MAX_SIDE = 1600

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

export async function preparePicture(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  if (!file.type.startsWith('image/')) throw new PictureError('not-a-picture')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new PictureError('unreadable')
  }
  try {
    const { w, h } = fitWithin(bitmap.width, bitmap.height, MAX_SIDE)
    const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
    const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (!context) throw new PictureError('unreadable')
    context.drawImage(bitmap, 0, 0, w, h)
    let blob = await encode(canvas, 'image/webp')
    // Some browsers answer a webp request with a png; ask again for jpeg.
    if (!blob || blob.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg')
    if (!blob) throw new PictureError('unreadable')
    return { blob, w, h }
  } finally {
    bitmap.close()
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
  return id
}

const urls = new Map<string, string>()

export async function pictureUrl(id: string): Promise<string | null> {
  const known = urls.get(id)
  if (known) return known
  try {
    const db = await openDb()
    try {
      const blob = await new Promise<unknown>((resolve, reject) => {
        const request = db.transaction(STORE).objectStore(STORE).get(id)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      if (!(blob instanceof Blob)) return null
      const url = URL.createObjectURL(blob)
      urls.set(id, url)
      return url
    } finally {
      db.close()
    }
  } catch {
    return null
  }
}
