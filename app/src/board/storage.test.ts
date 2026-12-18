import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addThing, readMeta, thingsOf } from './doc'
import { askToKeep, deviceKeeps, openBoard, readSummary, SUMMARY_KEY, writeSummary } from './storage'
import { PROBE_DB } from './reset'

const card = { kind: 'card' as const, x: 0, y: 0, w: 200, text: 'hello' }

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('openBoard', () => {
  it('keeps a board between openings', async () => {
    const first = await openBoard('b1', () => 111)
    expect(first.saved).toBe(true)
    expect(first.loaded).toBe(true)
    expect(first.reason).toBeUndefined()
    const id = addThing(first.doc, card)
    await first.close()

    const second = await openBoard('b1', () => 222)
    expect(thingsOf(second.doc).has(id)).toBe(true)
    expect(readMeta(second.doc).seed).toBe(111)
    await second.close()
  })

  it('two tabs do not wipe each other', async () => {
    const [a, b] = await Promise.all([openBoard('b2', () => 1), openBoard('b2', () => 2)])
    const x = addThing(a.doc, { ...card, text: 'X' })
    const y = addThing(b.doc, { ...card, text: 'Y' })
    await Promise.all([a.close(), b.close()])

    const again = await openBoard('b2', () => 3)
    expect(thingsOf(again.doc).has(x)).toBe(true)
    expect(thingsOf(again.doc).has(y)).toBe(true)
    await again.close()
  })

  it('still opens when the device refuses to save', async () => {
    vi.stubGlobal('indexedDB', {
      open() {
        throw new Error('storage refused')
      },
    })
    const board = await openBoard('b3', () => 7)
    expect(board.saved).toBe(false)
    expect(board.reason).toBe('refused')
    expect(board.loaded).toBe(false)
    expect(readMeta(board.doc).seed).toBe(7)
    const id = addThing(board.doc, card)
    expect(thingsOf(board.doc).has(id)).toBe(true)
    await board.close()
  })

  it('gives up on a device that never answers', async () => {
    vi.useFakeTimers()
    // A request whose success and error never come.
    vi.stubGlobal('indexedDB', { open: () => ({}) })
    try {
      const opening = openBoard('b4', () => 9)
      await vi.advanceTimersByTimeAsync(3000)
      const board = await opening
      expect(board.saved).toBe(false)
      expect(board.reason).toBe('slow')
      expect(board.loaded).toBe(false)
      expect(readMeta(board.doc).seed).toBe(9)
      await board.close()
    } finally {
      vi.useRealTimers()
    }
  })
})

/** A device that has run out of room: every write's transaction ends without keeping it. */
function fillDevice() {
  const put = IDBObjectStore.prototype.put
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
    const request = put.apply(this, args)
    this.transaction.abort()
    return request
  })
}

describe('deviceKeeps', () => {
  afterEach(() => vi.restoreAllMocks())

  it('resolves once a real write has been kept', async () => {
    await expect(deviceKeeps()).resolves.toBeUndefined()
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(PROBE_DB)
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    expect(db.version).toBe(2)
    expect(db.objectStoreNames.length).toBe(1)
    db.close()
  })

  it('rejects when the write fails, as on a full device', async () => {
    fillDevice()
    await expect(deviceKeeps()).rejects.toBeTruthy()
  })

  it('waits rather than gives up while an older tab holds the probe open', async () => {
    // The probe as an older version of the app made it, still open in a tab that has not closed it.
    const old = await new Promise<IDBDatabase>((resolve, reject) => {
      indexedDB.deleteDatabase(PROBE_DB).onsuccess = () => {
        const r = indexedDB.open(PROBE_DB, 1)
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      }
    })
    let settled: 'kept' | 'refused' | null = null
    const probing = deviceKeeps().then(() => (settled = 'kept'), () => (settled = 'refused'))
    await new Promise((r) => setTimeout(r, 50))
    expect(settled).toBeNull()
    old.close()
    await probing
    expect(settled).toBe('kept')
  })

  it('openBoard says a board cannot be kept when the device will not take a write', async () => {
    fillDevice()
    const board = await openBoard('b5', () => 5)
    expect(board.saved).toBe(false)
    // A device that reads but will not write still shows what it has: the board is loaded, not a fresh sheet.
    expect(board.loaded).toBe(true)
    await board.close()
  })
})

/** Opens a board, puts a card on it and lets it go, so the device holds it. */
async function stored(boardId: string) {
  const first = await openBoard(boardId, () => 1)
  const id = addThing(first.doc, card)
  await first.close()
  return id
}

