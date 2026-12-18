// The board's `heavy` section: 500 things on one board stay quick on a processor slowed four times
// (standing in for a mid-range phone), at wide-screen and phone size. Kept beside board.cjs, which
// passes in its own helpers. The numbers are printed so the notes can quote them.

const LIMITS = { openMs: 1000, medianMs: 20, p95Ms: 34, thingsAtOne: 200 }
const PIC = 'heavy-picture'

/** Runs inside the page: stores one small picture, then fills the board in one change (so one save). */
async function fillBoard(pictureId) {
  const db = await new Promise((resolve, reject) => {
    const r = indexedDB.open('prodty-pictures', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('pictures')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 48
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#6f7d3c'
  ctx.fillRect(0, 0, 64, 48)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  await new Promise((resolve, reject) => {
    const tx = db.transaction('pictures', 'readwrite')
    tx.objectStore('pictures').put(blob, pictureId)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
  db.close()

  const { doc, addThing } = window.__board
  // A fixed shuffle, so every run lays the same board out.
  let s = 12345
  const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
  const at = () => ({ x: Math.round(-1500 + rnd() * 3800), y: Math.round(-1500 + rnd() * 2900) })
  doc.transact(() => {
    for (let i = 0; i < 300; i++) {
      if (i % 2) addThing({ kind: 'card', ...at(), w: 220, text: `Card ${i}: something to remember about this` })
      else addThing({ kind: 'writing', ...at(), w: 260, text: `Writing ${i} on the paper` })
    }
    for (let i = 0; i < 100; i++) {
      const items = [0, 1, 2].map((j) => ({ id: `h${i}-${j}`, text: `Step ${j + 1}`, done: j === 0 }))
      addThing({ kind: 'checklist', ...at(), w: 240, title: `List ${i}`, items })
    }
    for (let i = 0; i < 50; i++) {
      const points = []
      for (let k = 0; k <= 20; k++) points.push(k * 8, 40 + Math.sin(k / 2) * 30, 0.5)
      addThing({ kind: 'stroke', ...at(), w: 160, h: 100, points })
    }
    for (let i = 0; i < 50; i++) addThing({ kind: 'picture', ...at(), w: 320, h: 276, pictureId, caption: '' })
  })
}

/** Runs inside the page: pans for two seconds and returns the gaps between frames. */
function panTwoSeconds() {
  return new Promise((resolve) => {
    const el = document.querySelector('.board')
    const gaps = []
    const start = performance.now()
    let last = start
    const frame = (now) => {
      gaps.push(now - last)
      const t = (now - start) / 2000
      // 500 px a second, sweeping one way and back, so it never runs off the sheet.
      const dt = now - last
      const dir = t < 0.5 ? 1 : -1
      el.dispatchEvent(new WheelEvent('wheel', { deltaX: dir * 0.35 * dt, deltaY: dir * 0.35 * dt, bubbles: true, cancelable: true }))
      last = now
      if (now - start < 2000) requestAnimationFrame(frame)
      else resolve(gaps.slice(1))
    }
    requestAnimationFrame(frame)
  })
}

/** Runs inside the page, before the press: notes when the press happens and when the first thing is painted. */
function watchOpen() {
  window.__open = { t0: 0, t1: 0 }
  document.addEventListener('click', () => { window.__open.t0 = performance.now() }, { capture: true, once: true })
  const poll = () => {
    if (window.__open.t0 && document.querySelector('.board-world .thing')) {
      // Two frames on: the thing has been drawn, not only put in the page.
      requestAnimationFrame(() => requestAnimationFrame(() => { window.__open.t1 = performance.now() }))
      return
    }
    requestAnimationFrame(poll)
  }
  requestAnimationFrame(poll)
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)]

function heavySection(h) {
  const { newPage, openTree, openLeaf, camera, still, expect, out, savedState } = h

  return async function run(browser, size) {
    const { tag } = size

    // A normal run never has the check hook
    {
      const normal = await newPage(browser, size)
      await openTree(normal.page)
      await openLeaf(normal.page, 'Study for the quiz')
      expect(tag, 'a normal run has no window.__board', (await normal.page.evaluate(() => typeof window.__board)) === 'undefined')
      await normal.context.close()
    }

    const checking = () => localStorage.setItem('prodty.check', '1')
    const { context, page, errors, foreign } = await newPage(browser, size, [checking])
    await openTree(page)
    await openLeaf(page, 'Study for the quiz')
    expect(tag, 'the check hook is there when asked for', (await page.evaluate(() => typeof window.__board?.addThing)) === 'function')

    const before = await page.evaluate(() => window.__board.doc.getMap('things').size)
    await page.evaluate(fillBoard, PIC)
    await page.waitForTimeout(2500)
    const made = (await page.evaluate(() => window.__board.doc.getMap('things').size)) - before
    expect(tag, 'the board holds 500 more things than it opened with', made === 500, made)

    // Close it and open it cold from the tree, with the processor slowed four times
    await page.getByRole('button', { name: /^Back to/ }).click()
    await page.waitForSelector('.tree-view')
    await page.waitForTimeout(800)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.evaluate(watchOpen)
    await page.click('.leaf-tag:has-text("Study for the quiz")')
    await page.waitForFunction(() => window.__open && window.__open.t1 > 0, null, { timeout: 15000 })
    const openMs = await page.evaluate(() => Math.round(window.__open.t1 - window.__open.t0))
    await page.waitForSelector('.board[data-ready="true"]')
    await still(page)
    await page.screenshot({ path: `${out}/${tag}-heavy-open.png` })

    // Zoom to 1 when the first view is not already there
    let cam = await camera(page)
    if (Math.abs(cam.z - 1) > 0.01) {
      await page.mouse.move(size.viewport.width / 2, size.viewport.height / 2)
      await page.evaluate((dy) => {
        document.querySelector('.board').dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true, cancelable: true }))
      }, Math.log(cam.z) * 100)
      await still(page)
      cam = await camera(page)
    }
    const things = await page.evaluate(() => document.querySelectorAll('.thing').length)
    await page.screenshot({ path: `${out}/${tag}-heavy-zoom1.png` })

    const gaps = (await page.evaluate(panTwoSeconds)).sort((a, b) => a - b)
    const median = gaps[Math.floor(gaps.length / 2)]
    const p95 = percentile(gaps, 0.95)
    const worst = gaps[gaps.length - 1]
    await still(page)
    await page.screenshot({ path: `${out}/${tag}-heavy-panned.png` })
    const kept = await page.evaluate(() => getComputedStyle(document.querySelector('.board-world')).willChange)

    console.log(`NUMBERS ${tag}: open ${openMs} ms, median frame ${median.toFixed(1)} ms, 95th percentile ${p95.toFixed(1)} ms, worst ${worst.toFixed(1)} ms, ${gaps.length} frames, ${things} .thing at zoom ${cam.z.toFixed(2)}`)
    expect(tag, `from pressing the leaf to the first thing painted is under ${LIMITS.openMs} ms`, openMs < LIMITS.openMs, openMs)
    expect(tag, `panning two seconds: median frame is ${LIMITS.medianMs} ms or less`, median <= LIMITS.medianMs, median)
    expect(tag, `panning two seconds: 95th percentile frame is ${LIMITS.p95Ms} ms or less`, p95 <= LIMITS.p95Ms, p95)
    expect(tag, `at zoom 1 fewer than ${LIMITS.thingsAtOne} .thing elements are in the page`, Math.abs(cam.z - 1) < 0.01 && things < LIMITS.thingsAtOne, { z: cam.z, things })
    expect(tag, 'will-change is not left on once the paper has stopped', kept === 'auto', kept)
    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await savedState(page)
    await context.close()
  }
}

module.exports = { heavySection, fillBoard, panTwoSeconds }
