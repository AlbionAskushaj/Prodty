// Browser checks for a leaf's board, at wide-screen and phone size.
// usage: node board.cjs <screenshot folder> [section]; exits 1 if any expectation fails
const { chromium } = require('playwright')

const out = process.argv[2]
const only = process.argv[3]
if (!out) {
  console.error('usage: node board.cjs <screenshot folder> [section]')
  process.exit(2)
}
const BASE = 'http://localhost:4173/'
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
  await page.click('button:has-text("Open the board")', { timeout: 3000 })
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
  const far = await camera(page)
  await page.getByRole('button', { name: 'Back to my notes' }).click()
  await still(page)
  const near = await camera(page)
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
    // A point that is really on the card, not on anything lying over it.
    const on = await page.evaluate(({ id, r }) => {
      for (let y = r.y + 12; y < Math.min(r.y + r.h, innerHeight) - 6; y += 8) {
        for (let x = r.x + 12; x < r.x + r.w - 12; x += 12) {
          const el = document.elementFromPoint(x, y)
          if (el && el.closest('[data-thing]')?.dataset.thing === id) return { x, y }
        }
      }
      return null
    }, { id: target.id, r: low })
    if (!on) throw new Error('nowhere to tap the note card')
    await tapAt(page, size, on)
    await page.waitForTimeout(400)
    await tapAt(page, size, on)
    const editingNow = await focusedThing(page)
    await page.setViewportSize({ width: 390, height: 480 })
    await page.waitForTimeout(500)
    const seen = (await thingsOnScreen(page)).find((t) => t.id === target.id)
    const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }))
    expect(tag, 'the note card starts low, under where a keyboard would be', low.y + low.h > 480, brief([low]))
    expect(tag, 'tapping a selected card edits it', !!editingNow && editingNow.id === target.id, editingNow)
    expect(tag, 'with the keyboard up the card being edited stays fully in view', !!seen && seen.y >= 0 && seen.y + seen.h <= 480 && seen.x >= 0 && seen.x + seen.w <= 390, { before: brief([low]), after: seen && brief([seen]) })
    expect(tag, 'the page itself stays at scroll 0', scroll.x === 0 && scroll.y === 0, scroll)
    await page.screenshot({ path: `${out}/${tag}-keyboard.png` })
    await page.setViewportSize(size.viewport)
    await page.waitForTimeout(300)
    await away()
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

const SECTIONS = { open: sectionOpen, write: sectionWrite }

;(async () => {
  const browser = await chromium.launch()
  for (const [name, run] of Object.entries(SECTIONS)) {
    if (only && only !== name) continue
    for (const size of SIZES) {
      console.log(`-- ${name} at ${size.tag}`)
      try {
        await run(browser, size)
      } catch (e) {
        expect(size.tag, `section ${name} ran to the end`, false, String(e).split('\n')[0])
      }
    }
  }
  await browser.close()
  console.log(failed ? `${failed} expectation(s) failed` : 'all expectations passed')
  process.exit(failed ? 1 : 0)
})()
