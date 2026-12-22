// Browser checks for a leaf's board, at wide-screen and phone size.
// usage: node board.cjs <screenshot folder> [section] [wide|phone]; exits 1 if any expectation fails
// PRODTY_URL says where the app is served; run.cjs sets it.
const { chromium } = require('playwright')
const { inkSection } = require('./board-ink.cjs')
const { timerSection } = require('./board-timer.cjs')
const { mapSection } = require('./board-map.cjs')
const { taperSection } = require('./board-taper.cjs')
const { treeSection } = require('./board-tree.cjs')
const { heavySection } = require('./board-heavy.cjs')
const { safeSection } = require('./board-safe.cjs')

const out = process.argv[2]
const only = process.argv[3]
const onlySize = process.argv[4]
if (!out) {
  console.error('usage: node board.cjs <screenshot folder> [section] [wide|phone]')
  process.exit(2)
}
const BASE = process.env.PRODTY_URL || 'http://localhost:4173/'
const SIZES = [
  { tag: 'wide', viewport: { width: 1440, height: 900 } },
  { tag: 'phone', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
]
const CANNOT_KEEP = 'This map cannot be kept on this device just now. It will last until you close the page.'

let failed = 0
function expect(tag, name, ok, detail) {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${tag}: ${name}${!ok && detail !== undefined ? `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`)
}

/** A ready camp, written once per tab so a reload keeps whatever the check changed. */
function seedCamp() {
  if (sessionStorage.getItem('board-check-seeded')) return
  sessionStorage.setItem('board-check-seeded', '1')
  const at = new Date(Date.now() - 86400000).toISOString()
  localStorage.setItem('prodty.state.v1', JSON.stringify({
    phase: 'ready', wizardName: 'Bill', embers: 20, pending: null, soundOn: false,
    trees: [{ id: 'tree-school', name: 'School', color: 'moss', createdAt: at }],
    tasks: [
      { id: 't1', treeId: 'tree-school', title: 'Study for the quiz', createdAt: at, status: 'open', due: 'Thursday',
        note: 'Chapters one to three. The professor said to focus on chapter three.',
        said: 'i have a quiz thursday, need to study ch 1-3, prof said focus on ch 3' },
      { id: 't2', treeId: 'tree-school', title: 'Email the registrar', createdAt: at, status: 'open' },
      { id: 't3', treeId: 'tree-school', title: 'Old essay', createdAt: at, status: 'dropped', closedAt: at },
    ],
  }))
}

/** The device refuses to keep anything, as in a private window. */
function refuseStorage() {
  IDBFactory.prototype.open = function () {
    throw new Error('The device refused to open storage')
  }
}

async function newPage(browser, size, extra = []) {
  const context = await browser.newContext({
    viewport: size.viewport, hasTouch: !!size.hasTouch, isMobile: !!size.isMobile, deviceScaleFactor: 1,
  })
  await context.addInitScript(seedCamp)
  for (const script of extra) await context.addInitScript(script)
  const page = await context.newPage()
  const errors = []
  const foreign = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol === 'data:' || url.protocol === 'blob:') return
    if (url.hostname !== 'localhost') foreign.push(r.url())
  })
  return { context, page, errors, foreign }
}

async function openTree(page) {
  await page.goto(BASE)
  await page.waitForTimeout(800)
  await page.click('.tree-tag >> nth=0')
  await page.waitForSelector('.tree-view')
  await page.waitForTimeout(400)
}

async function openLeaf(page, title) {
  await page.click(`.leaf-tag:has-text("${title}")`)
  await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
  await page.waitForTimeout(500)
}

const savedState = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('prodty.state.v1')))

/** The world's camera, read back from its transform: translate(tx, ty) scale(z). */
async function camera(page) {
  return page.evaluate(() => {
    const t = document.querySelector('.board-world').style.transform
    const n = t.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g).map(Number)
    return { tx: n[0], ty: n[1], z: n[2], raw: t }
  })
}
/** What Taper's box meets: the person's things, and the controls over the paper. */
const taperStandsOn = (page) =>
  page.evaluate(() => {
    const me = document.querySelector('.board-world .taper-sprite')?.getBoundingClientRect()
    if (!me) return { things: ['no Taper'], controls: [] }
    const meets = (r) => r.width > 0 && me.left < r.right - 0.5 && r.left < me.right - 0.5 && me.top < r.bottom - 0.5 && r.top < me.bottom - 0.5
    const things = [...document.querySelectorAll('.board-world > .thing:is(.card, .writing, .checklist, .picture, .link, .timer)')]
      .filter((el) => meets((el.querySelector(':scope > .thing-body') ?? el).getBoundingClientRect()))
      .map((el) => el.dataset.thing.slice(0, 8))
    const controls = [...document.querySelectorAll('.board-top > *, .board-tools, .board-minimap, .board-bottom > *, .taper-line')]
      .filter((el) => meets(el.getBoundingClientRect()))
      .map((el) => el.className)
    const editing = document.querySelector('.board-world > .thing.editing')?.dataset.thing.slice(0, 8) ?? null
    return { things, controls, editing, others: things.filter((id) => id !== editing) }
  })

/**
 * Where Taper's box meets the thing being written, which of the two is drawn on top, read from pixels.
 * Four pictures of that patch: as it is, without him, without the card, and without both.
 * He shows in the patch if the last two differ; the card is over him if taking him away changes nothing.
 */
async function cardOverTaper(page) {
  const patch = await page.evaluate(() => {
    const me = document.querySelector('.board-world .taper-sprite')?.getBoundingClientRect()
    const card = document.querySelector('.board-world > .thing.editing')
    const r = (card?.querySelector(':scope > .thing-body') ?? card)?.getBoundingClientRect()
    if (!me || !r) return null
    // Two pixels in from the card's soft edge, where its border is part see-through.
    const x = Math.ceil(Math.max(me.left, r.left + 2)), y = Math.ceil(Math.max(me.top, r.top + 2))
    const w = Math.floor(Math.min(me.right, r.right - 2)) - x, h = Math.floor(Math.min(me.bottom, r.bottom - 2)) - y
    return w > 2 && h > 2 ? { x, y, width: w, height: h } : null
  })
  if (!patch) return { meets: false }
  // Nothing may move between the pictures: no blinking caret, no flicker.
  const freeze = await page.addStyleTag({ content: '*, *::before, *::after { animation-play-state: paused !important; transition: none !important; caret-color: transparent !important }' })
  const hide = (sel, on) => page.evaluate(([s, o]) => { document.querySelector(s).style.opacity = o ? '0' : '' }, [sel, on])
  const shot = async () => (await page.screenshot({ clip: patch })).toString('base64')
  const TAPER = '.board-world > .taper', CARD = '.board-world > .thing.editing'
  await page.waitForTimeout(100)
  const asIs = await shot()
  await hide(TAPER, true)
  const noTaper = await shot()
  await hide(CARD, true)
  const neither = await shot()
  await hide(TAPER, false)
  const noCard = await shot()
  await hide(CARD, false)
  await freeze.evaluate((el) => el.remove())
  return { meets: true, patch, heShows: noCard !== neither, cardOver: asIs === noTaper }
}

/** Waits until the world has stopped moving: a glide or a coast has ended. */
async function still(page) {
  let last = ''
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(150)
    const now = (await camera(page)).raw
    const moving = await page.evaluate(() => document.querySelector('.board').classList.contains('moving'))
    if (now === last && !moving) return
    last = now
  }
}
const worldAt = (cam, sx, sy) => ({ x: (sx - cam.tx) / cam.z, y: (sy - cam.ty) / cam.z })

/**
 * The person's things that lie under a control: the top buttons, the tool column, the small map, the
 * buttons at the foot or his line. With `ids`, only those things (areas included); else every card,
 * writing, checklist, picture, link card and kettle.
 */
async function underControls(page, ids = null) {
  return page.evaluate((ids) => {
    const boxes = [...document.querySelectorAll('.board-top > *, .board-tools, .board-minimap, .board-bottom > *, .taper-line')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
    const els = ids
      ? [...document.querySelectorAll('.board-world > [data-thing]')].filter((el) => ids.includes(el.dataset.thing))
      : [...document.querySelectorAll('.board-world > .thing:is(.card, .writing, .checklist, .picture, .link, .timer)')]
    const out = []
    for (const el of els) {
      const r = (el.querySelector(':scope > .thing-body') ?? el).getBoundingClientRect()
      const hit = boxes.find((b) => r.left < b.right - 0.5 && b.left < r.right - 0.5 && r.top < b.bottom - 0.5 && b.top < r.bottom - 0.5)
      if (hit) out.push({ id: el.dataset.thing.slice(0, 8), thing: [r.left, r.top, r.right, r.bottom].map(Math.round), control: [hit.left, hit.top, hit.right, hit.bottom].map(Math.round) })
    }
    return out
  }, ids)
}

async function controlOpacity(page) {
  return page.evaluate(() => Math.max(...[...document.querySelectorAll('.board-control')].map((el) => Number(getComputedStyle(el).opacity))))
}

async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
}

