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

const SECTIONS = { open: sectionOpen }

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