describe('openBoard on a device that reads but will not write', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows the stored board, not a fresh sheet, when the write probe fails', async () => {
    const id = await stored('f1')
    fillDevice()
    const board = await openBoard('f1', () => 2)
    expect(thingsOf(board.doc).has(id)).toBe(true)
    expect(readMeta(board.doc).seed).toBe(1)
    expect(board.loaded).toBe(true)
    expect(board.saved).toBe(false)
    await board.close()
  })

  it('shows the stored board when the write probe never answers', async () => {
    const id = await stored('f2')
    // The probe's open neither succeeds nor fails; the board's own database answers as usual.
    const open = IDBFactory.prototype.open
    vi.spyOn(IDBFactory.prototype, 'open').mockImplementation(function (this: IDBFactory, name: string, version?: number) {
      return name === PROBE_DB && version !== undefined ? ({} as IDBOpenDBRequest) : open.call(this, name, version)
    })
    // Real time: the give-up's three seconds, with the device's own work running as it would.
    const board = await openBoard('f2', () => 2)
    expect(thingsOf(board.doc).has(id)).toBe(true)
    expect(board.loaded).toBe(true)
    expect(board.saved).toBe(false)
    await board.close()
  }, 8000)

  it('a refused open is a fresh sheet that was not loaded', async () => {
    vi.stubGlobal('indexedDB', {
      open() {
        throw new Error('storage refused')
      },
    })
    const board = await openBoard('f3', () => 3)
    expect(board.loaded).toBe(false)
    expect(board.saved).toBe(false)
    expect(board.reason).toBe('refused')
    await expect(board.keepAll()).resolves.toBeUndefined()
    await board.close()
  })

  it('keepAll writes the whole board again, so a change the device refused earlier is found next time', async () => {
    await stored('f4')
    const board = await openBoard('f4', () => 2)
    // A full device: y-indexeddb's write of this change goes nowhere and never says so.
    const add = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => ({}) as IDBRequest)
    const lost = addThing(board.doc, { ...card, text: 'written while full' })
    add.mockRestore()
    await board.keepAll()
    await board.close()
    const again = await openBoard('f4', () => 3)
    expect(thingsOf(again.doc).has(lost)).toBe(true)
    await again.close()
  })

  it('keepAll fails when the device still will not take the write', async () => {
    await stored('f5')
    const board = await openBoard('f5', () => 2)
    const real = IDBObjectStore.prototype.add
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['add']>) {
      const request = real.apply(this, args)
      this.transaction.abort()
      return request
    })
    await expect(board.keepAll()).rejects.toBeTruthy()
    vi.restoreAllMocks()
    await board.close()
  })
})

describe('summary', () => {
  it('summary round trip', () => {
    const camera = { x: 10, y: 20, z: 1.5 }
    writeSummary('b', { done: 2, total: 4 })
    writeSummary('b', { camera })
    expect(readSummary('b')).toEqual({ done: 2, total: 4, camera })
  })

  it('readSummary is null for an unknown board and for unreadable storage', () => {
    expect(readSummary('nobody')).toBeNull()
    localStorage.setItem(SUMMARY_KEY, '{not json')
    expect(readSummary('b')).toBeNull()
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('blocked')
      },
      setItem() {
        throw new Error('blocked')
      },
    })
    expect(readSummary('b')).toBeNull()
    expect(() => writeSummary('b', { done: 1, total: 1 })).not.toThrow()
  })
})

describe('askToKeep', () => {
  const browser = (persist: () => Promise<boolean>, webdriver = false) => {
    const spy = vi.fn(persist)
    vi.stubGlobal('navigator', { webdriver, storage: { persist: spy } })
    return spy
  }

  it('asks the browser to keep the boards once on this device, however many changes follow', () => {
    const persist = browser(async () => true)
    askToKeep()
    askToKeep()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('remembers it asked, so a new visit does not ask again', () => {
    browser(async () => true)
    askToKeep()
    const later = browser(async () => true)
    askToKeep()
    expect(later).not.toHaveBeenCalled()
  })

  it('ignores a refusal or an error', async () => {
    browser(async () => {
      throw new Error('no')
    })
    expect(() => askToKeep()).not.toThrow()
    await Promise.resolve()
  })

  it('does not ask during a check run unless the check wants it', () => {
    const quiet = browser(async () => true, true)
    askToKeep()
    expect(quiet).not.toHaveBeenCalled()
    localStorage.setItem('prodty.check.persist', '1')
    const asked = browser(async () => true, true)
    askToKeep()
    expect(asked).toHaveBeenCalledTimes(1)
  })

  it('does nothing on a browser without persist', () => {
    vi.stubGlobal('navigator', {})
    expect(() => askToKeep()).not.toThrow()
  })
})
