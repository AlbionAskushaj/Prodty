// The board's `safe` section: nothing the person makes is lost to a second tab, a full device or a
// drop, at wide-screen and phone size. Kept beside board.cjs, which passes in its own helpers.

const CANNOT_KEEP = 'This map cannot be kept on this device just now. It will last until you close the page.'
const TOO_SLOW = 'This is a fresh sheet and will not be kept. What you saved before is safe. Go back and open the leaf again.'

/**
 * A device that fills up while the board is open: once `window.__full` is set, every write to the
 * probe's database is refused, as a full disk refuses one, and its transaction ends without keeping it.
 */
function fillableDevice() {
  const put = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (...args) {
    const request = put.apply(this, args)
    if (window.__full && this.transaction.db.name === 'prodty-probe') this.transaction.abort()
    return request
  }
}

/** A device that never answers the probe, as a stuck one does: the open request neither succeeds nor fails. */
function stuckDevice() {
  const open = IDBFactory.prototype.open
  IDBFactory.prototype.open = function (name, ...rest) {
    return name === 'prodty-probe' ? {} : open.call(this, name, ...rest)
  }
}

/** A device with no room from the start. */
function fullDevice() {
  window.__full = true
}

/** Counts each ask to keep the boards, across reloads in this tab. */
function countPersist() {
  if (!navigator.storage) return
  navigator.storage.persist = () => {
    sessionStorage.setItem('__persisted', String(Number(sessionStorage.getItem('__persisted') ?? 0) + 1))
    return Promise.resolve(true)
  }
}

function wantPersist() {
  localStorage.setItem('prodty.check.persist', '1')
}