async function sectionOpen(browser, size) {
  const { tag } = size
  const { context, page, errors, foreign } = await newPage(browser, size)
  const { width: w, height: h } = size.viewport

  // Opening the board
  await openTree(page)
  await openLeaf(page, 'Study for the quiz')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/${tag}-open.png` })
  const firstView = await underControls(page)
  expect(tag, 'the first view keeps every card clear of the controls', firstView.length === 0, firstView)

  const fill = await page.evaluate(() => {
    const b = document.querySelector('.board').getBoundingClientRect()
    return { x: b.x, y: b.y, w: b.width, h: b.height, iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth }
  })
  expect(tag, '.board fills the viewport exactly', fill.x === 0 && fill.y === 0 && fill.w === fill.iw && fill.h === fill.ih, fill)
  expect(tag, 'no sideways scroll', fill.sw === fill.iw, fill)

  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    return { fell: document.fonts.check('16px "IM Fell English SC"'), caveat: document.fonts.check('16px Caveat') }
  })
  expect(tag, 'IM Fell English SC and Caveat are loaded', fonts.fell && fonts.caveat, fonts)

  // Moving
  if (!size.hasTouch) {
    await page.mouse.move(w / 2, h / 2)
    const before = await camera(page)
    await page.mouse.wheel(0, 160)
    await page.waitForTimeout(250)
    const after = await camera(page)
    expect(tag, 'the wheel moves the world', after.raw !== before.raw && after.z === before.z, { before: before.raw, after: after.raw })

    const px = 900, py = 380
    await page.mouse.move(px, py)
    const c0 = await camera(page)
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -60)
    await page.keyboard.up('Control')
    await page.waitForTimeout(250)
    const c1 = await camera(page)
    const a = worldAt(c0, px, py), b = worldAt(c1, px, py)
    const drift = Math.hypot((a.x - b.x) * c1.z, (a.y - b.y) * c1.z)
    expect(tag, 'Ctrl and the wheel zoom', c1.z !== c0.z, { before: c0.z, after: c1.z })
    expect(tag, 'the point under the pointer stays within 1 px', drift <= 1, { drift })

    // Dragging empty paper with the mouse pans too.
    const d0 = await camera(page)
    await page.mouse.move(600, 500)
    await page.mouse.down()
    await page.mouse.move(520, 440, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(250)
    const d1 = await camera(page)
    expect(tag, 'dragging empty paper pans', Math.abs(d1.tx - d0.tx - -80) < 1.5 && Math.abs(d1.ty - d0.ty - -60) < 1.5, { before: d0.raw, after: d1.raw })
  } else {
    const cdp = await context.newCDPSession(page)
    const before = await camera(page)
    await touch(cdp, 'touchStart', [[200, 520]])
    for (let i = 1; i <= 8; i++) {
      await touch(cdp, 'touchMove', [[200 - i * 10, 520 - i * 14]])
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(300)
    const during = await controlOpacity(page)
    await touch(cdp, 'touchEnd', [])
    const after = await camera(page)
    expect(tag, 'a one-finger drag moves the world', after.raw !== before.raw, { before: before.raw, after: after.raw })
    expect(tag, 'controls fade while the paper moves', during < 0.3, { during })
    await page.waitForTimeout(1500)
    const later = await controlOpacity(page)
    expect(tag, 'controls come back after', later === 1, { later })

    const p0 = await camera(page)
    await touch(cdp, 'touchStart', [[160, 420], [230, 420]])
    for (let i = 1; i <= 8; i++) {
      await touch(cdp, 'touchMove', [[160 - i * 8, 420], [230 + i * 8, 420]])
      await page.waitForTimeout(16)
    }
    await touch(cdp, 'touchEnd', [])
    await page.waitForTimeout(400)
    const p1 = await camera(page)
    expect(tag, 'a two-finger pinch zooms', p1.z > p0.z * 1.2, { before: p0.z, after: p1.z })

    const boxes = await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.style.cssText = 'position:fixed;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)'
      document.body.appendChild(probe)
      const cs = getComputedStyle(probe)
      const safe = { top: parseFloat(cs.paddingTop), bottom: parseFloat(cs.paddingBottom) }
      probe.remove()
      const rects = [...document.querySelectorAll('.board-control')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0)
      return { safe, rects: rects.map((r) => ({ top: r.top, bottom: r.bottom })), h: innerHeight }
    })
    const bad = boxes.rects.filter((r) => (r.top < boxes.h / 2 ? r.bottom > 64 + boxes.safe.top : r.top < boxes.h - 64 - boxes.safe.bottom))
    expect(tag, 'phone controls keep within 64 px of the top and bottom', boxes.rects.length > 0 && bad.length === 0, { bad, safe: boxes.safe })
  }

  // See it all, and back
  await page.getByRole('button', { name: 'See it all' }).click()
  await still(page)
  const sheet = await page.evaluate(() => {
    const r = document.querySelector('.board-sheet').getBoundingClientRect()
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, iw: innerWidth, ih: innerHeight }
  })
  expect(tag, 'See it all shows the whole sheet', sheet.left >= -1 && sheet.top >= -1 && sheet.right <= sheet.iw + 1 && sheet.bottom <= sheet.ih + 1, sheet)
  // Let the controls finish fading back in and the paper finish drawing.
  await page.waitForFunction(() => [...document.querySelectorAll('.board-control')].every((el) => el.getAnimations().length === 0), null, { timeout: 8000 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/${tag}-far.png` })
  const farUnder = await underControls(page)
  expect(tag, 'seeing it all keeps every card clear of the controls', farUnder.length === 0, farUnder)
  const far = await camera(page)
  await page.getByRole('button', { name: 'Back to my notes' }).click()
  await still(page)
  const near = await camera(page)
  const homeUnder = await underControls(page)
  expect(tag, 'back at the notes every card is clear of the controls', homeUnder.length === 0, homeUnder)
  const again = await page.getByRole('button', { name: 'See it all' }).count()
  expect(tag, 'the toggle returns to the notes', near.z > far.z && again === 1, { far: far.z, near: near.z, again })

  // Remembering where you were
  await page.mouse.move(w / 2, h / 2)
  if (!size.hasTouch) await page.mouse.wheel(40, 90)
  else {
    const cdp = await context.newCDPSession(page)
    await touch(cdp, 'touchStart', [[200, 500]])
    await touch(cdp, 'touchMove', [[180, 470]])
    await touch(cdp, 'touchMove', [[170, 450]])
    await page.waitForTimeout(100)
    await touch(cdp, 'touchEnd', [])
  }
  await still(page)
  const kept = await camera(page)
  await page.reload()
  await page.waitForTimeout(800)
  await page.click('.tree-tag >> nth=0')
  await page.waitForSelector('.tree-view')
  await page.waitForTimeout(300)
  await openLeaf(page, 'Study for the quiz')
  const back = await camera(page)
  expect(tag, 'after a reload the board opens where it was left', back.raw === kept.raw, { kept: kept.raw, back: back.raw })

  // Back to the tree
  await page.getByRole('button', { name: /^Back to/ }).click()
  await page.waitForTimeout(400)
  const tree = await page.evaluate(() => ({ tree: !!document.querySelector('.tree-view'), board: !!document.querySelector('.board') }))
  expect(tag, 'Back shows the tree', tree.tree && !tree.board, tree)

  // Done from the leaf's button
  await openLeaf(page, 'Email the registrar')
  const embers0 = (await savedState(page)).embers
  await page.click('[data-task="t2"]')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${out}/${tag}-menu.png` })
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.waitForTimeout(600)
  const s1 = await savedState(page)
  const t2 = s1.tasks.find((t) => t.id === 't2')
  const showing = await page.evaluate(() => !!document.querySelector('.board[data-ready="true"]'))
  const label = await page.evaluate(() => {
    const el = document.querySelector('[data-task="t2"]')
    return el.getAttribute('aria-label') || el.textContent
  })
  expect(tag, 'Done saves the task as done', t2.status === 'done', t2)
  expect(tag, 'embers rise by 10', s1.embers === embers0 + 10, { before: embers0, after: s1.embers })
  expect(tag, 'the board is still showing', showing)
  expect(tag, 'the leaf button now reads Finished', /Finished/.test(label), label)

  expect(tag, 'no page errors', errors.length === 0, errors)
  expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
  await context.close()

  // A device that refuses to keep anything
  const blocked = await newPage(browser, size, [refuseStorage])
  await openTree(blocked.page)
  await openLeaf(blocked.page, 'Study for the quiz')
  const line = await blocked.page.getByText(CANNOT_KEEP).count()
  expect(tag, 'with saving refused the board opens and says it cannot be kept', line === 1, { line })
  expect(tag, 'with saving refused there is no page error', blocked.errors.length === 0, blocked.errors)
  await blocked.page.screenshot({ path: `${out}/${tag}-cannot-keep.png` })
  await blocked.context.close()
}

/** A point on empty paper, in screen pixels: nothing on the board and no control under it. */
async function emptySpot(page, candidates) {
  return page.evaluate((points) => {
    // Clear for 24 px around: a phone moves a tap onto anything close enough to it.
    const clear = (x, y) => {
      const el = document.elementFromPoint(x, y)
      return el && el.closest('.board') && !el.closest('[data-thing], .board-control, button, textarea')
    }
    const around = [[0, 0], [-24, 0], [24, 0], [0, -24], [0, 24], [-24, -24], [24, 24], [-24, 24], [24, -24]]
    for (const [x, y] of points) if (around.every(([dx, dy]) => clear(x + dx, y + dy))) return { x, y }
    return null
  }, candidates)
}

/** Double-click with the mouse, or two quick taps with a finger. */
async function doubleTap(page, size, at) {
  if (size.hasTouch) {
    await page.touchscreen.tap(at.x, at.y)
    await page.waitForTimeout(60)
    await page.touchscreen.tap(at.x, at.y)
  } else await page.mouse.dblclick(at.x, at.y)
  await page.waitForTimeout(250)
}

async function tapAt(page, size, at) {
  if (size.hasTouch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
  await page.waitForTimeout(250)
}

/** Every thing on screen: its id, kind, text and box. */
const thingsOnScreen = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-thing]')].map((el) => {
      const r = el.getBoundingClientRect()
      return { id: el.dataset.thing, kind: el.className, text: el.innerText, x: r.x, y: r.y, w: r.width, h: r.height }
    }))
/** Short enough to print. */
const brief = (things) => things.map((t) => ({ ...t, text: t.text.slice(0, 30), x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10, w: Math.round(t.w), h: Math.round(t.h) }))

/** Inside a thing being edited, where the caret is. */
const focusedThing = (page) =>
  page.evaluate(() => {
    const el = document.activeElement
    const thing = el && el.tagName === 'TEXTAREA' ? el.closest('[data-thing]') : null
    return thing ? { id: thing.dataset.thing, kind: thing.className } : null
  })

/** Chooses a tool: from the column on a wide screen, from the + fan on a phone. */
async function chooseTool(page, size, name, shot) {
  if (size.hasTouch) {
    await page.getByRole('button', { name: 'Add something' }).tap()
    await page.waitForTimeout(250)
    if (shot) await page.screenshot({ path: `${out}/${shot}.png` })
    await page.getByRole('button', { name, exact: true }).tap()
  } else await page.getByRole('button', { name, exact: true }).click()
  await page.waitForTimeout(250)
}

async function sectionWrite(browser, size) {
  const { tag } = size
  const { context, page, errors, foreign } = await newPage(browser, size)
  const { width: w, height: h } = size.viewport
  const NOTE = 'Chapters one to three. The professor said to focus on chapter three.'

  await openTree(page)
  await openLeaf(page, 'Study for the quiz')
  await page.waitForTimeout(400)
  if (tag === 'phone') await page.screenshot({ path: `${out}/${tag}-first.png` })

  // The first opening shows the task's note on a card.
  const first = await thingsOnScreen(page)
  const noteCard = first.find((t) => /\bcard\b/.test(t.kind) && t.text.trim() === NOTE)
  expect(tag, 'a new board shows a card holding the task\'s note', !!noteCard, first.map((t) => t.text.slice(0, 40)))
  expect(tag, 'the note card is fully on screen', !!noteCard && noteCard.x >= 0 && noteCard.y >= 0 && noteCard.x + noteCard.w <= w && noteCard.y + noteCard.h <= h, noteCard && brief([noteCard]))

  const grid = []
  for (let y = 0.22; y < 0.9; y += 0.08) for (let x = 0.12; x < 0.9; x += 0.08) grid.push([Math.round(w * x), Math.round(h * y)])
  const spot = async () => {
    const found = await emptySpot(page, grid)
    if (!found) throw new Error('no empty paper on screen')
    return found
  }
  const away = async () => tapAt(page, size, await spot())

  // Writing straight on the paper
  const SAID = 'professor said focus on chapter 3'
  await doubleTap(page, size, await spot())
  await page.keyboard.type(SAID, { delay: 10 })
  await away()
  const written = (await thingsOnScreen(page)).filter((t) => /\bwriting\b/.test(t.kind))
  expect(tag, 'double-tapping the paper and typing leaves writing', written.length === 1 && written[0].text.trim() === SAID, brief(written))

  const before = (await thingsOnScreen(page)).length
  await doubleTap(page, size, await spot())
  const caret = await focusedThing(page)
  await away()
  const after = (await thingsOnScreen(page)).length
  expect(tag, 'the caret is on the paper after a double-tap', !!caret && /\bwriting\b/.test(caret.kind), caret)
  expect(tag, 'writing nothing leaves nothing', after === before, { before, after })

  // A card from the tools
  const cardsBefore = (await thingsOnScreen(page)).filter((t) => /\bcard\b/.test(t.kind)).map((t) => t.id)
  let cardAt = null
  if (size.hasTouch) await chooseTool(page, size, 'Card', `${tag}-fan-open`)
  else {
    await chooseTool(page, size, 'Card')
    cardAt = await spot()
    await tapAt(page, size, cardAt)
  }
  const cards = (await thingsOnScreen(page)).filter((t) => /\bcard\b/.test(t.kind) && !cardsBefore.includes(t.id))
  const card = cards[0]
  const cardCaret = await focusedThing(page)
  expect(tag, 'the Card tool pins one new card', cards.length === 1, brief(cards))
  if (card) {
    const cx = card.x + card.w / 2, cy = card.y + card.h / 2
    const near = cardAt ? Math.abs(cx - cardAt.x) < card.w / 2 + 4 && Math.abs(cy - cardAt.y) < card.h / 2 + 30 : Math.abs(cx - w / 2) < 60 && Math.abs(cy - h / 2) < 80
    expect(tag, cardAt ? 'the card is where the paper was clicked' : 'the card is in the middle of the screen', near, { card: brief([card])[0], cardAt })
  }
  expect(tag, 'the caret is in the new card', !!card && !!cardCaret && cardCaret.id === card.id, { cardCaret })

  // What is typed is shown as words, never run
  const TRICK = '<b>bold</b><img src=x onerror=alert(1)>'
  await page.keyboard.type(TRICK, { delay: 5 })
  await away()
  const trick = await page.evaluate((id) => ({
    tags: document.querySelectorAll('.thing b, .thing img').length,
    text: document.querySelector(`[data-thing="${id}"] .thing-text`)?.textContent,
  }), card && card.id)
  expect(tag, 'typed markup makes no elements', trick.tags === 0, trick)
  expect(tag, 'the card\'s text is exactly what was typed', trick.text === TRICK, trick)

  // A checklist
  const listsBefore = (await thingsOnScreen(page)).filter((t) => /\bchecklist\b/.test(t.kind)).length
  await chooseTool(page, size, 'Checklist')
  if (!size.hasTouch) await tapAt(page, size, await spot())
  const listCaret = await page.evaluate(() => !!document.activeElement?.closest('.check-title'))
  expect(tag, 'a new checklist starts with the caret in its title', listCaret)
  await page.keyboard.type('Chapters', { delay: 10 })
  await page.keyboard.press('Enter')
  await page.keyboard.type('Chapter 1', { delay: 10 })
  await page.keyboard.press('Enter')
  await page.keyboard.type('Chapter 2', { delay: 10 })
  await page.keyboard.press('Enter')
  await page.keyboard.type('Chapter 3', { delay: 10 })
  await away()
  const list = await page.evaluate(() => {
    const el = document.querySelector('.thing.checklist')
    return el && { id: el.dataset.thing, title: el.querySelector('.check-title')?.textContent, lines: [...el.querySelectorAll('.check-line')].map((l) => l.textContent) }
  })
  expect(tag, 'Enter adds lines: a title and three lines', !!list && list.title === 'Chapters' && JSON.stringify(list.lines) === JSON.stringify(['Chapter 1', 'Chapter 2', 'Chapter 3']), list)
  const ticks = page.locator('.thing.checklist [role="checkbox"]')
  for (const i of [0, 1]) {
    if (size.hasTouch) await ticks.nth(i).tap()
    else await ticks.nth(i).click()
    await page.waitForTimeout(150)
  }
  const ticked = await page.evaluate(() => [...document.querySelectorAll('.thing.checklist [role="checkbox"]')].map((b) => b.getAttribute('aria-checked')))
  const listsAfter = (await thingsOnScreen(page)).filter((t) => /\bchecklist\b/.test(t.kind)).length
  expect(tag, 'ticking two boxes ticks two', JSON.stringify(ticked) === '["true","true","false"]' && listsAfter === listsBefore + 1, { ticked, listsAfter })
  // Nothing placed buries another: each thing still has a point on screen to see and tap.
  const hidden = await page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('[data-thing]')) {
      const id = el.dataset.thing
      const r = el.getBoundingClientRect()
      let seen = false
      for (let y = Math.max(r.top, 0) + 3; !seen && y < Math.min(r.bottom, innerHeight) - 3; y += 6) {
        for (let x = Math.max(r.left, 0) + 3; !seen && x < Math.min(r.right, innerWidth) - 3; x += 6) {
          const hit = document.elementFromPoint(x, y)
          if (hit && !hit.closest('.board-control') && hit.closest('[data-thing]')?.dataset.thing === id) seen = true
        }
      }
      if (!seen) out.push({ kind: el.className, text: el.innerText.slice(0, 30) })
    }
    return out
  })
  expect(tag, 'after a card then a checklist, every thing can still be seen and tapped', hidden.length === 0, hidden)
  await page.screenshot({ path: `${out}/${tag}-write.png` })

  // The phone keyboard: the thing being edited stays in sight
  if (size.hasTouch) {
    const target = (await thingsOnScreen(page)).find((t) => /\bcard\b/.test(t.kind) && t.text.trim() === NOTE)
    if (!target) throw new Error('the note card is not on screen')
    // Bring the card low on the screen, where a keyboard would cover it.
    const drop = Math.round(600 - target.y)
    const from = await emptySpot(page, grid.filter(([, y]) => y + drop > 20 && y + drop < h - 20))
    if (!from) throw new Error('no empty paper to drag from')
    const cdp = await context.newCDPSession(page)
    await touch(cdp, 'touchStart', [[from.x, from.y]])
    for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [[from.x, from.y + (drop * i) / 10]])
    await page.waitForTimeout(150)
    await touch(cdp, 'touchEnd', [])
    await still(page)
    const low = (await thingsOnScreen(page)).find((t) => t.id === target.id)
    // A point that is really on the card, not on anything lying over it, such as a handle once it is picked out.
    const onCard = () => page.evaluate(({ id, r }) => {
      for (let y = r.y + 12; y < Math.min(r.y + r.h, innerHeight) - 6; y += 8) {
        for (let x = r.x + 12; x < r.x + r.w - 12; x += 12) {
          const el = document.elementFromPoint(x, y)
          if (el && el.closest('[data-thing]')?.dataset.thing === id) return { x, y }
        }
      }
      return null
    }, { id: target.id, r: low })
    const on = await onCard()
    if (!on) throw new Error('nowhere to tap the note card')
    await tapAt(page, size, on)
    await page.waitForTimeout(400)
    const again = await onCard()
    if (!again) throw new Error('nowhere to tap the picked note card')
    await tapAt(page, size, again)
    const editingNow = await focusedThing(page)
    await page.setViewportSize({ width: 390, height: 480 })
    await page.waitForTimeout(500)
    const seen = (await thingsOnScreen(page)).find((t) => t.id === target.id)
    const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }))
    expect(tag, 'the note card starts low, under where a keyboard would be', low.y + low.h > 480, brief([low]))
    expect(tag, 'tapping a selected card edits it', !!editingNow && editingNow.id === target.id, editingNow)
    expect(tag, 'with the keyboard up the card being edited stays fully in view', !!seen && seen.y >= 0 && seen.y + seen.h <= 480 && seen.x >= 0 && seen.x + seen.w <= 390, { before: brief([low]), after: seen && brief([seen]) })
    expect(tag, 'the page itself stays at scroll 0', scroll.x === 0 && scroll.y === 0, scroll)
    const topButtons = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.board-top > *')].map((el) => el.getBoundingClientRect().bottom)))
    expect(tag, 'with the keyboard up the card being edited is clear of the top buttons', !!seen && seen.y >= topButtons, { top: topButtons, card: seen && brief([seen]) })
    await page.screenshot({ path: `${out}/${tag}-keyboard.png` })
    // Typing on until the card grows: the line being written stays between the top buttons and the keyboard.
    const caretLine = () => page.evaluate(() => {
      const ta = document.activeElement
      if (!ta || ta.tagName !== 'TEXTAREA') return null
      const r = ta.getBoundingClientRect()
      const line = parseFloat(getComputedStyle(ta).lineHeight) * (r.height / ta.offsetHeight)
      return { top: Math.round(r.bottom - line), bottom: Math.round(r.bottom), h: Math.round(r.height) }
    })
    // The keyboard's top is the foot of the short screen; his line and the round buttons sit just above it.
    const foot = await page.evaluate(() => Math.min(480, ...[...document.querySelectorAll('.taper-line, .board-bottom > *')].map((el) => el.getBoundingClientRect().top)))
    await page.keyboard.press('Control+End')
    const grew = [await caretLine()]
    for (let i = 1; i <= 12; i++) {
      await page.keyboard.press('Enter')
      await page.keyboard.type(`another line ${i}`, { delay: 5 })
      await page.waitForTimeout(350)
      grew.push(await caretLine())
    }
    const bad = grew.filter((c) => !c || c.top < topButtons || c.bottom > foot)
    // Time for him to see the card has grown onto him, and to walk aside.
    await page.waitForTimeout(1200)
    const taperNow = await taperStandsOn(page)
    const over = await cardOverTaper(page)
    expect(tag, 'at 390x480, typing until the card grows keeps the line being written between the top buttons and the keyboard; Taper meets no other thing and no control, and where he meets the card being written the card is drawn over him', grew[grew.length - 1]?.h > grew[0]?.h && bad.length === 0 && taperNow.others.length === 0 && taperNow.controls.length === 0 && (!over.meets || over.cardOver), { top: topButtons, foot, grew, taper: taperNow, over })
    await page.screenshot({ path: `${out}/${tag}-keyboard-grown.png` })
    await page.setViewportSize(size.viewport)
    await page.waitForTimeout(300)
    await away()
  } else {
    // On a wide screen too: a new card he stands beside grows by twelve lines; he meets no other thing, and the card is over him.
    await chooseTool(page, size, 'Card')
    await tapAt(page, size, await spot())
    await page.waitForTimeout(900)
    const beside = await taperStandsOn(page)
    await page.keyboard.type('a card to grow', { delay: 5 })
    for (let i = 1; i <= 12; i++) {
      await page.keyboard.press('Enter')
      await page.keyboard.type(`another line ${i}`, { delay: 5 })
      await page.waitForTimeout(200)
    }
    await page.waitForTimeout(1200)
    const taperNow = await taperStandsOn(page)
    const over = await cardOverTaper(page)
    expect(tag, 'typing twelve lines into a card he stands beside leaves Taper meeting no other thing and no control, and where he meets the card being written the card is drawn over him', beside.things.length === 0 && taperNow.others.length === 0 && taperNow.controls.length === 0 && (!over.meets || over.cardOver), { beside, taper: taperNow, over })
    await page.screenshot({ path: `${out}/${tag}-keyboard-grown.png` })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }

  // A very long paste stays inside its width
  await doubleTap(page, size, await spot())
  await page.keyboard.insertText('abcdefghij'.repeat(1000) + ' ' + 'chapter three '.repeat(714) + 'end')
  await page.waitForTimeout(300)
  const long = await page.evaluate(() => {
    const el = document.activeElement?.closest('[data-thing]')
    const t = document.querySelector('.board-world').style.transform
    const z = Number(t.match(/scale\(([^)]+)\)/)[1])
    return el && { width: el.getBoundingClientRect().width, w: 420 * z, length: el.querySelector('textarea').value.length, sw: document.documentElement.scrollWidth, iw: innerWidth, bx: document.querySelector('.board').scrollLeft }
  })
  expect(tag, 'a 20,000 character paste makes no sideways scroll', !!long && long.length === 20000 && long.sw === long.iw && long.bx === 0, long)
  expect(tag, 'the long writing is no wider than its w on screen', !!long && long.width <= long.w + 1, long)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)

  // Reload: everything where it was
  await still(page)
  await page.waitForTimeout(700)
  const kept = await thingsOnScreen(page)
  await page.reload()
  await page.waitForTimeout(800)
  await page.click('.tree-tag >> nth=0')
  await page.waitForSelector('.tree-view')
  await page.waitForTimeout(300)
  await openLeaf(page, 'Study for the quiz')
  await page.waitForTimeout(300)
  const back = await thingsOnScreen(page)
  const moved = kept.filter((k) => {
    const b = back.find((t) => t.id === k.id)
    return !b || Math.abs(b.x - k.x) > 1 || Math.abs(b.y - k.y) > 1
  })
  expect(tag, 'after a reload every thing is within 1 px of where it was', kept.length > 0 && moved.length === 0, { kept: kept.length, moved: brief(moved), back: brief(back) })
  // Writing follows its end into view, so after the long paste the checklist may be off the screen: see it all first.
  await press(page, size, 'See it all')
  await still(page)
  const tickedBack = await page.evaluate(() => [...document.querySelectorAll('.thing.checklist [role="checkbox"]')].map((b) => b.getAttribute('aria-checked')))
  expect(tag, 'the ticks are kept', JSON.stringify(tickedBack) === '["true","true","false"]', tickedBack)
  const summary = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('prodty.state.v1'))
    const task = state.tasks.find((t) => t.id === 't1')
    return JSON.parse(localStorage.getItem('prodty.boards.v1') || '{}')[task.boardId || task.id]
  })
  expect(tag, 'the summary holds done 2 of 3', !!summary && summary.done === 2 && summary.total === 3, summary)

  expect(tag, 'no page errors', errors.length === 0, errors)
  expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
  await context.close()
}

/** Every thing in the world as the document has it: place, size, turn and colour, lowest layer first. */
const worldThings = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.board-world > [data-thing]')].map((el) => {
      const n = el.style.transform.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g).map(Number)
      const turn = parseFloat(el.querySelector('.thing-body').style.rotate) || 0
      return {
        id: el.dataset.thing,
        x: n[0], y: n[1], scale: n[2],
        w: parseFloat(el.style.width || el.style.maxWidth),
        turn,
        color: ['gold', 'rust', 'moss'].find((c) => el.classList.contains(c)) || 'plain',
        selected: el.classList.contains('selected'),
      }
    }))
const thingNamed = async (page, id) => (await worldThings(page)).find((t) => t.id === id)
/** What undo should bring back: everything but which things are picked out, rounded. */
const shape = (things) => JSON.stringify(things.map((t) => ({ id: t.id.slice(0, 8), x: +t.x.toFixed(1), y: +t.y.toFixed(1), scale: +t.scale.toFixed(3), w: +t.w.toFixed(1), turn: +t.turn.toFixed(1), color: t.color })))

/** A point that is really on the thing, not on anything over it or on a control, as near its middle as can be. */
async function pointOn(page, id, avoid = null) {
  return page.evaluate(({ id, avoid }) => {
    const el = document.querySelector(`[data-thing="${id}"]`)
    if (!el) return null
    const r = el.getBoundingClientRect()
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2
    const points = []
    for (let dy = 0; dy < r.height / 2; dy += 6) for (let dx = 0; dx < r.width / 2; dx += 6) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) points.push([cx + dx * sx, cy + dy * sy])
    points.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))
    for (const [x, y] of points) {
      if (x < 8 || y < 8 || x > innerWidth - 8 || y > innerHeight - 8) continue
      if (avoid && x > avoid.x - 30 && x < avoid.x + avoid.w + 30 && y > avoid.y - 30 && y < avoid.y + avoid.h + 30) continue
      // Clear for 12 px around, so a finger lands on it too.
      const ok = [[0, 0], [-12, 0], [12, 0], [0, -12], [0, 12]].every(([ox, oy]) => {
        const hit = document.elementFromPoint(x + ox, y + oy)
        return hit && !hit.closest('.board-control, .board-picked, button, textarea') && hit.closest('[data-thing]')?.dataset.thing === id
      })
      if (ok) return { x, y }
    }
    return null
  }, { id, avoid })
}

/** The thing drawn on top at a point on the screen, looking through the handles and bar over it. */
const topAt = (page, p) => page.evaluate(({ x, y }) => {
  for (const el of document.elementsFromPoint(x, y)) {
    if (el.closest('.board-picked, .board-control')) continue
    return el.closest('[data-thing]')?.dataset.thing ?? null
  }
  return null
}, p)
const rectOf = (page, selector) => page.evaluate((s) => {
  const el = document.querySelector(s)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.x, y: r.y, w: r.width, h: r.height }
}, selector)
const overlapOf = (a, b) => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

/** Drags from one screen point by (dx, dy): the mouse, or one finger, optionally after resting first. */
async function dragBy(page, size, cdp, from, dx, dy, { rest = 0, steps = 10 } = {}) {
  if (size.hasTouch) {
    await touch(cdp, 'touchStart', [[from.x, from.y]])
    if (rest) await page.waitForTimeout(rest)
    for (let i = 1; i <= steps; i++) {
      await touch(cdp, 'touchMove', [[from.x + (dx * i) / steps, from.y + (dy * i) / steps]])
      await page.waitForTimeout(16)
    }
    // Rest before lifting, so the paper does not coast.
    await page.waitForTimeout(140)
    await touch(cdp, 'touchEnd', [])
  } else {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    if (rest) await page.waitForTimeout(rest)
    await page.mouse.move(from.x + dx, from.y + dy, { steps })
    await page.mouse.up()
  }
  await page.waitForTimeout(300)
}

async function handleAt(page, name) {
  const r = await rectOf(page, `.board-handle[data-handle="${name}"]`)
  return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }
}

async function press(page, size, name) {
  const button = page.getByRole('button', { name, exact: true })
  if (size.hasTouch) await button.tap()
  else await button.click()
  await page.waitForTimeout(250)
}

/** On a phone, Undo, Redo and the fallen tray sit at the top of the + fan. */
async function openFan(page, size) {
  if (!size.hasTouch) return
  const open = await page.getByRole('button', { name: 'Add something' }).getAttribute('aria-expanded')
  if (open !== 'true') await press(page, size, 'Add something')
}
async function closeFan(page, size) {
  if (!size.hasTouch) return
  const open = await page.getByRole('button', { name: 'Add something' }).getAttribute('aria-expanded')
  if (open === 'true') await press(page, size, 'Add something')
}

async function sectionArrange(browser, size) {
  const { tag } = size
  const { context, page, errors, foreign } = await newPage(browser, size)
  const { width: w, height: h } = size.viewport
  const cdp = size.hasTouch ? await context.newCDPSession(page) : null
  const NOTE = 'Chapters one to three. The professor said to focus on chapter three.'

  await openTree(page)
  await openLeaf(page, 'Study for the quiz')
  await page.waitForTimeout(400)

  const cards = (await thingsOnScreen(page)).filter((t) => /\bcard\b/.test(t.kind))
  const note = cards.find((t) => t.text.trim() === NOTE)
  const said = cards.find((t) => t !== note)
  if (!note || !said) throw new Error(`expected the note card and the said card, found ${cards.length} cards`)

  const grid = []
  for (let y = 0.15; y < 0.9; y += 0.05) for (let x = 0.08; x < 0.94; x += 0.05) grid.push([Math.round(w * x), Math.round(h * y)])
  const away = async () => {
    const spot = await emptySpot(page, grid)
    if (!spot) throw new Error('no empty paper on screen')
    await tapAt(page, size, spot)
  }

  // Touch: a quick drag that starts on a card that is not picked out moves the paper, not the card.
  if (size.hasTouch) {
    const cam0 = await camera(page)
    const was = await thingNamed(page, note.id)
    const on = await pointOn(page, note.id)
    await dragBy(page, size, cdp, on, -40, -30, { steps: 5 })
    await still(page)
    const cam1 = await camera(page)
    const now = await thingNamed(page, note.id)
    expect(tag, 'a quick drag starting on an unselected card moves the paper', cam1.raw !== cam0.raw, { before: cam0.raw, after: cam1.raw })
    expect(tag, 'and leaves the card where it was in the world', now.x === was.x && now.y === was.y && !now.selected, { was, now })
  }

  const history = [shape(await worldThings(page))]
  const step = async (name) => {
    history.push(shape(await worldThings(page)))
    return name
  }

  // Moving: a drag (a finger rests 350 ms first) moves it by the drag over the zoom.
  {
    const cam = await camera(page)
    const was = await thingNamed(page, note.id)
    const on = await pointOn(page, note.id)
    if (size.hasTouch) {
      await touch(cdp, 'touchStart', [[on.x, on.y]])
      await page.waitForTimeout(450)
      const lifted = await page.evaluate((id) => document.querySelector(`[data-thing="${id}"]`).classList.contains('lifted'), note.id)
      expect(tag, 'resting a finger 350 ms on a card picks it up', lifted)
      for (let i = 1; i <= 10; i++) {
        await touch(cdp, 'touchMove', [[on.x + 12 * i, on.y + 8 * i]])
        await page.waitForTimeout(16)
      }
      await page.waitForTimeout(140)
      await touch(cdp, 'touchEnd', [])
      await page.waitForTimeout(300)
    } else await dragBy(page, size, cdp, on, 120, 80)
    const now = await thingNamed(page, note.id)
    const cam1 = await camera(page)
    const dx = now.x - was.x, dy = now.y - was.y
    expect(tag, 'dragging a card by (120, 80) moves it by that over the zoom', Math.abs(dx - 120 / cam.z) < 0.6 && Math.abs(dy - 80 / cam.z) < 0.6, { dx, dy, want: [120 / cam.z, 80 / cam.z] })
    expect(tag, 'the paper did not move while the card was carried', cam1.raw === cam.raw, { before: cam.raw, after: cam1.raw })
    expect(tag, 'the dragged card is picked out', now.selected)
    const editingNow = await focusedThing(page)
    expect(tag, 'picking a card up does not start editing it', !editingNow, editingNow)
    await step('move')
  }

  // Handles: a fixed size on screen.
  const sizes = await page.evaluate(() => [...document.querySelectorAll('.board-handle')].map((el) => {
    const r = el.getBoundingClientRect()
    const d = el.firstElementChild.getBoundingClientRect()
    return { name: el.dataset.handle, w: r.width, h: r.height, dw: Math.round(d.width), dh: Math.round(d.height) }
  }))
  const names = sizes.map((s) => s.name).sort().join(' ')
  expect(tag, 'a card has four corners, two sides and a turn handle', names === 'e ne nw se sw turn w', names)
  expect(tag, 'handles are 44 px to touch and 24 px drawn', sizes.length > 0 && sizes.every((s) => s.w === 44 && s.h === 44 && s.dw === 24 && s.dh === 24), sizes)

  const corner = async () => {
    const was = await thingNamed(page, note.id)
    const se = await handleAt(page, 'se')
    await dragBy(page, size, cdp, se, 40, 30)
    const now = await thingNamed(page, note.id)
    expect(tag, 'the corner handle changes the scale', now.scale > was.scale + 0.05, { was: was.scale, now: now.scale })
    await step('scale')
  }
  await corner()

  {
    const was = await thingNamed(page, note.id)
    const e = await handleAt(page, 'e')
    await dragBy(page, size, cdp, e, 50, 0)
    const now = await thingNamed(page, note.id)
    expect(tag, 'the side handle changes the width', now.w > was.w + 10 && now.scale === was.scale, { was: was.w, now: now.w })
    await step('width')
  }

  {
    const was = await thingNamed(page, note.id)
    const turn = await handleAt(page, 'turn')
    await dragBy(page, size, cdp, turn, 24, 0)
    const now = await thingNamed(page, note.id)
    expect(tag, 'the turn handle turns it', Math.abs(now.turn - was.turn) > 5, { was: was.turn, now: now.turn })
    await step('turn')
  }

  // The bar: inside the screen, not over the thing it belongs to.
  {
    const bar = await rectOf(page, '.board-bar')
    const thing = await rectOf(page, `[data-thing="${note.id}"]`)
    expect(tag, 'the bar is inside the screen', !!bar && bar.x >= 0 && bar.y >= 0 && bar.x + bar.w <= w && bar.y + bar.h <= h, bar)
    expect(tag, 'the bar does not cover the selected card', !!bar && !!thing && !overlapOf(bar, thing), { bar, thing })
    const handles = await page.evaluate(() => [...document.querySelectorAll('.board-handle')].map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })))
    const under = handles.filter((hr) => overlapOf(bar, { x: hr.x + 10, y: hr.y + 10, w: 24, h: 24 }))
    expect(tag, 'the bar covers no handle', under.length === 0, under)
  }

  await press(page, size, 'Gold')
  {
    const now = await thingNamed(page, note.id)
    expect(tag, 'the gold dot makes it gold', now.color === 'gold', now)
    await step('gold')
  }
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${out}/${tag}-selected.png` })

  // To back: the said card lies over the note card; sent to the back it goes under.
  {
    const a = await rectOf(page, `[data-thing="${note.id}"]`)
    const b = await rectOf(page, `[data-thing="${said.id}"]`)
    const both = a && b && overlapOf(a, b)
    if (!both) throw new Error(`the two cards do not overlap: ${JSON.stringify({ a, b })}`)
    // A point in the overlap where the two cards really are, not the gap of a turned corner.
    const mid = await page.evaluate(({ r, ids }) => {
      for (let y = r.y + 4; y < r.y + r.h - 4; y += 4) {
        for (let x = r.x + 4; x < r.x + r.w - 4; x += 4) {
          const hit = document.elementFromPoint(x, y)
          if (hit?.closest('.board-picked, .board-control')) continue
          const id = hit?.closest('[data-thing]')?.dataset.thing
          if (!ids.includes(id)) continue
          // Both are under this point: the other one must be found underneath.
          const all = document.elementsFromPoint(x, y).map((el) => el.closest('[data-thing]')?.dataset.thing)
          if (ids.every((i) => all.includes(i))) return { x, y }
        }
      }
      return null
    }, { r: both, ids: [note.id, said.id] })
    if (!mid) throw new Error('no point where both cards lie')
    const top0 = await topAt(page, mid)
    const above = top0 === said.id ? said : note
    const below = above === said ? note : said
    const on = await pointOn(page, above.id, both)
    if (!on) throw new Error('nowhere to tap the upper card')
    await tapAt(page, size, on)
    const picked = await thingNamed(page, above.id)
    expect(tag, 'tapping the upper card picks it out', picked.selected)
    await press(page, size, 'To back')
    const top1 = await topAt(page, mid)
    expect(tag, 'to back puts it under the overlapping card', top0 === above.id && top1 === below.id, { before: top0, after: top1, above: above.id, below: below.id })
    await step('to back')

    // Remove, then the fallen tray, then Pick up.
    const where = await thingNamed(page, above.id)
    const trayBefore = await page.getByRole('button', { name: /^Fallen/ }).count()
    await press(page, size, 'Remove')
    const gone = await page.evaluate((id) => !document.querySelector(`[data-thing="${id}"]`), above.id)
    expect(tag, 'Remove takes it off the paper', gone)
    expect(tag, 'Remove leaves nothing picked out', (await worldThings(page)).every((t) => !t.selected))
    await step('remove')
    await openFan(page, size)
    const trayAfter = await page.getByRole('button', { name: /^Fallen/ }).count()
    expect(tag, 'the fallen tray button appears only once something has fallen', trayBefore === 0 && trayAfter === 1, { trayBefore, trayAfter })
    const fallen = page.getByRole('button', { name: /^Fallen/ })
    if (size.hasTouch) await fallen.tap()
    else await fallen.click()
    await page.waitForTimeout(300)
    const listed = await page.evaluate(() => [...document.querySelectorAll('.board-tray li')].map((li) => li.innerText))
    expect(tag, 'the tray lists the fallen card with its first words, who and when', listed.length === 1 && /Card/.test(listed[0]) && /you/i.test(listed[0]) && !/!/.test(listed[0]), listed)
    await page.screenshot({ path: `${out}/${tag}-tray.png` })
    await press(page, size, 'Pick up')
    const back = await thingNamed(page, above.id)
    expect(tag, 'Pick up brings it back to the same place', !!back && back.x === where.x && back.y === where.y && back.scale === where.scale && back.turn === where.turn, { where, back })
    const trayGone = await page.getByRole('button', { name: /^Fallen/ }).count()
    expect(tag, 'with nothing fallen the tray button goes again', trayGone === 0, { trayGone })
    await step('pick up')
    await closeFan(page, size)
  }

  // Undo steps back through each of those, one at a time; redo steps forward again.
  {
    const undone = []
    await openFan(page, size)
    if (size.hasTouch) await page.screenshot({ path: `${out}/${tag}-fan-history.png` })
    for (let i = history.length - 2; i >= 0; i--) {
      if (size.hasTouch) await press(page, size, 'Undo')
      else {
        await page.keyboard.press('Control+z')
        await page.waitForTimeout(250)
      }
      undone.push(shape(await worldThings(page)) === history[i])
    }
    expect(tag, `Undo steps back through all ${history.length - 1} changes one at a time`, undone.every(Boolean), undone)
    const redone = []
    for (let i = 1; i < history.length; i++) {
      if (size.hasTouch || i % 2 === 0) await press(page, size, 'Redo')
      else {
        await page.keyboard.press(i % 4 === 1 ? 'Control+Shift+z' : 'Control+y')
        await page.waitForTimeout(250)
      }
      redone.push(shape(await worldThings(page)) === history[i])
    }
    expect(tag, 'Redo steps forward through them again', redone.every(Boolean), redone)
    await closeFan(page, size)
  }

  await away()
  if (!size.hasTouch) {
    // A marquee over the two cards picks out both.
    await page.keyboard.press('Escape')
    const a = await rectOf(page, `[data-thing="${note.id}"]`)
    const b = await rectOf(page, `[data-thing="${said.id}"]`)
    const x0 = Math.min(a.x, b.x) - 40, y0 = Math.min(a.y, b.y) - 50
    const x1 = Math.max(a.x + a.w, b.x + b.w) + 40, y1 = Math.max(a.y + a.h, b.y + b.h) + 40
    const clear = await emptySpot(page, [[x0, y0], [x0 - 30, y0 - 30], [x0 - 60, y0 - 20]])
    if (!clear) throw new Error('no empty paper to start the marquee')
    await page.keyboard.down('Shift')
    await page.mouse.move(clear.x, clear.y)
    await page.mouse.down()
    await page.mouse.move(x1, y1, { steps: 8 })
    await page.waitForTimeout(150)
    await page.screenshot({ path: `${out}/${tag}-marquee.png` })
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await page.waitForTimeout(250)
    const picked = (await worldThings(page)).filter((t) => t.selected).map((t) => t.id).sort()
    expect(tag, 'a marquee over two cards picks out both', JSON.stringify(picked) === JSON.stringify([note.id, said.id].sort()), picked)

    // A quick flick does the same: one move, let go at once.
    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
    await page.keyboard.down('Shift')
    await page.mouse.move(clear.x, clear.y)
    await page.mouse.down()
    await page.mouse.move(x1, y1)
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await page.waitForTimeout(250)
    const flicked = (await worldThings(page)).filter((t) => t.selected).map((t) => t.id).sort()
    expect(tag, 'a fast marquee, one move and let go, picks out both', JSON.stringify(flicked) === JSON.stringify([note.id, said.id].sort()), flicked)

    // Quicker still: the press, the move and the release all arrive before the page has drawn once.
    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
    await page.evaluate(({ a, b }) => {
      const at = document.elementFromPoint(a.x, a.y)
      const fire = (type, p, buttons) => at.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true,
        button: 0, buttons, clientX: p.x, clientY: p.y, shiftKey: true,
      }))
      fire('pointerdown', a, 1)
      fire('pointermove', b, 1)
      fire('pointerup', b, 0)
    }, { a: clear, b: { x: x1, y: y1 } })
    await page.waitForTimeout(250)
    const sameTask = (await worldThings(page)).filter((t) => t.selected).map((t) => t.id).sort()
    expect(tag, 'a marquee whose events all come before a redraw picks out both', JSON.stringify(sameTask) === JSON.stringify([note.id, said.id].sort()), sameTask)

    const cam = await camera(page)
    const before = await worldThings(page)
    const on = await pointOn(page, said.id)
    await dragBy(page, size, cdp, on, 100, 50)
    const after = await worldThings(page)
    const moved = [note.id, said.id].map((id) => {
      const p = before.find((t) => t.id === id), q = after.find((t) => t.id === id)
      return { dx: q.x - p.x, dy: q.y - p.y }
    })
    expect(tag, 'dragging one moves both', moved.every((m) => Math.abs(m.dx - 100 / cam.z) < 0.6 && Math.abs(m.dy - 50 / cam.z) < 0.6), moved)
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(250)
    expect(tag, 'one Ctrl+Z returns both', shape(await worldThings(page)) === shape(before))

    // Arrows nudge by 1, and by 10 with Shift.
    const n0 = await thingNamed(page, note.id)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowDown')
    await page.waitForTimeout(200)
    const n1 = await thingNamed(page, note.id)
    expect(tag, 'arrows nudge by 1, and by 10 with Shift', Math.abs(n1.x - n0.x - 1) < 0.01 && Math.abs(n1.y - n0.y - 10) < 0.01, { n0, n1 })

    await page.keyboard.press('Delete')
    await page.waitForTimeout(250)
    const left = (await worldThings(page)).filter((t) => t.id === note.id || t.id === said.id)
    expect(tag, 'Delete removes the picked things', left.length === 0, left)
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(250)
    const returned = (await worldThings(page)).filter((t) => t.id === note.id || t.id === said.id)
    expect(tag, 'and undo brings them back', returned.length === 2, returned.length)

    // With the caret in a card, Backspace and Ctrl+A belong to the words.
    await page.keyboard.press('Escape')
    const spot = await pointOn(page, said.id)
    await page.mouse.dblclick(spot.x, spot.y)
    await page.waitForTimeout(300)
    const caret = await focusedThing(page)
    expect(tag, 'double-clicking a card edits it', !!caret && caret.id === said.id, caret)
    const text0 = await page.evaluate(() => document.activeElement.value)
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Control+a')
    await page.waitForTimeout(200)
    const inField = await page.evaluate(() => {
      const el = document.activeElement
      return { value: el.value, start: el.selectionStart, end: el.selectionEnd, tag: el.tagName }
    })
    const things = await worldThings(page)
    expect(tag, 'with the caret in a card Backspace takes one letter and nothing else', inField.value === text0.slice(0, -1) && things.length === 2, { inField, count: things.length })
    expect(tag, 'with the caret in a card Ctrl+A selects its words, not the things', inField.tag === 'TEXTAREA' && inField.start === 0 && inField.end === inField.value.length && things.filter((t) => t.selected).length <= 1, { inField, picked: things.filter((t) => t.selected).length })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)

    // Space still moves the paper after a control has been clicked.
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await still(page)
    const s0 = await camera(page)
    const from = await emptySpot(page, grid)
    await page.keyboard.down('Space')
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x - 60, from.y - 40, { steps: 6 })
    await page.mouse.up()
    await page.keyboard.up('Space')
    await page.waitForTimeout(300)
    const s1 = await camera(page)
    expect(tag, 'after clicking a control, holding Space and dragging pans the paper', Math.abs(s1.tx - s0.tx + 60) < 1.5 && Math.abs(s1.ty - s0.ty + 40) < 1.5 && s1.z === s0.z, { before: s0.raw, after: s1.raw })

    // Writing rubbed out to nothing and the board left mid-edit: it falls, as it does when left on the board.
    await page.keyboard.press('Escape')
    await page.mouse.dblclick(from.x, from.y)
    await page.keyboard.type('x')
    await page.keyboard.press('Backspace')
    await page.waitForTimeout(150)
    await page.getByRole('button', { name: /^Back to/ }).click()
    await page.waitForTimeout(400)
    await openLeaf(page, 'Study for the quiz')
    const blank = await page.evaluate(() => [...document.querySelectorAll('.thing.writing')].filter((el) => el.innerText.trim() === '').length)
    expect(tag, 'leaving the board while editing blank writing leaves no blank writing standing', blank === 0, { blank })

    // Lift and settle are instant for someone who asks for less motion.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const motion = await page.evaluate(() => getComputedStyle(document.querySelector('.thing-body')).transitionDuration)
    // The app's own rule makes every transition 0.01 ms, which is no transition to the eye.
    expect(tag, 'with reduced motion the lift has no transition', motion.split(',').every((d) => parseFloat(d) < 0.001), motion)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  } else {
    // Select more: tap one card, then Select more, then the other; dragging one moves both.
    const one = await pointOn(page, note.id)
    await tapAt(page, size, one)
    await press(page, size, 'Select more')
    const two = await pointOn(page, said.id)
    await tapAt(page, size, two)
    const picked = (await worldThings(page)).filter((t) => t.selected).map((t) => t.id).sort()
    expect(tag, 'Select more lets a second tap add a card', JSON.stringify(picked) === JSON.stringify([note.id, said.id].sort()), picked)
    await page.screenshot({ path: `${out}/${tag}-select-more.png` })
    const cam = await camera(page)
    const before = await worldThings(page)
    const on = await pointOn(page, note.id)
    await dragBy(page, size, cdp, on, 60, 40)
    const after = await worldThings(page)
    const moved = [note.id, said.id].map((id) => {
      const p = before.find((t) => t.id === id), q = after.find((t) => t.id === id)
      return { dx: q.x - p.x, dy: q.y - p.y }
    })
    expect(tag, 'a picked card moves at once, and both move', moved.every((m) => Math.abs(m.dx - 60 / cam.z) < 0.6 && Math.abs(m.dy - 40 / cam.z) < 0.6), moved)
  }

  expect(tag, 'no page errors', errors.length === 0, errors)
  expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
  await context.close()

  // A long fallen tray scrolls with the wheel, and the paper stays where it is
  if (!size.hasTouch) {
    const checking = () => localStorage.setItem('prodty.check', '1')
    const { context, page, errors } = await newPage(browser, size, [checking])
    await openTree(page)
    await openLeaf(page, 'Study for the quiz')
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++) window.__board.addThing({ kind: 'card', x: 600 + i * 30, y: 600 + i * 30, w: 240, text: `fallen card ${i + 1}` })
    })
    await page.waitForTimeout(300)
    await page.keyboard.press('Control+a')
    await page.waitForTimeout(250)
    await press(page, size, 'Remove')
    await page.getByRole('button', { name: /^Fallen things/ }).click()
    await page.waitForTimeout(300)
    const list = await rectOf(page, '.board-tray ul')
    const before = { top: await page.evaluate(() => document.querySelector('.board-tray ul').scrollTop), cam: await camera(page) }
    await page.mouse.move(list.x + list.w / 2, list.y + list.h / 2)
    await page.mouse.wheel(0, 200)
    await page.waitForTimeout(400)
    const after = { top: await page.evaluate(() => document.querySelector('.board-tray ul').scrollTop), cam: await camera(page) }
    const rows = await page.locator('.board-tray li').count()
    expect(tag, 'with 8 or more fallen things the wheel scrolls the tray', rows >= 8 && after.top > before.top, { rows, before: before.top, after: after.top })
    expect(tag, 'and the paper under the tray does not move', after.cam.raw === before.cam.raw, { before: before.cam.raw, after: after.cam.raw })
    await page.screenshot({ path: `${out}/${tag}-tray-scrolled.png` })
    expect(tag, 'tray wheel: no page errors', errors.length === 0, errors)
    await context.close()
  }
}


