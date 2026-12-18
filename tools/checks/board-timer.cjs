// The board's `timer` section: the kettle, at wide-screen and phone size, and the phone's tool fan on short screens.
// Kept beside board.cjs, which passes in its own helpers, so that file does not grow further.

const SIDEWAYS = [
  { tag: 'sideways', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
  { tag: 'short', viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true },
]
const SCOLDING = /late|overdue|miss|time'?s up|ago|!|hurry|red/i

function timerSection(h) {
  const { newPage, openTree, openLeaf, expect, out, emptySpot, tapAt, dragBy, chooseTool, rectOf, worldThings, pointOn, savedState, touch } = h

  /** Counts the notes any sound makes: a stand-in sound system, so the check can hear the chime. */
  function countTones() {
    window.__tones = 0
    const node = () => ({ connect: () => node(), start() {}, stop() {}, frequency: { value: 0 }, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, type: '' })
    // Only the chime's three notes are counted: the wizard's voice makes sounds of its own.
    window.AudioContext = class {
      constructor() {
        this.currentTime = 0
        this.state = 'running'
        this.destination = {}
      }
      createOscillator() {
        const osc = node()
        osc.start = () => {
          if ([523, 659, 784].includes(osc.frequency.value)) window.__tones++
        }
        return osc
      }
      createGain() {
        return node()
      }
      resume() {
        return Promise.resolve()
      }
    }
  }
  /** Sound switched on, as the person would have it. */
  function soundOn() {
    try {
      if (sessionStorage.getItem('timer-sound')) return
      sessionStorage.setItem('timer-sound', '1')
      const raw = localStorage.getItem('prodty.state.v1')
      if (raw) localStorage.setItem('prodty.state.v1', raw.replace('"soundOn":false', '"soundOn":true'))
    } catch {
      // a blank page has no storage to change
    }
  }
  /** Opens the leaf by its own element: on a short screen its tag can sit under a neighbour's row. */
  async function openByElement(page) {
    await page.locator('.leaf-tag:has-text("Study for the quiz")').dispatchEvent('click')
    await page.click('button:has-text("Open the board")', { timeout: 3000 })
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
    await page.waitForTimeout(500)
  }
  const tones = (page) => page.evaluate(() => window.__tones)
  const embers = async (page) => (await savedState(page)).embers

  const kettles = (page) => page.locator('.thing.timer')
  const ids = (page) => page.evaluate(() => [...document.querySelectorAll('.thing.timer')].map((el) => el.dataset.thing))
  const kettleOf = (page, id) => page.locator(`.thing.timer[data-thing="${id}"]`)

  async function reachable(page, locator) {
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    const size = page.viewportSize()
    if (!box) return 'no box'
    const inside = box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height
    const top = await locator.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      return !!hit && (hit === el || el.contains(hit))
    })
    return inside && top ? 'ok' : `inside ${inside}, on top ${top}, ${JSON.stringify(box)}`
  }

  /** Every button of the tools can be got at: the column or the fan, scrolled if it has to be. */
  async function fanReach(browser, size) {
    const { tag } = size
    const { context, page, errors } = await newPage(browser, size)
    await openTree(page)
    await openByElement(page)
    const wide = size.viewport.width >= 760
    if (!wide) {
      await page.getByRole('button', { name: 'Add something' }).tap()
      await page.waitForTimeout(300)
    }
    const names = ['Undo', 'Redo', 'Write', 'Card', 'Checklist', 'Picture', 'Link', 'Pen', 'String', 'Timer']
    const bad = []
    for (const name of names) {
      const verdict = await reachable(page, page.getByRole('button', { name, exact: true }))
      if (verdict !== 'ok') bad.push(`${name}: ${verdict}`)
    }
    expect(tag, `every tool button can be reached on a ${size.viewport.width}×${size.viewport.height} screen`, bad.length === 0, bad)
    const stray = await page.evaluate(() => {
      const w = innerWidth, hh = innerHeight
      const list = document.querySelector('.board-fan-list') ?? document.querySelector('.board-tools')
      const r = list.getBoundingClientRect()
      return { x: r.x, y: r.y, r: r.right, b: r.bottom, w, hh }
    })
    expect(tag, 'the tools sit wholly on the screen', stray.x >= 0 && stray.y >= 0 && stray.r <= stray.w && stray.b <= stray.hh, stray)
    await page.screenshot({ path: `${out}/phone-fan-${tag}.png` })
    if (tag === 'sideways') await page.screenshot({ path: `${out}/phone-fan-sideways.png` })
    expect(tag, 'no page errors', errors.length === 0, errors)
    await context.close()
  }

  return async function sectionTimer(browser, size) {
    const { tag } = size
    const { context, page, errors, foreign } = await newPage(browser, size, process.env.NOX ? [] : [countTones, soundOn])
    const { width: w, height: hgt } = size.viewport
    const click = (locator) => (size.hasTouch ? locator.tap() : locator.click())
    const cdp = size.hasTouch ? await context.newCDPSession(page) : null

    await page.clock.install({ time: new Date('2026-12-17T10:00:00') })
    await openTree(page)
    await openLeaf(page, 'Study for the quiz')
    await page.waitForTimeout(400)
    const emberStart = await embers(page)

    const grid = []
    for (let y = 0.22; y < 0.9; y += 0.08) for (let x = 0.2; x < 0.9; x += 0.08) grid.push([Math.round(w * x), Math.round(hgt * y)])
    const spot = async () => {
      const found = await emptySpot(page, grid)
      if (!found) throw new Error('no empty paper on screen')
      return found
    }

    // The tool places a kettle, set to 25 minutes, not going
    const before = await kettles(page).count()
    await chooseTool(page, size, 'Timer', size.hasTouch ? 'phone-fan' : null)
    if (!size.hasTouch) await tapAt(page, size, await spot())
    await page.waitForTimeout(500)
    expect(tag, 'the Timer tool places one kettle', (await kettles(page).count()) === before + 1, await kettles(page).count())
    const [id] = (await ids(page)).slice(-1)
    const kettle = kettleOf(page, id)
    const rect = await rectOf(page, `.thing.timer[data-thing="${id}"]`)
    expect(tag, 'the kettle is wholly on the screen', rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= w && rect.y + rect.h <= hgt, rect)
    const setter = kettle.locator('.kettle-setter')
    expect(tag, 'it starts resting, not going', (await kettle.locator('.kettle.resting').count()) === 1 && (await kettle.locator('.kettle-time').count()) === 0)
    expect(tag, 'it is picked out, so its setter is open', (await setter.count()) === 1)
    expect(tag, 'the setter shows 25 minutes', (await setter.locator('.kettle-length').textContent()).trim() === '25 minutes', await setter.locator('.kettle-length').textContent())
    const setterBox = await rectOf(page, `.thing.timer[data-thing="${id}"] .kettle-setter`)
    expect(tag, 'the setter sits wholly on the screen', setterBox.x >= 0 && setterBox.y >= 0 && setterBox.x + setterBox.w <= w && setterBox.y + setterBox.h <= hgt, setterBox)
    const smalls = await kettle.locator('.kettle-setter button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return { name: b.getAttribute('aria-label') || b.textContent, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 } }).filter((b) => b.w < 43.5 || b.h < 43.5))
    expect(tag, 'every setter button measures at least 44 px each way on the screen, at the default zoom', smalls.length === 0, smalls)
    const bar = await rectOf(page, '.board-bar')
    const overlapping = (a, b) => !!a && !!b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
    expect(tag, 'the selection bar does not cover the setter', !overlapping(bar, setterBox), { bar, setterBox })
    if (!size.hasTouch) {
      const column = await rectOf(page, '.board-tools')
      expect(tag, 'the selection bar keeps clear of the tool column', !overlapping(bar, column), { bar, column })
    }
    const named = await kettle.locator('.kettle-setter button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') || b.textContent.trim()))
    expect(tag, 'the setter holds the four presets, less, more and Start', ['5 minutes', '15 minutes', '25 minutes', '45 minutes', 'One minute less', 'One minute more', 'Start'].every((n) => named.includes(n)), named)
    await page.screenshot({ path: `${out}/${tag}-kettle-setter.png` })

    // Choosing a length
    const length = async () => (await setter.locator('.kettle-length').textContent()).trim()
    await click(setter.getByRole('button', { name: '5 minutes', exact: true }))
    expect(tag, 'a preset sets the length', (await length()) === '5 minutes', await length())
    for (let i = 0; i < 4; i++) await click(setter.getByRole('button', { name: 'One minute less' }))
    expect(tag, 'less never goes below one minute, and says "1 minute"', (await length()) === '1 minute', await length())
    expect(tag, 'less is switched off at one minute', await setter.getByRole('button', { name: 'One minute less' }).isDisabled())
    await click(setter.getByRole('button', { name: 'One minute more' }))
    expect(tag, 'more adds one minute', (await length()) === '2 minutes', await length())
    await click(setter.getByRole('button', { name: 'One minute less' }))
    expect(tag, 'back to one minute', (await length()) === '1 minute', await length())
    await click(setter.getByRole('button', { name: '45 minutes', exact: true }))
    expect(tag, 'another preset', (await length()) === '45 minutes', await length())
    await click(setter.getByRole('button', { name: '25 minutes', exact: true }))
    for (let i = 0; i < 200; i++) await setter.getByRole('button', { name: 'One minute more' }).dispatchEvent('click')
    expect(tag, 'more stops at 180 minutes', (await length()) === '180 minutes', await length())
    await click(setter.getByRole('button', { name: '5 minutes', exact: true }))
    for (let i = 0; i < 4; i++) await click(setter.getByRole('button', { name: 'One minute less' }))
    expect(tag, 'set to one minute', (await length()) === '1 minute', await length())

    // The first press on a resting kettle picks it out and opens its setter; dragging it still moves it
    await tapAt(page, size, await spot())
    expect(tag, 'a tap on the paper puts the setter away', (await setter.count()) === 0)
    const point = await pointOn(page, id)
    await tapAt(page, size, point)
    expect(tag, 'one press on a resting kettle picks it out and opens the setter', (await setter.count()) === 1 && (await worldThings(page)).find((t) => t.id === id).selected)
    await tapAt(page, size, await spot())
    const was = (await worldThings(page)).find((t) => t.id === id)
    const grab = await pointOn(page, id)
    await dragBy(page, size, cdp, grab, 60, 40, { rest: size.hasTouch ? 450 : 0 })
    const now = (await worldThings(page)).find((t) => t.id === id)
    expect(tag, 'dragging the kettle moves it', Math.abs(now.x - was.x) > 20 && Math.abs(now.y - was.y) > 10, { was, now })
    await tapAt(page, size, await pointOn(page, id))
    expect(tag, 'picked out again, its setter is open', (await setter.count()) === 1)

    // Start: the clock is held still, so the seconds are exact
    await page.waitForTimeout(300)
    const startedAt = await page.evaluate(() => Date.now() + 2000)
    await page.clock.pauseAt(startedAt)
    await click(setter.getByRole('button', { name: 'Start', exact: true }))
    await page.waitForTimeout(300)
    const time = kettle.locator('.kettle-time')
    expect(tag, 'Start shows the time left, 1:00', (await time.textContent())?.trim() === '1:00', await time.textContent())
    expect(tag, 'the setter is put away while it goes', (await setter.count()) === 0 && (await kettle.locator('.kettle.going').count()) === 1)
    expect(tag, 'a Stop button shows, at least 44 px at normal zoom', (await kettle.locator('.kettle-stop').evaluate((b) => b.offsetHeight)) >= 44)
    const stopBox = await rectOf(page, `.thing.timer[data-thing="${id}"] .kettle-stop`)
    expect(tag, 'Stop measures at least 44 px each way on the screen', stopBox.w >= 43.5 && stopBox.h >= 43.5, stopBox)
    await page.screenshot({ path: `${out}/${tag}-kettle-going.png` })
    await tapAt(page, size, await spot())
    await page.clock.fastForward(30000)
    await page.waitForTimeout(300)
    expect(tag, 'half a minute later it reads 0:30', (await time.textContent())?.trim() === '0:30', await time.textContent())
    await page.screenshot({ path: `${out}/${tag}-kettle.png` })
    expect(tag, 'the going kettle does not look boiled yet', (await kettle.locator('.kettle.boiled').count()) === 0)

    // Undo right after Start is the setter again; Redo is going again
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(300)
    expect(tag, 'Undo after Start puts the kettle back to resting, nothing counting', (await kettle.locator('.kettle.resting').count()) === 1 && (await time.count()) === 0)
    await page.keyboard.press('Control+Shift+z')
    await page.waitForTimeout(300)
    expect(tag, 'Redo has it going again, still from the same moment', (await time.textContent())?.trim() === '0:30', await time.textContent())

    // A reload while going shows the time left, from the clock and not from a count
    await page.clock.runFor(2000)
    await page.waitForTimeout(800)
    const beforeReload = await page.evaluate(() => Date.now())
    await page.reload()
    await page.waitForTimeout(800)
    await openTree(page)
    await openLeaf(page, 'Study for the quiz')
    const afterReload = await page.evaluate(() => Date.now())
    const secs = async () => {
      const [m, s] = (await kettle.locator('.kettle-time').textContent()).trim().split(':').map(Number)
      return m * 60 + s
    }
    const left = await secs()
    const endsAt = startedAt + 60000
    const lo = Math.ceil((endsAt - afterReload) / 1000)
    const hi = Math.ceil((endsAt - beforeReload) / 1000)
    expect(tag, 'after a reload the time left agrees with the clock', left >= Math.min(lo, hi) - 1 && left <= Math.max(lo, hi) + 1, { left, lo, hi })
    expect(tag, 'and it is still going', (await kettle.locator('.kettle.going').count()) === 1)

    // Boiling while the board is open: steam, "Boiled", one chime, nothing paid
    const tonesBefore = await tones(page)
    // Just past the end, as a person watching would see it
    await page.clock.fastForward(endsAt - (await page.evaluate(() => Date.now())) + 300)
    await page.waitForTimeout(500)
    await page.clock.runFor(500)
    expect(tag, 'when the time has gone the kettle has class boiled', (await kettle.locator('.kettle.boiled').count()) === 1)
    const words = (await kettle.innerText()).replace(/\s+/g, ' ').trim()
    expect(tag, 'the label reads Boiled', (await time.textContent())?.trim() === 'Boiled', words)
    expect(tag, 'nothing scolds: no lateness, no exclamation, no time since', !SCOLDING.test(words), words)
    const againBox = await rectOf(page, `.thing.timer[data-thing="${id}"] .kettle-stop`)
    expect(tag, 'Set again measures at least 44 px each way on the screen', againBox.w >= 43.5 && againBox.h >= 43.5, againBox)
    expect(tag, 'steam is drawn', (await kettle.locator('.kettle-steam path').count()) >= 3)
    expect(tag, 'it chimed once, three notes', (await tones(page)) - tonesBefore === 3, { before: tonesBefore, after: await tones(page) })
    await page.screenshot({ path: `${out}/${tag}-kettle-boiled.png` })
    await page.clock.runFor(3000)
    await tapAt(page, size, await spot())
    await tapAt(page, size, await pointOn(page, id))
    expect(tag, 'selecting it again does not chime again', (await tones(page)) - tonesBefore === 3)
    expect(tag, 'embers are unchanged', (await embers(page)) === emberStart, await embers(page))
    const colours = await kettle.evaluate((el) => [...el.querySelectorAll('*')].map((n) => getComputedStyle(n).fill + ' ' + getComputedStyle(n).stroke).join(' '))
    expect(tag, 'no red in the boiled kettle but the board\'s rust accent', !/rgb\(2(55|4\d), 0, 0\)/.test(colours), colours.slice(0, 120))

    // Pressing it returns the setter
    await click(kettle.getByRole('button', { name: 'Set again', exact: true }))
    await page.waitForTimeout(300)
    expect(tag, 'Set again has the setter back, kettle resting', (await kettle.locator('.kettle-setter').count()) === 1 && (await kettle.locator('.kettle.resting').count()) === 1)
    expect(tag, 'it still holds its length', (await kettle.locator('.kettle-length').textContent()).trim() === '1 minute')

    // Stop returns it to its setter too
    await click(kettle.locator('.kettle-setter').getByRole('button', { name: 'Start', exact: true }))
    await page.waitForTimeout(300)
    await click(kettle.getByRole('button', { name: 'Stop', exact: true }))
    await page.waitForTimeout(300)
    expect(tag, 'Stop has it resting again with no clock', (await kettle.locator('.kettle.resting').count()) === 1 && (await time.count()) === 0)

    // Two kettles boiling in the same second: each sounds once
    await chooseTool(page, size, 'Timer')
    if (!size.hasTouch) await tapAt(page, size, await spot())
    await page.waitForTimeout(500)
    const idsNow = await ids(page)
    const other = idsNow[idsNow.length - 1]
    expect(tag, 'a second kettle stands beside the first', idsNow.length === before + 2 && other !== id, idsNow)
    const kettleB = kettleOf(page, other)
    await click(kettleB.locator('.kettle-setter').getByRole('button', { name: '5 minutes', exact: true }))
    for (let i = 0; i < 4; i++) await click(kettleB.locator('.kettle-setter').getByRole('button', { name: 'One minute less' }))
    // Stood apart, so each can be pressed
    const standing = await rectOf(page, `.thing.timer[data-thing="${other}"]`)
    await dragBy(page, size, cdp, await pointOn(page, other), standing.x + standing.w + 120 < w ? 130 : -130, 0, { rest: size.hasTouch ? 450 : 0 })
    await tapAt(page, size, await pointOn(page, id))
    await click(kettle.locator('.kettle-setter').getByRole('button', { name: 'Start', exact: true }))
    await tapAt(page, size, await pointOn(page, other))
    await click(kettleB.locator('.kettle-setter').getByRole('button', { name: 'Start', exact: true }))
    await page.waitForTimeout(300)
    const two = await tones(page)
    await page.clock.fastForward(61000)
    await page.waitForTimeout(400)
    await page.clock.runFor(500)
    expect(tag, 'both are boiled', (await page.locator('.thing.timer .kettle.boiled').count()) === 2)
    expect(tag, 'each chimed once and no more', (await tones(page)) - two === 6, { before: two, after: await tones(page) })
    expect(tag, 'embers are still unchanged', (await embers(page)) === emberStart)

    // A kettle that boils while it is far off the screen still sounds, once, and not again when it comes back into view
    await tapAt(page, size, await pointOn(page, id))
    await click(kettle.getByRole('button', { name: 'Set again', exact: true }))
    await click(kettle.locator('.kettle-setter').getByRole('button', { name: 'Start', exact: true }))
    await page.waitForTimeout(300)
    const farStart = await page.evaluate(() => Date.now())
    await tapAt(page, size, await spot())
    const kettleOnScreen = async () => {
      const r = await rectOf(page, `.thing.timer[data-thing="${id}"]`)
      return !!r && r.x + r.w > 0 && r.y + r.h > 0 && r.x < w && r.y < hgt
    }
    // Zoomed right in, then carried far by the wheel, the kettle is further than the board draws.
    const here = await rectOf(page, `.thing.timer[data-thing="${id}"]`)
    await page.mouse.move(here.x + here.w / 2, here.y + here.h / 2)
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -139)
    await page.keyboard.up('Control')
    await page.waitForTimeout(200)
    await page.mouse.wheel(0, 2400)
    await page.clock.runFor(400)
    await page.waitForTimeout(400)
    expect(tag, 'the going kettle has been panned so far that it is no longer drawn', (await kettleOf(page, id).count()) === 0)
    const farBefore = await tones(page)
    await page.clock.fastForward(farStart + 60000 - (await page.evaluate(() => Date.now())) + 300)
    await page.waitForTimeout(400)
    await page.clock.runFor(500)
    expect(tag, 'it sounded once while out of sight', (await tones(page)) - farBefore === 3, { before: farBefore, after: await tones(page) })
    await page.mouse.wheel(0, -2400)
    await page.clock.runFor(400)
    await page.waitForTimeout(400)
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, 139)
    await page.keyboard.up('Control')
    await page.waitForTimeout(300)
    await page.waitForTimeout(400)
    await page.clock.runFor(3000)
    expect(tag, 'back in view it is steaming', (await kettle.locator('.kettle.boiled').count()) === 1 && (await kettleOnScreen()))
    expect(tag, 'and it did not sound again', (await tones(page)) - farBefore === 3, { before: farBefore, after: await tones(page) })

    // A kettle that boiled while the board was closed is steaming on return, silent, saying nothing of how long ago
    await tapAt(page, size, await pointOn(page, id))
    await click(kettle.getByRole('button', { name: 'Set again', exact: true }))
    await click(kettle.locator('.kettle-setter').getByRole('button', { name: 'Start', exact: true }))
    await page.waitForTimeout(300)
    await page.clock.runFor(2000)
    await page.waitForTimeout(800)
    await page.goto('http://localhost:4173/art/bud.webp')
    await page.clock.fastForward(10 * 60000)
    await page.goto('http://localhost:4173/')
    await page.clock.resume()
    await page.waitForTimeout(800)
    await openTree(page)
    // On a phone the leaf's tag can sit under its neighbour's row here, so it is pressed by its own element.
    await openByElement(page)
    const back = await tones(page)
    expect(tag, 'on return the kettle is steaming', (await kettleOf(page, id).locator('.kettle.boiled').count()) === 1)
    const returned = (await kettleOf(page, id).innerText()).replace(/\s+/g, ' ').trim()
    expect(tag, 'it says only Boiled, nothing about how long ago', !SCOLDING.test(returned) && /Boiled/.test(returned), returned)
    expect(tag, 'no sound on return', back === 0, back)
    expect(tag, 'still no embers paid', (await embers(page)) === emberStart)

    // The fan on a phone, and the pen's pill
    if (size.hasTouch) {
      await page.getByRole('button', { name: 'Add something' }).tap()
      await page.waitForTimeout(300)
      const fan = await page.evaluate(() => [...document.querySelectorAll('.board-fan-list button')].map((b) => { const r = b.getBoundingClientRect(); return { name: b.textContent.trim(), x: r.x, y: r.y, r: r.right, b: r.bottom, h: r.height } }))
      const room = await page.evaluate(() => { const r = document.querySelector('.board-fan-list').getBoundingClientRect(); return { top: r.top, bottom: r.bottom } })
      expect(tag, 'the ten-row fan sits wholly on the screen', fan.length >= 10 && fan.every((p) => p.x >= 0 && p.y >= 0 && p.r <= w && p.b <= hgt) && room.top >= 0 && room.bottom <= hgt, { fan, room })
      expect(tag, 'it holds Timer', fan.some((p) => p.name === 'Timer'))
      await page.screenshot({ path: `${out}/phone-fan.png` })
      await page.getByRole('button', { name: 'Pen', exact: true }).tap()
      await page.waitForTimeout(400)
      const pill = await rectOf(page, '.board-held')
      const others = await page.evaluate(() => [...document.querySelectorAll('.board-control .icon-button, .board-fan > button, .board-bottom > *, .board-top > *')].map((el) => { const r = el.getBoundingClientRect(); return { cls: el.className.toString().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height } }))
      const clash = others.filter((o) => o.w > 0 && pill && o.x < pill.x + pill.w && o.x + o.w > pill.x && o.y < pill.y + pill.h && o.y + o.h > pill.y)
      expect(tag, 'the "Put the pen down" pill clashes with no other button', !!pill && clash.length === 0, { pill, clash })
      expect(tag, 'and it sits wholly on the screen', !!pill && pill.x >= 0 && pill.y >= 0 && pill.x + pill.w <= w && pill.y + pill.h <= hgt, pill)
      await page.screenshot({ path: `${out}/phone-pen-down.png` })
      await page.getByRole('button', { name: /^Put the pen down$/ }).tap()
    }

    // Near the left edge the selection bar keeps off the tool column, for a kettle and for a card
    if (!size.hasTouch) {
      for (const [tool, name] of [['Timer', 'kettle'], ['Card', 'card']]) {
        await tapAt(page, size, await spot())
        await chooseTool(page, size, tool)
        await tapAt(page, size, { x: 190, y: 380 })
        await page.waitForTimeout(400)
        if (!(await page.locator('.board-bar').count())) {
          await page.keyboard.press('Escape')
          await page.waitForTimeout(300)
        }
        const column = await rectOf(page, '.board-tools')
        const barNow = await rectOf(page, '.board-bar')
        expect(tag, `the bar for a ${name} near the left edge is on the screen`, !!barNow, barNow)
        expect(tag, `and it keeps clear of the tool column`, !!barNow && barNow.x >= column.x + column.w, { barNow, column })
        const covered = await page.evaluate(() => [...document.querySelectorAll('.board-dot')].slice(0, 4).map((b) => { const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return hit === b || b.contains(hit) }))
        expect(tag, `and every colour dot can be pressed`, covered.length === 4 && covered.every(Boolean), covered)
        if (name === 'kettle') await page.screenshot({ path: `${out}/${tag}-kettle-left-edge.png` })
      }
    }

    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()

    if (size.hasTouch) for (const side of SIDEWAYS) await fanReach(browser, side)
  }
}

module.exports = { timerSection }
