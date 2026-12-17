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
}

const SECTIONS = { open: sectionOpen, write: sectionWrite, arrange: sectionArrange }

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