// ---- paste: pictures, links and what is pasted ----

const REFUSED = {
  notPicture: 'That is not a picture I can pin. Try a photo or a screenshot.',
  unreadable: 'I could not make that picture out. Try saving it as a photo first.',
}

/** Page-side helpers: real-looking test pictures drawn on a canvas, and pastes and drops built from them. */
function pasteTools() {
  window.__blobUrls = 0
  const make = URL.createObjectURL.bind(URL)
  URL.createObjectURL = (b) => { window.__blobUrls++; return make(b) }

  /** spec: { w, h, name, type, hue, noise, content } */
  async function file(spec) {
    if (spec.content !== undefined) return new File([spec.content], spec.name, { type: spec.type })
    const c = document.createElement('canvas')
    c.width = spec.w
    c.height = spec.h
    const g = c.getContext('2d')
    const { w, h } = spec
    const hue = spec.hue ?? 30
    if (spec.noise) {
      const d = g.createImageData(w, h)
      for (let i = 0; i < d.data.length; i += 4) {
        d.data[i] = Math.random() * 255; d.data[i + 1] = Math.random() * 255; d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255
      }
      g.putImageData(d, 0, 0)
    } else {
      const sky = g.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, `hsl(${hue}, 70%, 70%)`)
      sky.addColorStop(1, `hsl(${hue + 35}, 85%, 90%)`)
      g.fillStyle = sky
      g.fillRect(0, 0, w, h)
      g.fillStyle = `hsl(${hue + 10}, 95%, 60%)`
      g.beginPath(); g.arc(w * 0.72, h * 0.3, Math.min(w, h) * 0.13, 0, Math.PI * 2); g.fill()
      g.fillStyle = `hsl(${hue + 90}, 35%, 38%)`
      g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.68); g.quadraticCurveTo(w * 0.3, h * 0.4, w * 0.58, h * 0.7); g.lineTo(w * 0.58, h); g.fill()
      g.fillStyle = `hsl(${hue + 100}, 40%, 26%)`
      g.beginPath(); g.moveTo(w * 0.3, h); g.quadraticCurveTo(w * 0.65, h * 0.45, w, h * 0.62); g.lineTo(w, h); g.fill()
    }
    const type = spec.type || 'image/png'
    const blob = await new Promise((r) => c.toBlob(r, type, spec.quality ?? 0.92))
    // An untyped file is a real picture whose type the clipboard did not say.
    return new File([blob], spec.name || 'picture.png', { type: spec.untyped ? '' : type })
  }
  window.__file = file
  async function transfer(spec) {
    const dt = new DataTransfer()
    for (const f of spec.files || []) dt.items.add(await file(f))
    for (const f of spec.held || []) dt.items.add(f)
    if (spec.text) dt.setData('text/plain', spec.text)
    return dt
  }
  /** Where a real paste would land: the focused field, or the page body. */
  const aim = (selector) => (selector ? document.querySelector(selector) : document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body)
  window.__paste = async (spec) => {
    const dt = await transfer(spec)
    const target = aim(spec.selector)
    const sent = target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    return { prevented: !sent, target: target.tagName }
  }
  window.__drop = async (x, y, spec) => {
    const dt = await transfer(spec)
    const target = document.elementFromPoint(x, y)
    const init = { dataTransfer: dt, clientX: x, clientY: y, bubbles: true, cancelable: true }
    const over = !target.dispatchEvent(new DragEvent('dragover', init))
    const dropped = !target.dispatchEvent(new DragEvent('drop', init))
    return { overPrevented: over, dropPrevented: dropped }
  }
  /** Every picture the device holds, read back from its own store and decoded: the real stored sizes. */
  window.__stored = () => new Promise((resolve, reject) => {
    const open = indexedDB.open('prodty-pictures', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('pictures')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const store = open.result.transaction('pictures').objectStore('pictures')
      const keys = store.getAllKeys()
      const values = store.getAll()
      values.onsuccess = async () => {
        const out = []
        for (let i = 0; i < values.result.length; i++) {
          const blob = values.result[i]
          const bitmap = await createImageBitmap(blob)
          out.push({ key: keys.result[i], type: blob.type, size: blob.size, w: bitmap.width, h: bitmap.height })
          bitmap.close()
        }
        open.result.close()
        resolve(out)
      }
    }
  })
  /** The longest pause between two frames while something runs, in ms. */
  window.__watchFrames = () => {
    const watch = { last: performance.now(), worst: 0, on: true }
    const tick = () => {
      const now = performance.now()
      watch.worst = Math.max(watch.worst, now - watch.last)
      watch.last = now
      if (watch.on) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    window.__frames = watch
  }
}

