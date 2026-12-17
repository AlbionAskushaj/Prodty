import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { fitWithin, pictureUrl, preparePicture, savePicture } from './pictures'

describe('pictures', () => {
  it('fitWithin shrinks the long side only when needed', () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ w: 1600, h: 1200 })
    expect(fitWithin(800, 600, 1600)).toEqual({ w: 800, h: 600 })
    expect(fitWithin(1000, 4000, 1600)).toEqual({ w: 400, h: 1600 })
  })

  it('refuses what is not a picture', async () => {
    await expect(preparePicture(new Blob(['hello'], { type: 'text/plain' }))).rejects.toMatchObject({
      name: 'PictureError',
      problem: 'not-a-picture',
    })
  })

  // Decoding and shrinking need a browser (createImageBitmap); the browser check in Task 8 covers them.
  // Whether fake-indexeddb round-trips the Blob itself is only checked as far as an address coming back.
  it('save then address', async () => {
    const blob = new Blob(['not really webp'], { type: 'image/webp' })
    const id = await savePicture({ blob, w: 10, h: 10 })
    expect(id).toBeTruthy()
    const url = await pictureUrl(id)
    expect(url).not.toBeNull()
    expect(await pictureUrl(id)).toBe(url)
    expect(await pictureUrl('nope')).toBeNull()
  })
})
