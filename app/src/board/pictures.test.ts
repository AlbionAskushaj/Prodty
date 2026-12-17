import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fitWithin, frameHeight, PICTURE_LINES, holdPicture, peekPictureUrl, pictureUrl, preparePicture, releasePictures, savePicture } from './pictures'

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

  it('a blob with no type is tried, not refused; plainly other things still are', async () => {
    // Node cannot decode, so a picture of unknown type ends as unreadable, which is the line for "tried and failed".
    await expect(preparePicture(new Blob(['x'], { type: '' }))).rejects.toMatchObject({ problem: 'unreadable' })
    await expect(preparePicture(new Blob(['x'], { type: 'application/octet-stream' }))).rejects.toMatchObject({ problem: 'unreadable' })
    await expect(preparePicture(new Blob(['x'], { type: 'image/png' }))).rejects.toMatchObject({ problem: 'unreadable' })
    await expect(preparePicture(new Blob(['x'], { type: 'application/pdf' }))).rejects.toMatchObject({ problem: 'not-a-picture' })
  })

  it('a failure that is not a PictureError still reaches the person as one', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10, close() {} }))
    vi.stubGlobal('OffscreenCanvas', class {
      constructor() { throw new Error('out of memory') }
    })
    try {
      await expect(preparePicture(new Blob(['x'], { type: 'image/png' }))).rejects.toMatchObject({ name: 'PictureError', problem: 'unreadable' })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('transparent pictures are kept clear of black when they must be saved as jpeg', async () => {
    const fills: string[] = []
    const made: string[] = []
    vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10, close() {} }))
    vi.stubGlobal('OffscreenCanvas', class {
      getContext() {
        return {
          set fillStyle(v: string) { fills.push(v) },
          fillRect() { fills.push('rect') },
          drawImage() { fills.push('draw') },
        }
      }
      async convertToBlob({ type }: { type: string }) {
        made.push(type)
        // A browser that cannot make webp answers with png.
        return new Blob(['x'], { type: type === 'image/webp' ? 'image/png' : type })
      }
    })
    try {
      const got = await preparePicture(new Blob(['x'], { type: 'image/png' }))
      expect(got.blob.type).toBe('image/jpeg')
      expect(made).toEqual(['image/webp', 'image/jpeg'])
      // Paper goes down behind the picture before the jpeg is made.
      expect(fills).toEqual(['draw', '#ffffff', 'rect'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('a result that is not a picture at all is a failure', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10, close() {} }))
    vi.stubGlobal('OffscreenCanvas', class {
      getContext() { return { fillRect() {}, drawImage() {}, set fillStyle(_v: string) {} } }
      async convertToBlob() { return new Blob(['x'], { type: '' }) }
    })
    try {
      await expect(preparePicture(new Blob(['x'], { type: 'image/png' }))).rejects.toMatchObject({ problem: 'unreadable' })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('the lines said', () => {
  it('are kind and plain', () => {
    expect(PICTURE_LINES).toEqual({
      'not-a-picture': 'That is not a picture I can pin. Try a photo or a screenshot.',
      unreadable: 'I could not make that picture out. Try saving it as a photo first.',
      'not-kept': 'I could not keep that picture on this device.',
    })
    for (const line of Object.values(PICTURE_LINES)) expect(line).not.toContain('!')
  })
})

describe('frameHeight', () => {
  it('gives the frame its picture, its padding and a line for words', () => {
    // 300 wide inside the frame: a 4:3 picture is 225 tall, plus 20 of padding and the 36 px line.
    expect(frameHeight(800, 600)).toBe(281)
    expect(frameHeight(600, 600)).toBe(356)
  })
})

describe('picture addresses', () => {
  afterEach(() => {
    releasePictures()
    vi.restoreAllMocks()
  })

  it('asked twice before the first answer, makes one address', async () => {
    const id = await savePicture({ blob: new Blob(['a'], { type: 'image/webp' }), w: 1, h: 1 })
    releasePictures()
    const make = vi.spyOn(URL, 'createObjectURL')
    const [a, b] = await Promise.all([pictureUrl(id), pictureUrl(id)])
    expect(a).toBe(b)
    expect(make).toHaveBeenCalledTimes(1)
  })

  it('a picture just saved is already addressed', async () => {
    const id = await savePicture({ blob: new Blob(['a'], { type: 'image/webp' }), w: 1, h: 1 })
    expect(peekPictureUrl(id)).toMatch(/^blob:/)
    expect(peekPictureUrl('nope')).toBeNull()
  })

  it('an address is given up only when nobody holds it and many others wait, or the board closes', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const ids: string[] = []
    ids.push(await savePicture({ blob: new Blob(['0'], { type: 'image/webp' }), w: 1, h: 1 }))
    const held = holdPicture(ids[0])
    for (let i = 1; i < 40; i++) ids.push(await savePicture({ blob: new Blob([String(i)], { type: 'image/webp' }), w: 1, h: 1 }))
    // Saved pictures wait unheld, so the oldest unheld ones go; the held one stays.
    expect(peekPictureUrl(ids[0])).not.toBeNull()
    expect(revoke).toHaveBeenCalled()
    expect(peekPictureUrl(ids[1])).toBeNull()
    const kept = peekPictureUrl(ids[39])
    expect(kept).not.toBeNull()
    held()
    revoke.mockClear()
    releasePictures()
    expect(revoke).toHaveBeenCalled()
    expect(peekPictureUrl(ids[39])).toBeNull()
  })
})