/** A real png from the page, for a file chooser. */
const pngBytes = (page, spec) => page.evaluate(async (s) => {
  const c = document.createElement('canvas')
  c.width = s.w; c.height = s.h
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, s.w, s.h)
  grad.addColorStop(0, '#e3b548'); grad.addColorStop(1, '#6f7d3c')
  g.fillStyle = grad; g.fillRect(0, 0, s.w, s.h)
  g.fillStyle = '#c8532c'; g.beginPath(); g.arc(s.w / 2, s.h / 2, s.h / 4, 0, Math.PI * 2); g.fill()
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'))
  return [...new Uint8Array(await blob.arrayBuffer())]
}, spec).then((bytes) => Buffer.from(bytes))

const noticeText = (page) => page.evaluate(() => document.querySelector('.board-notice')?.textContent ?? null)
const linkCards = (page) => page.locator('.thing.link a').count()
const kindCount = async (page, kind) => (await thingsOnScreen(page)).filter((t) => new RegExp(`\\b${kind}\\b`).test(t.kind)).length

async function sectionPaste(browser, size) {
  const { tag } = size
  const { context, page, errors, foreign } = await newPage(browser, size, [pasteTools])
  const { width: w, height: h } = size.viewport
  const cdp = size.hasTouch ? await context.newCDPSession(page) : null

  await openTree(page)
  await openLeaf(page, 'Study for the quiz')
  await page.waitForTimeout(400)

  const grid = []
  for (let y = 0.22; y < 0.9; y += 0.08) for (let x = 0.12; x < 0.9; x += 0.08) grid.push([Math.round(w * x), Math.round(h * y)])
  const spot = async () => {
    const found = await emptySpot(page, grid)
    if (!found) throw new Error('no empty paper on screen')
    return found
  }
  const away = async () => tapAt(page, size, await spot())
  const total = async () => (await thingsOnScreen(page)).length
  const settle = () => page.waitForTimeout(500)
  /** The picture things, once their images have loaded. */
  const pictures = () => page.evaluate(async () => {
    const out = []
    for (const el of document.querySelectorAll('.thing.picture')) {
      const img = el.querySelector('img')
      if (img && !img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 1500) })
      const r = el.getBoundingClientRect()
      out.push({ id: el.dataset.thing, x: r.x, y: r.y, w: r.width, h: r.height, natural: img ? img.naturalWidth : -1, src: img?.src ?? null, missing: el.textContent })
    }
    return out
  })
  await page.evaluate(() => window.__watchFrames())

  // The Picture tool opens the file picker, and the picture goes mid-screen
  const toolBefore = (await pictures()).length
  const picker = page.waitForEvent('filechooser', { timeout: 4000 })
  if (size.hasTouch) {
    await page.getByRole('button', { name: 'Add something' }).tap()
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${out}/${tag}-fan.png` })
    await page.getByRole('button', { name: 'Picture', exact: true }).tap()
  } else await page.getByRole('button', { name: 'Picture', exact: true }).click()
  const chooser = await picker
  expect(tag, 'the picker takes pictures, several at once', chooser.isMultiple() && (await page.evaluate(() => document.querySelector('input[type="file"]')?.accept)) === 'image/*')
  await chooser.setFiles({ name: 'chosen.png', mimeType: 'image/png', buffer: await pngBytes(page, { w: 900, h: 600 }) })
  await settle()
  const chosen = await pictures()
  const picked = chosen[chosen.length - 1]
  expect(tag, 'the picture chosen from the picker is pinned', chosen.length === toolBefore + 1 && picked?.natural > 0, { toolBefore, now: chosen.length })
  expect(tag, 'it goes mid-screen, stepped off what is there', !!picked && Math.abs(picked.x + picked.w / 2 - w / 2) < 200 && Math.abs(picked.y + picked.h / 2 - h / 2) < 200, picked)
  expect(tag, 'the same file can be picked again', await page.evaluate(() => document.querySelector('input[type="file"]')?.value === ''))
  await page.keyboard.press('Escape')
  await closeFan(page, size)

  // A pasted picture lands on the board, wherever the caret is
  const stored0 = (await page.evaluate(() => window.__stored())).length
  const pickedBefore = (await pictures()).length
  const before = await total()
  if (!size.hasTouch) await page.mouse.move(Math.round(w * 0.6), Math.round(h * 0.45))
  const first = await page.evaluate(() => window.__paste({ files: [{ w: 800, h: 600, name: 'image.png', type: 'image/png', hue: 25 }] }))
  await settle()
  let pics = await pictures()
  expect(tag, 'a pasted picture makes one .thing.picture', pics.length === pickedBefore + 1 && (await total()) === before + 1, { pics: pics.length })
  expect(tag, 'the paste is taken over from the browser', first.prevented === true, first)
  expect(tag, 'the picture shows (naturalWidth > 0)', pics[pics.length - 1]?.natural > 0, pics)
  // A mouse that has been somewhere is where a paste lands; a phone has none, so the middle of the screen.
  const aimed = size.hasTouch ? { x: w / 2, y: h / 2 } : { x: Math.round(w * 0.6), y: Math.round(h * 0.45) }
  const newest = pics[pics.length - 1]
  const near = newest && Math.abs(newest.x + newest.w / 2 - aimed.x) < 150 && Math.abs(newest.y + newest.h / 2 - aimed.y) < 150
  expect(tag, size.hasTouch ? 'on a phone it lands mid-screen' : 'on a wide screen it lands at the pointer', near, { got: newest, aimed })
  expect(tag, 'it is 320 wide at first', pics[pics.length - 1] && Math.abs(newest.w - 320 * (await camera(page)).z) < 2, newest)
  const stored1 = await page.evaluate(() => window.__stored())
  expect(tag, 'one picture was stored', stored1.length === stored0 + 1, { stored0, now: stored1.length })

  // A very large picture is shrunk before it is kept: read from the stored blob itself
  const big = await page.evaluate(() => window.__paste({ files: [{ w: 3000, h: 2000, name: 'big.png', type: 'image/png', hue: 140 }] }))
  await page.waitForTimeout(1200)
  const stored2 = await page.evaluate(() => window.__stored())
  const added = stored2.filter((s) => !stored1.some((o) => o.key === s.key))
  expect(tag, 'a 3000x2000 picture is stored no larger than 1600 on its long side', added.length === 1 && Math.max(added[0].w, added[0].h) === 1600 && added[0].w === 1600 && added[0].h === 1067, { big, added })
  expect(tag, 'the stored picture is a real picture type', added.length === 1 && /^image\/(webp|jpeg|png)$/.test(added[0].type), added)

  // Several at once step off each other
  const manyBefore = (await pictures()).length
  await page.evaluate(() => window.__paste({ files: [{ w: 600, h: 400, name: 'a.png', type: 'image/png', hue: 200 }, { w: 400, h: 600, name: 'b.png', type: 'image/png', hue: 320 }] }))
  await settle()
  const many = await pictures()
  const lastTwo = many.slice(-2)
  expect(tag, 'two pasted at once add two', many.length === manyBefore + 2, { manyBefore, now: many.length })
  expect(tag, 'the second steps off the first, so both corners show', lastTwo.length === 2 && (Math.abs(lastTwo[0].x - lastTwo[1].x) >= 10 || Math.abs(lastTwo[0].y - lastTwo[1].y) >= 10), lastTwo)

  // What is not a picture, or cannot be read, adds nothing and raises nothing
  const thingsBefore = await total()
  const storedBefore = (await page.evaluate(() => window.__stored())).length
  await page.evaluate(() => window.__paste({ files: [{ content: 'this is only text', name: 'notes.png', type: 'image/png' }] }))
  await page.waitForTimeout(700)
  expect(tag, 'a text file renamed .png adds nothing', (await total()) === thingsBefore && (await page.evaluate(() => window.__stored())).length === storedBefore, { thingsBefore, now: await total() })
  expect(tag, 'it says the could-not-make-it-out line', (await noticeText(page)) === REFUSED.unreadable, await noticeText(page))
  await page.evaluate(() => window.__paste({ files: [{ content: 'plain words', name: 'notes.txt', type: 'text/plain' }] }))
  await page.waitForTimeout(400)
  expect(tag, 'a file that is not a picture says the not-a-picture line and adds nothing', (await noticeText(page)) === REFUSED.notPicture && (await total()) === thingsBefore, { said: await noticeText(page) })
  // A file with no type is decided by trying to decode it: a real picture appears, garbage gets the one line
  const untypedBefore = (await pictures()).length
  await page.evaluate(() => window.__paste({ files: [{ w: 700, h: 500, name: 'clipboard', type: 'image/png', untyped: true, hue: 60 }] }))
  await settle()
  expect(tag, 'a real picture with no type is tried, and pinned', (await pictures()).length === untypedBefore + 1 && (await pictures()).every((p) => p.natural > 0), { before: untypedBefore, now: (await pictures()).length })
  const garbageBefore = await total()
  await page.evaluate(() => window.__paste({ files: [{ content: 'not picture bytes at all', name: 'blob', type: '' }] }))
  await page.waitForTimeout(700)
  expect(tag, 'garbage with no type says exactly the could-not-make-it-out line and adds nothing', (await noticeText(page)) === REFUSED.unreadable && (await total()) === garbageBefore, { said: await noticeText(page) })
  await page.evaluate(() => window.__paste({ files: [{ content: 'bytes', name: 'blob', type: 'application/octet-stream' }], text: 'words beside it' }))
  await page.waitForTimeout(300)
  expect(tag, 'a file of unknown type beside text gives way to the text', (await total()) === garbageBefore + 1 && (await kindCount(page, 'writing')) >= 1)
  expect(tag, 'neither raised a page error', errors.length === 0, errors)

  // Links
  const linkBefore = await kindCount(page, 'link')
  const linkPaste = await page.evaluate(() => window.__paste({ text: 'https://example.com/page' }))
  await settle()
  const link = await page.evaluate(() => {
    const a = document.querySelector('.thing.link a')
    return a && { href: a.getAttribute('href'), rel: a.getAttribute('rel'), target: a.getAttribute('target'), text: a.textContent, site: document.querySelector('.thing.link .link-site')?.textContent, address: document.querySelector('.thing.link .link-address')?.textContent }
  })
  expect(tag, 'a pasted address becomes one link card', (await kindCount(page, 'link')) === linkBefore + 1 && linkPaste.prevented, { linkPaste })
  expect(tag, 'its Open anchor has that exact href, a new tab and rel noopener noreferrer', !!link && link.href === 'https://example.com/page' && link.rel === 'noopener noreferrer' && link.target === '_blank' && link.text === 'Open', link)
  expect(tag, 'the card names the site and shows the whole address', !!link && link.site === 'example.com' && link.address === 'https://example.com/page', link)

  // Whatever is placed mid-screen is placed where it can be seen, and nothing earlier is buried
  const newestWhole = async () => {
    await still(page)
    return page.evaluate(() => {
      const el = document.querySelector('.thing.selected')
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height, ok: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }
    })
  }
  const newest1 = await newestWhole()
  expect(tag, 'the link card just pasted is wholly on the screen', !!newest1 && newest1.ok, newest1)
  // Let go of the new card and wait out the line that was said, so the picture shows what the board looks like.
  await away()
  await page.waitForFunction(() => !document.querySelector('.board-notice'), null, { timeout: 6000 })
  await page.screenshot({ path: `${out}/${tag}-pictures.png` })

  // Unsafe things are plain words
  const writingBefore = await kindCount(page, 'writing')
  for (const text of ['javascript:alert(1)', 'data:text/html,<b>x</b>', '<img src=x onerror=alert(1)>', 'JaVaScRiPt:alert(1)']) {
    await page.evaluate((t) => window.__paste({ text: t }), text)
    await page.waitForTimeout(250)
  }
  const unsafe = await page.evaluate(() => ({
    writing: [...document.querySelectorAll('.thing.writing .thing-text')].map((e) => e.textContent),
    anchors: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
    elements: document.querySelectorAll('.thing b, .thing img[src="x"]').length,
  }))
  expect(tag, 'four unsafe pastes become four writings', (await kindCount(page, 'writing')) === writingBefore + 4, { before: writingBefore, now: await kindCount(page, 'writing') })
  expect(tag, 'they read as exactly what was pasted', ['javascript:alert(1)', 'data:text/html,<b>x</b>', '<img src=x onerror=alert(1)>', 'JaVaScRiPt:alert(1)'].every((t) => unsafe.writing.includes(t)), unsafe)
  expect(tag, 'no anchor on the board has an unsafe href, and no markup was made', unsafe.anchors.every((a) => /^https?:\/\//.test(a)) && unsafe.elements === 0, unsafe)

  // Plain text becomes writing; in a card it joins the card
  const thingsA = await total()
  await page.evaluate(() => window.__paste({ text: 'remember the second chapter' }))
  await settle()
  const said = (await thingsOnScreen(page)).find((t) => /\bwriting\b/.test(t.kind) && t.text.trim() === 'remember the second chapter')
  expect(tag, 'pasted plain text becomes writing', !!said && (await total()) === thingsA + 1, said && brief([said]))

  await chooseTool(page, size, 'Card')
  if (!size.hasTouch) await tapAt(page, size, await spot())
  await page.keyboard.type('Ask: ', { delay: 5 })
  const inCard = await total()
  const joined = await page.evaluate(() => window.__paste({ text: 'about the quiz' }))
  await page.keyboard.insertText('about the quiz')
  await page.waitForTimeout(250)
  const cardText = await page.evaluate(() => document.activeElement?.value)
  expect(tag, 'with the caret in a card the browser keeps the paste for the card', joined.prevented === false && joined.target === 'TEXTAREA', joined)
  expect(tag, 'it joins the card\'s text and adds no thing', cardText === 'Ask: about the quiz' && (await total()) === inCard, { cardText })
  const linkInCard = await page.evaluate(() => window.__paste({ text: 'https://example.com/in-a-card' }))
  await page.waitForTimeout(250)
  expect(tag, 'a link pasted into a card stays text for the card', linkInCard.prevented === false && (await kindCount(page, 'link')) === linkBefore + 1, linkInCard)
  const picsBeforeCard = (await pictures()).length
  const picInCard = await page.evaluate(() => window.__paste({ files: [{ w: 500, h: 500, name: 'c.png', type: 'image/png', hue: 90 }] }))
  await settle()
  expect(tag, 'a picture pasted with the caret in a card still goes on the board', picInCard.prevented === true && (await pictures()).length === picsBeforeCard + 1, { picInCard })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)

  // A real clipboard through the real keys, where the browser lets the check use one
  let realKeys = 'skipped'
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.evaluate(() => navigator.clipboard.writeText('https://example.org/from-the-keys'))
    await page.evaluate(() => document.activeElement && document.activeElement.blur())
    const linksNow = await kindCount(page, 'link')
    await page.keyboard.press('Control+V')
    await settle()
    realKeys = (await kindCount(page, 'link')) === linksNow + 1 ? 'worked' : 'no link made'
  } catch (e) {
    realKeys = `skipped: ${String(e).split('\n')[0]}`
  }
  console.log(`info ${tag}: pasting with the real Ctrl+V: ${realKeys}`)
  if (!/^skipped/.test(realKeys)) expect(tag, 'a real Ctrl+V of an address makes a link card', realKeys === 'worked', realKeys)

  // Dropping, wide only: the picture lands where it is dropped
  if (!size.hasTouch) {
    const dropAt = await spot()
    const lastBefore = (await pictures()).length
    const dropped = await page.evaluate(([x, y]) => window.__drop(x, y, { files: [{ w: 640, h: 480, name: 'dropped.png', type: 'image/png', hue: 330 }] }), [dropAt.x, dropAt.y])
    await settle()
    const now = await pictures()
    const mine = now[now.length - 1]
    const centre = mine && { x: mine.x + mine.w / 2, y: mine.y + mine.h / 2 }
    expect(tag, 'dragging a file over the paper is allowed, so the browser does not leave the page', dropped.overPrevented && dropped.dropPrevented, dropped)
    expect(tag, 'a dropped picture lands within 20 px of where it was dropped', now.length === lastBefore + 1 && !!centre && Math.hypot(centre.x - dropAt.x, centre.y - dropAt.y) <= 20, { dropAt, centre })
    const t0 = await total()
    await page.evaluate(([x, y]) => window.__drop(x, y, { files: [{ content: 'words', name: 'a.txt', type: 'text/plain' }] }), [dropAt.x, dropAt.y])
    await page.waitForTimeout(400)
    expect(tag, 'dropping something that is not a picture says so and changes nothing', (await noticeText(page)) === REFUSED.notPicture && (await total()) === t0, await noticeText(page))
    expect(tag, 'the page is still the board', await page.evaluate(() => !!document.querySelector('.board[data-ready="true"]')))
  }

  // A big phone photo does not freeze the board
  // Made first and held, so the gap measured is the app's own work and not the check drawing noise.
  const photo = await page.evaluate(async () => {
    window.__heavy = await window.__file({ w: 4000, h: 3000, name: 'IMG_4012.jpg', type: 'image/jpeg', noise: true, quality: 0.97 })
    return window.__heavy.size
  })
  await page.evaluate(() => window.__watchFrames())
  const heavy = await page.evaluate(async () => {
    const start = performance.now()
    const r = await window.__paste({ held: [window.__heavy] })
    return { r, made: performance.now() - start }
  })
  await page.waitForFunction(() => document.querySelectorAll('.thing.picture').length >= 1, null, { timeout: 5000 })
  await page.waitForTimeout(2500)
  const frames = await page.evaluate(() => { window.__frames.on = false; return window.__frames.worst })
  const heavyStored = await page.evaluate(() => window.__stored())
  console.log(`info ${tag}: a ${(photo / 1048576).toFixed(1)} MB photo: pasted in ${Math.round(heavy.made)} ms; longest gap between frames while it was prepared and kept: ${Math.round(frames)} ms`)
  expect(tag, 'the board keeps drawing while a 12 MB photo is prepared (no gap over 500 ms)', frames < 500, { frames })
  expect(tag, 'the heavy photo is shrunk and pinned', heavyStored.some((s) => s.w === 1600 && s.h === 1200), heavyStored.map((s) => [s.w, s.h]))

  // Select, move, resize, remove and pick up work for a picture and a link
  const arrangedPics = await pictures()
  const target = arrangedPics[arrangedPics.length - 1]
  // The newest picture is already picked out; let go first, so a tap picks it and does not edit it.
  await away()
  await still(page)
  const pointer = await pointOn(page, target.id)
  if (!pointer) throw new Error('nowhere to press the picture')
  await tapAt(page, size, pointer)
  const handles = await page.evaluate(() => [...document.querySelectorAll('.board-handle')].map((el) => el.dataset.handle).sort())
  expect(tag, 'a picked picture has corners and a turn handle, no side handles', JSON.stringify(handles) === JSON.stringify(['ne', 'nw', 'se', 'sw', 'turn']), handles)
  const start = await thingNamed(page, target.id)
  const on = await pointOn(page, target.id)
  await dragBy(page, size, cdp, on, 50, 30)
  const moved = await thingNamed(page, target.id)
  expect(tag, 'a picture is carried', Math.abs(moved.x - start.x - 50 / (await camera(page)).z) < 1, { start: start.x, now: moved.x })
  // A corner that is on the screen, pulled outwards.
  const outward = { se: [1, 1], ne: [1, -1], sw: [-1, 1], nw: [-1, -1] }
  let grip = null, way = null
  for (const name of ['se', 'ne', 'sw', 'nw']) {
    const at = await handleAt(page, name)
    if (at && at.x > 26 && at.x < w - 26 && at.y > 70 && at.y < h - 90) { grip = at; way = outward[name]; break }
  }
  if (!grip) throw new Error('no corner of the picture is on the screen')
  await dragBy(page, size, cdp, grip, 60 * way[0], 50 * way[1])
  const grown = await thingNamed(page, target.id)
  expect(tag, 'a corner scales a picture', grown.scale > start.scale * 1.05, { before: start.scale, after: grown.scale })
  await press(page, size, 'Remove')
  await page.waitForTimeout(500)
  const gone = !(await pictures()).some((p) => p.id === target.id)
  expect(tag, 'removing a picture lets it fall off the paper', gone)
  await openFan(page, size)
  const trayButton = page.getByRole('button', { name: /^Fallen things/ })
  await trayButton.click({ force: true }).catch(async () => trayButton.tap())
  await page.waitForTimeout(300)
  const trayWords = await page.evaluate(() => [...document.querySelectorAll('.board-tray li .board-tray-words')].map((e) => e.textContent))
  expect(tag, 'the tray names it a Picture', trayWords.some((t) => /^Picture/.test(t)), trayWords)
  await page.screenshot({ path: `${out}/${tag}-tray.png` })
  await page.getByRole('button', { name: 'Pick up' }).first().click({ force: true }).catch(async () => page.getByRole('button', { name: 'Pick up' }).first().tap())
  await page.waitForTimeout(400)
  expect(tag, 'picking it up puts it back, still showing', (await pictures()).some((p) => p.id === target.id && p.natural > 0))
  await page.keyboard.press('Escape')
  await closeFan(page, size)
  await away()

  // The link card is a text kind: side handles, and it can fall and come back
  const linkEl = await page.evaluate(() => document.querySelector('.thing.link')?.dataset.thing)
  const linkPoint = await pointOn(page, linkEl)
  if (!linkPoint) throw new Error('nowhere to press the link card')
  await tapAt(page, size, linkPoint)
  const linkHandles = await page.evaluate(() => [...document.querySelectorAll('.board-handle')].map((el) => el.dataset.handle).sort())
  expect(tag, 'a picked link card has side handles too', linkHandles.includes('w') && linkHandles.includes('e'), linkHandles)
  const wasW = (await thingNamed(page, linkEl)).w
  const eastGrip = await handleAt(page, 'e')
  await dragBy(page, size, cdp, eastGrip, 60, 0)
  expect(tag, 'a side handle widens the link card', (await thingNamed(page, linkEl)).w > wasW + 20, { before: wasW, after: (await thingNamed(page, linkEl)).w })
  // Its label
  await tapAt(page, size, (await pointOn(page, linkEl)) || linkPoint)
  await page.keyboard.type('Quiz page', { delay: 5 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  const label = await page.evaluate((id) => document.querySelector(`[data-thing="${id}"] .link-label`)?.textContent, linkEl)
  expect(tag, 'a link card takes a label', label === 'Quiz page', label)
  await away()
  // It falls, and the tray names it by its label; picking it up puts it back with its Open button
  await tapAt(page, size, (await pointOn(page, linkEl)) || linkPoint)
  await press(page, size, 'Remove')
  expect(tag, 'a removed link card falls off the paper', !(await page.evaluate((id) => !!document.querySelector(`[data-thing="${id}"]`), linkEl)))
  await openFan(page, size)
  await page.getByRole('button', { name: /^Fallen things/ }).click({ force: true }).catch(async () => page.getByRole('button', { name: /^Fallen things/ }).tap())
  await page.waitForTimeout(300)
  const linkWords = await page.evaluate(() => [...document.querySelectorAll('.board-tray li .board-tray-words')].map((e) => e.textContent))
  expect(tag, 'the tray names it a Link, by its label', linkWords.some((t) => t === 'Link · Quiz page'), linkWords)
  await page.getByRole('button', { name: 'Pick up' }).first().click({ force: true }).catch(async () => page.getByRole('button', { name: 'Pick up' }).first().tap())
  await page.waitForTimeout(400)
  expect(tag, 'picking it up puts the link card back, still a link', (await page.evaluate((id) => document.querySelector(`[data-thing="${id}"] a`)?.getAttribute('href'), linkEl)) === 'https://example.com/page')
  await page.keyboard.press('Escape')
  await closeFan(page, size)
  await away()

  // Reload: pictures and link are still there and still show
  await still(page)
  await page.waitForTimeout(700)
  const keptPics = (await pictures()).length
  await page.reload()
  await page.waitForTimeout(800)
  await page.click('.tree-tag >> nth=0')
  await page.waitForSelector('.tree-view')
  await page.waitForTimeout(300)
  await openLeaf(page, 'Study for the quiz')
  await page.waitForTimeout(600)
  const back = await pictures()
  const near2 = back.filter((p) => p.x + p.w > 0 && p.x < w && p.y + p.h > 0 && p.y < h)
  expect(tag, 'after a reload the pictures on screen still show', near2.length > 0 && near2.every((p) => p.natural > 0), { keptPics, back: back.length, near: near2.length, natural: near2.map((p) => p.natural) })
  expect(tag, 'the link card is still a link', (await page.evaluate(() => document.querySelector('.thing.link a')?.getAttribute('href'))) === 'https://example.com/page')

  // A picture that leaves the view and returns keeps its address: nothing is decoded twice
  const mine = back.find((p) => p.natural > 0)
  const urlsBefore = await page.evaluate(() => window.__blobUrls)
  const srcBefore = mine.src
  const cam0 = await camera(page)
  for (let i = 0; i < 6; i++) await page.evaluate(() => document.querySelector('.board').dispatchEvent(new WheelEvent('wheel', { deltaY: 1500, deltaX: 1500, bubbles: true, cancelable: true })))
  await page.waitForTimeout(400)
  const farAway = await page.evaluate((id) => !document.querySelector(`[data-thing="${id}"]`), mine.id)
  // The sheet has edges, so come back by the distance actually travelled.
  const cam1 = await camera(page)
  await page.evaluate(([dx, dy]) => document.querySelector('.board').dispatchEvent(new WheelEvent('wheel', { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true })), [cam1.tx - cam0.tx, cam1.ty - cam0.ty])
  await page.waitForTimeout(150)
  const returned = await page.evaluate((id) => {
    const img = document.querySelector(`[data-thing="${id}"] img`)
    return img && { complete: img.complete, natural: img.naturalWidth, src: img.src }
  }, mine.id)
  console.log(`info ${tag}: away ${farAway}; returned ${JSON.stringify(returned && { complete: returned.complete, natural: returned.natural })}; new addresses made while away: ${(await page.evaluate(() => window.__blobUrls)) - urlsBefore}`)
  expect(tag, 'it left the page while far away', farAway)
  expect(tag, 'it comes back showing at once, from the same address', !!returned && returned.src === srcBefore && returned.natural > 0, { returned, srcBefore })
  expect(tag, 'returning made no new address', (await page.evaluate(() => window.__blobUrls)) === urlsBefore)

  // Placing again and again where the person is looking
  const buriedNow = () => page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('[data-thing]')) {
      const r = el.getBoundingClientRect()
      if (r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight) continue
      let seen = false
      for (let y = Math.max(r.top, 0) + 3; !seen && y < Math.min(r.bottom, innerHeight) - 3; y += 6) {
        for (let x = Math.max(r.left, 0) + 3; !seen && x < Math.min(r.right, innerWidth) - 3; x += 6) {
          const hit = document.elementFromPoint(x, y)
          if (hit && !hit.closest('.board-control, .board-picked') && hit.closest('[data-thing]') === el) seen = true
        }
      }
      if (!seen) out.push({ kind: el.className, text: el.innerText.slice(0, 20) })
    }
    return out
  })
  // Burying is about where things land, so each reading is taken with nothing picked out: the bar is
  // passing chrome. A person lets go by tapping empty paper; with none on screen, by Escape. How many
  // things the bar hid wholly before that is printed, so the bar's own fault stays in sight.
  const barHid = () => page.evaluate(() => {
    const bar = document.querySelector('.board-bar')?.getBoundingClientRect()
    if (!bar) return 0
    return [...document.querySelectorAll('.board-world > [data-thing]')].filter((el) => {
      const r = el.getBoundingClientRect()
      const x0 = Math.max(r.left, 0), y0 = Math.max(r.top, 0), x1 = Math.min(r.right, innerWidth), y1 = Math.min(r.bottom, innerHeight)
      return x1 > x0 && y1 > y0 && x0 >= bar.left && x1 <= bar.right && y0 >= bar.top && y1 <= bar.bottom
    }).length
  })
  const hidByBar = []
  const letGoBy = []
  const withBar = []
  const letGo = async () => {
    hidByBar.push(await barHid())
    withBar.push((await buriedNow()).length)
    const paper = await emptySpot(page, grid)
    if (paper) await tapAt(page, size, paper)
    else await page.keyboard.press('Escape')
    letGoBy.push(paper ? 'tap' : 'Escape')
    await still(page)
    await settle()
    return page.evaluate(() => document.querySelectorAll('.thing.selected').length)
  }
  const stillPicked = []
  const placements = []
  const buriedAfter = []
  for (let i = 0; i < 5; i++) {
    await page.evaluate((i) => window.__paste({ files: [{ w: 640, h: 420 + 40 * i, name: `more${i}.png`, type: 'image/png', hue: 20 + 60 * i }] }), i)
    await settle()
    placements.push(await newestWhole())
    stillPicked.push(await letGo())
    buriedAfter.push((await buriedNow()).length)
  }
  expect(tag, 'each of five more pictures, the newest, is wholly on the screen', placements.every((p) => p && p.ok), placements)
  await page.evaluate(() => window.__paste({ text: 'a pasted line that is quite long, to make the writing wide enough to run past a narrow screen' }))
  await settle()
  const writingNow = await newestWhole()
  console.log(`info ${tag}: things on screen with no point to see or tap after each of the five pictures: ${JSON.stringify(buriedAfter)}; things standing: ${(await thingsOnScreen(page)).length}`)
  expect(tag, 'pasted writing is wholly on the screen too', !!writingNow && writingNow.ok, writingNow)
  await page.screenshot({ path: `${out}/${tag}-placed-many.png` })
  stillPicked.push(await letGo())
  console.log(`info ${tag}: things the bar hid wholly before letting go, after each picture and the writing: ${JSON.stringify(hidByBar)}; with no point to see while still picked out: ${JSON.stringify(withBar)}; let go by ${JSON.stringify(letGoBy)}; still picked after letting go: ${JSON.stringify(stillPicked)}`)
  const buried = await buriedNow()
  // A 390 px screen holds about twenty 320 px pictures; past that something must lie under another, so
  // the phone is held to the first extra picture, and the wide screen to all of them.
  expect(tag, 'with about twenty things standing, each still has a point that can be seen and tapped after the next picture', buriedAfter[0] === 0, buriedAfter)
  if (!size.hasTouch) expect(tag, 'on the wide screen every thing still has a point to see and tap after all of them', buried.length === 0 && buriedAfter.every((n) => n === 0), { buried, buriedAfter })

  expect(tag, 'no page errors', errors.length === 0, errors)
  expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
  await context.close()
}

// The link tool: a draft that keeps its own undo
async function sectionLink(browser, size) {
  const { tag } = size
  const { context, page, errors, foreign } = await newPage(browser, size, [pasteTools])
  const { width: w, height: h } = size.viewport
  await openTree(page)
  await openLeaf(page, 'Study for the quiz')
  await page.waitForTimeout(400)
  const grid = []
  for (let y = 0.22; y < 0.9; y += 0.08) for (let x = 0.12; x < 0.9; x += 0.08) grid.push([Math.round(w * x), Math.round(h * y)])
  const spot = async () => {
    const found = await emptySpot(page, grid)
    if (!found) throw new Error('no empty paper on screen')
    return found
  }
  const field = page.locator('textarea[placeholder="Paste or type a link"]')

  // Something on the board to undo, so a wrong undo would show
  await doubleTap(page, size, await spot())
  await page.keyboard.type('first thought', { delay: 5 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const writingBefore = await kindCount(page, 'writing')

  await chooseTool(page, size, 'Link', size.hasTouch ? `${tag}-fan-link` : undefined)
  if (!size.hasTouch) await tapAt(page, size, await spot())
  await page.waitForTimeout(250)
  expect(tag, 'the Link tool starts a one-line field reading "Paste or type a link"', (await field.count()) === 1 && (await field.evaluate((el) => el === document.activeElement)))
  const fontSize = await field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(tag, 'the field is at least 16 px, so phones do not zoom', fontSize >= 16, fontSize)
  await page.screenshot({ path: `${out}/${tag}-link-draft.png` })

  await page.keyboard.type('not a link', { delay: 5 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(250)
  const hint = await page.evaluate(() => document.querySelector('.link-hint')?.textContent ?? null)
  expect(tag, 'Enter on something that is not a link says so kindly', hint === 'That does not look like a link yet.', hint)
  expect(tag, 'it adds nothing, and the field stays', (await linkCards(page)) === 0 && (await field.count()) === 1 && (await field.inputValue()) === 'not a link')
  await page.screenshot({ path: `${out}/${tag}-link-hint.png` })

  // Undo inside the draft is the draft's, not the board's
  await page.keyboard.type(' at all', { delay: 5 })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(250)
  const afterUndo = await field.inputValue().catch(() => null)
  const writingAfter = await kindCount(page, 'writing')
  expect(tag, 'Ctrl+Z in the draft leaves the board\'s own work alone', writingAfter === writingBefore, { writingBefore, writingAfter })
  expect(tag, 'Ctrl+Z in the draft undoes the draft\'s own typing', afterUndo !== null && afterUndo !== 'not a link at all', afterUndo)
  expect(tag, 'the draft is still there after it', (await field.count()) === 1)

  // A real address makes the card
  await field.fill('')
  await page.keyboard.type('javascript:alert(1)', { delay: 2 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(250)
  expect(tag, 'an unsafe address is refused in the draft too', (await linkCards(page)) === 0 && (await field.count()) === 1)
  await field.fill('')
  await page.keyboard.type('www.example.com/quiz', { delay: 2 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
  const card = await page.evaluate(() => {
    const a = document.querySelector('.thing.link a')
    return a && { href: a.getAttribute('href'), site: document.querySelector('.thing.link .link-site')?.textContent, selected: document.querySelector('.thing.link')?.classList.contains('selected') }
  })
  expect(tag, 'Enter with a real address makes the card, with https added', !!card && card.href === 'https://www.example.com/quiz' && card.site === 'example.com', card)
  expect(tag, 'the draft is gone and the new card is picked out', (await field.count()) === 0 && !!card?.selected, card)
  await page.screenshot({ path: `${out}/${tag}-link.png` })

  // Undo steps the board again once the draft is gone
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(300)
  expect(tag, 'afterwards Ctrl+Z undoes the link card', (await linkCards(page)) === 0)

  // The fan still fits on a phone
  if (size.hasTouch) {
    await page.getByRole('button', { name: 'Add something' }).tap()
    await page.waitForTimeout(300)
    const fan = await page.evaluate(() => [...document.querySelectorAll('.board-fan-list .pill')].map((el) => {
      const r = el.getBoundingClientRect()
      return { name: el.textContent.trim(), x: r.x, y: r.y, r: r.right, b: r.bottom, h: r.height }
    }))
    const inside = fan.every((p) => p.x >= 0 && p.y >= 0 && p.r <= w && p.b <= h)
    const names = fan.map((p) => p.name)
    expect(tag, 'the fan holds Picture and Link with the rest, all on the screen', inside && names.includes('Picture') && names.includes('Link'), fan)
    expect(tag, 'every fan button is at least 40 px tall', fan.every((p) => p.h >= 40), fan.map((p) => p.h))
    await page.screenshot({ path: `${out}/${tag}-fan.png` })
  }

  expect(tag, 'no page errors', errors.length === 0, errors)
  expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
  await context.close()
}

const SECTIONS = { open: sectionOpen, write: sectionWrite, arrange: sectionArrange, paste: async (browser, size) => {
    await sectionPaste(browser, size)
    await sectionLink(browser, size)
  }, ink: inkSection({ newPage, openTree, openLeaf, camera, still, touch, expect, out, thingsOnScreen, worldThings, pointOn, emptySpot, tapAt, dragBy, chooseTool, press, openFan, closeFan, rectOf, topAt }),
  timer: timerSection({ newPage, openTree, openLeaf, expect, out, emptySpot, tapAt, dragBy, chooseTool, rectOf, worldThings, pointOn, savedState, touch }),
  map: mapSection({ newPage, openTree, openLeaf, camera, still, touch, expect, out, worldThings, pointOn, emptySpot, tapAt, dragBy, chooseTool, press, openFan, closeFan, rectOf, handleAt, pngBytes, underControls }),
  taper: taperSection({ newPage, openTree, openLeaf, camera, still, touch, expect, out, savedState, emptySpot, tapAt, dragBy, chooseTool, press, openFan, closeFan, rectOf, worldThings, pointOn, pasteTools }),
  tree: treeSection({ newPage, openTree, openLeaf, expect, out, emptySpot, tapAt, doubleTap, chooseTool, thingsOnScreen, savedState }),
  heavy: heavySection({ newPage, openTree, openLeaf, camera, still, expect, out, savedState }),
  safe: safeSection({ newPage, openTree, openLeaf, expect, out, emptySpot, doubleTap, tapAt, chooseTool, thingsOnScreen, touch, camera, still }) }

;(async () => {
  if ((only && !SECTIONS[only]) || (onlySize && !SIZES.some((s) => s.tag === onlySize))) {
    console.error(`no such section or size. Sections: ${Object.keys(SECTIONS).join(', ')}. Sizes: wide, phone`)
    process.exit(2)
  }
  const browser = await chromium.launch()
  for (const [name, run] of Object.entries(SECTIONS)) {
    if (only && only !== name) continue
    for (const size of SIZES) {
      if (onlySize && onlySize !== size.tag) continue
      console.log(`-- ${name} at ${size.tag}`)
      try {
        await run(browser, size)
      } catch (e) {
        expect(size.tag, `section ${name} ran to the end`, false, process.env.CHECK_STACK ? String(e.stack).split('\n').slice(0, 6).join(' | ') : String(e).split('\n')[0])
      }
    }
  }
  await browser.close()
  console.log(failed ? `${failed} expectation(s) failed` : 'all expectations passed')
  process.exit(failed ? 1 : 0)
})()