function safeSection(h) {
  const { newPage, openTree, openLeaf, expect, out, emptySpot, doubleTap, tapAt, chooseTool, thingsOnScreen, touch, camera, still } = h

  /** What stands above his line about keeping the board, if anything. */
  const lineSays = (page, words = CANNOT_KEEP) => page.evaluate((words) => [...document.querySelectorAll('.taper-dock .taper-quiet')].map((p) => p.textContent).find((t) => t === words) ?? null, words)
  /** Writes `text` on empty paper and leaves it. */
  const write = async (page, size, grid, text) => {
    const at = await emptySpot(page, grid)
    if (!at) throw new Error('no empty paper to write on')
    await doubleTap(page, size, at)
    await page.keyboard.type(text, { delay: 5 })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }
  const hasWords = async (page, text) => (await thingsOnScreen(page)).some((t) => t.text.includes(text))

  return async function run(browser, size) {
    const { tag } = size
    const { width: w, height: hgt } = size.viewport
    const grid = []
    for (let y = 0.2; y < 0.8; y += 0.06) for (let x = 0.15; x < 0.85; x += 0.06) grid.push([Math.round(w * x), Math.round(hgt * y)])

    // Two tabs on one leaf: what one writes, the other finds after a reload
    {
      const { context, page, errors, foreign } = await newPage(browser, size)
      const other = await context.newPage()
      const otherErrors = []
      other.on('pageerror', (e) => otherErrors.push(String(e)))
      await openTree(page)
      await openTree(other)
      await openLeaf(page, 'Study for the quiz')
      await openLeaf(other, 'Study for the quiz')
      await write(page, size, grid, 'written in the first tab')
      const first = await hasWords(page, 'written in the first tab')
      await page.waitForTimeout(500)
      await other.reload()
      await other.waitForTimeout(800)
      await other.click('.tree-tag >> nth=0')
      await other.waitForSelector('.tree-view')
      await other.waitForTimeout(400)
      await openLeaf(other, 'Study for the quiz')
      const found = await hasWords(other, 'written in the first tab')
      const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('prodty.state.v1')).tasks.find((t) => t.id === 't1').boardId)
      expect(tag, 'two tabs on one leaf: what one writes, the other finds after a reload', first && found, { first, found, boardId: ids })
      await other.screenshot({ path: `${out}/${tag}-two-tabs.png` })
      expect(tag, 'two tabs: no page errors', errors.length === 0 && otherErrors.length === 0, [...errors, ...otherErrors])
      expect(tag, 'two tabs: no request leaves the device', foreign.length === 0, foreign)
      await context.close()
    }

    // A device that fills up while the board is open says so, and says nothing once it has room again
    {
      const { context, page, errors } = await newPage(browser, size, [fillableDevice])
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      expect(tag, 'with room on the device the line says nothing about keeping', (await lineSays(page)) === null, await lineSays(page))
      await page.evaluate(() => {
        window.__full = true
      })
      await write(page, size, grid, 'one more thought')
      const seen = []
      for (let i = 0; i < 25; i++) {
        seen.push(await lineSays(page))
        await page.waitForTimeout(100)
      }
      expect(tag, 'once the device is full the line says the map cannot be kept', seen[seen.length - 1] === CANNOT_KEEP, seen[seen.length - 1])
      await page.screenshot({ path: `${out}/${tag}-device-full.png` })
      // Another change while it is full: the line stays, with no blink.
      await write(page, size, grid, 'and another')
      const held = []
      for (let i = 0; i < 25; i++) {
        held.push(await lineSays(page))
        await page.waitForTimeout(100)
      }
      expect(tag, 'while it stays full the line stays, with no flicker', held.every((s) => s === CANNOT_KEEP), held)
      // Room again: the next change is kept, and the line goes, once.
      await page.evaluate(() => {
        window.__full = false
      })
      await write(page, size, grid, 'room again')
      const after = []
      for (let i = 0; i < 25; i++) {
        after.push(await lineSays(page))
        await page.waitForTimeout(100)
      }
      const changes = after.filter((s, i) => i > 0 && s !== after[i - 1]).length
      expect(tag, 'with room again the line goes, and changes only once', after[after.length - 1] === null && changes <= 1, after)
      expect(tag, 'device full: no page errors', errors.length === 0, errors)
      await context.close()
    }

    // Dropping a dragged link or words onto the board never takes the page away
    {
      const { context, page, errors } = await newPage(browser, size)
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      const address = page.url()
      const at = await emptySpot(page, grid)
      if (!at) throw new Error('no empty paper to drop on')
      const links0 = await page.locator('.board-world > .thing.link').count()
      const all0 = await page.locator('.board-world > [data-thing]').count()
      /** Drags something with the given data over the board and lets go: what the board did with each event. */
      const drop = (data) =>
        page.evaluate(({ data, at }) => {
          const target = document.elementFromPoint(at.x, at.y)
          const dt = new DataTransfer()
          for (const [type, value] of Object.entries(data)) dt.setData(type, value)
          const fire = (type) => {
            const e = new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: at.x, clientY: at.y })
            target.dispatchEvent(e)
            return e.defaultPrevented
          }
          return { enter: fire('dragenter'), over: fire('dragover'), drop: fire('drop') }
        }, { data, at })
      const link = await drop({ 'text/uri-list': 'https://example.com/dropped', 'text/plain': 'https://example.com/dropped' })
      await page.waitForTimeout(500)
      const links1 = await page.locator('.board-world > .thing.link').count()
      expect(tag, 'a dragged link is taken by the board: the browser is not left to open it', link.over && link.drop, link)
      expect(tag, 'a dropped link becomes a link card', links1 === links0 + 1, { before: links0, after: links1 })
      const underline = await page.evaluate(() => getComputedStyle(document.querySelector('.link-card .link-open')).textDecorationLine)
      expect(tag, 'a link card\'s Open is drawn as a button, with no underline', underline === 'none', underline)
      const words = await drop({ 'text/plain': 'two eggs and a lemon' })
      await page.waitForTimeout(400)
      const all1 = await page.locator('.board-world > [data-thing]').count()
      expect(tag, 'dropped words are taken by the board and nothing is added', words.over && words.drop && all1 === links1 - links0 + all0, { words, before: all0, after: all1 })
      // A real drag from a link on the page, as from another window, with the mouse.
      if (!size.hasTouch) {
        await page.evaluate(() => {
          const a = document.createElement('a')
          a.href = '/elsewhere.html'
          a.textContent = 'a link from elsewhere'
          a.id = 'drag-source'
          a.style.cssText = 'position:fixed;left:600px;top:20px;z-index:99;background:#fff;padding:8px'
          document.body.append(a)
        })
        await page.dragAndDrop('#drag-source', '.board', { targetPosition: { x: at.x, y: at.y } }).catch(() => {})
        await page.waitForTimeout(600)
        await page.evaluate(() => document.getElementById('drag-source')?.remove())
      }
      await page.screenshot({ path: `${out}/${tag}-dropped.png` })
      expect(tag, 'after the drops the page address is unchanged', page.url() === address, { before: address, after: page.url() })
      expect(tag, 'drop: no page errors', errors.length === 0, errors)
      await context.close()
    }

    // A device that will not take a write from the start says so; one too slow to answer offers a way back
    {
      const { context, page, errors } = await newPage(browser, size, [fillableDevice, fullDevice])
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      expect(tag, 'a device refusing from the start: the line says the map cannot be kept', (await lineSays(page)) === CANNOT_KEEP && (await lineSays(page, TOO_SLOW)) === null, await lineSays(page))
      expect(tag, 'refused: no page errors', errors.length === 0, errors)
      await context.close()
    }
    {
      const { context, page, errors } = await newPage(browser, size, [stuckDevice])
      await openTree(page)
      await page.click('.leaf-tag:has-text("Study for the quiz")')
      await page.waitForSelector('.board[data-ready="true"]', { timeout: 8000 })
      await page.waitForTimeout(500)
      expect(tag, 'a device too slow to answer: the line says the sheet is fresh, the old one safe, and to open the leaf again', (await lineSays(page, TOO_SLOW)) === TOO_SLOW && (await lineSays(page)) === null, await page.evaluate(() => [...document.querySelectorAll('.taper-dock .taper-quiet')].map((p) => p.textContent)))
      await page.screenshot({ path: `${out}/${tag}-too-slow.png` })
      expect(tag, 'slow: no page errors', errors.length === 0, errors)
      await context.close()
    }

    // Asking the browser to keep the boards: never in a check run that did not ask for it, and once
    // per device after the first change, never on opening
    {
      const { context, page, errors } = await newPage(browser, size, [countPersist])
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      await write(page, size, grid, 'no asking here')
      const asked = await page.evaluate(() => Number(sessionStorage.getItem('__persisted') ?? 0))
      expect(tag, 'a check run that did not ask for it never asks the browser to keep the boards', asked === 0, asked)
      expect(tag, 'persist off: no page errors', errors.length === 0, errors)
      await context.close()
    }
    {
      const { context, page, errors } = await newPage(browser, size, [countPersist, wantPersist])
      const asked = () => page.evaluate(() => Number(sessionStorage.getItem('__persisted') ?? 0))
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      await page.waitForTimeout(400)
      const onOpen = await asked()
      await write(page, size, grid, 'the first change')
      const afterFirst = await asked()
      await write(page, size, grid, 'a second change')
      const afterSecond = await asked()
      await page.reload()
      await page.waitForTimeout(800)
      await page.click('.tree-tag >> nth=0')
      await page.waitForSelector('.tree-view')
      await page.waitForTimeout(300)
      await openLeaf(page, 'Study for the quiz')
      await write(page, size, grid, 'after a reload')
      const afterReload = await asked()
      expect(tag, 'opening a board does not ask the browser to keep it', onOpen === 0, onOpen)
      expect(tag, 'the first change asks once, and later changes and visits never again', afterFirst === 1 && afterSecond === 1 && afterReload === 1, { afterFirst, afterSecond, afterReload })
      expect(tag, 'persist on: no page errors', errors.length === 0, errors)
      await context.close()
    }

    // With less motion asked for, a flung sheet stops where the finger lets go
    if (size.hasTouch) {
      for (const reduce of [false, true]) {
        const { context, page, errors } = await newPage(browser, size)
        if (reduce) await page.emulateMedia({ reducedMotion: 'reduce' })
        const cdp = await context.newCDPSession(page)
        await openTree(page)
        await openLeaf(page, 'Study for the quiz')
        const at = await emptySpot(page, grid)
        if (!at) throw new Error('no empty paper to fling')
        await touch(cdp, 'touchStart', [[at.x, at.y]])
        for (let i = 1; i <= 4; i++) {
          await touch(cdp, 'touchMove', [[at.x, at.y - 30 * i]])
          await page.waitForTimeout(16)
        }
        await touch(cdp, 'touchEnd', [])
        const let0 = await camera(page)
        await page.waitForTimeout(500)
        const later = await camera(page)
        const slid = Math.hypot(later.tx - let0.tx, later.ty - let0.ty)
        if (reduce) expect(tag, 'with reduced motion a flung sheet does not slide on after the finger lifts', slid < 1, { slid })
        else expect(tag, 'without it, the same fling slides on (so the line above can fail)', slid > 20, { slid })
        await still(page)
        expect(tag, `fling: no page errors${reduce ? ' (reduced motion)' : ''}`, errors.length === 0, errors)
        await context.close()
      }
    }
  }
}

module.exports = { safeSection }
