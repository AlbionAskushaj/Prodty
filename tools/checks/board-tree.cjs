// The board's `tree` section: a tree up close at wide-screen and phone size. Every open task hangs as a board with a
// true glimpse of what is on it, swings close and can be ticked there, opens with one press, and goes into the
// hollow when it is finished. Kept beside board.cjs, which passes in its own helpers.

/** Runs `change(state)` on the saved camp once per tab, before the app starts. */
const once = (key, change) =>
  new Function(`
    if (sessionStorage.getItem('${key}')) return
    sessionStorage.setItem('${key}', '1')
    const state = JSON.parse(localStorage.getItem('prodty.state.v1'))
    ;(${change})(state)
    localStorage.setItem('prodty.state.v1', JSON.stringify(state))
  `)

/** So many open tasks on the tree, one a minute, some with due words and long names. */
const crowd = (n) =>
  once(`board-check-crowd-${n}`, `(state) => {
    const names = ['Renew the domain for the studio website', 'Thank Marcus', 'Fix the logo page', 'Book the train', 'Send the invoice']
    state.tasks = Array.from({ length: ${n} }, (_, i) => ({ id: 'x' + i, treeId: 'tree-school', title: names[i % 5] + ' ' + (i + 1), createdAt: new Date(Date.now() - 80000000 + i * 60000).toISOString(), status: 'open', ...(i % 6 === 2 ? { due: 'Thursday' } : {}) }))
  }`)

/** Eleven more let-go leaves, so twelve are closed with Old essay. */
const manyClosed = once('board-check-many', `(state) => {
  const names = ['Alpha', 'Bravo', 'Camel', 'Delta', 'Eagle', 'Fable', 'Grove', 'Heron', 'Ivory', 'Joust', 'Kites']
  names.forEach((n, i) => state.tasks.push({ id: 'c' + i, treeId: 'tree-school', title: 'Let go ' + n, createdAt: new Date(Date.now() - 90000000).toISOString(), status: 'dropped', closedAt: new Date(Date.now() - (i + 2) * 3600000).toISOString() }))
}`)

const nothingOpen = once('board-check-empty', `(state) => { state.tasks = [] }`)

/** Five boards, to be moved, tied and named. */
const five = once('board-check-five', `(state) => {
  const names = ['Book the train', 'Pack the bag', 'Water the plants', 'Send the invoice', 'Call the bank']
  state.tasks = names.map((title, i) => ({ id: 'm' + i, treeId: 'tree-school', title, createdAt: new Date(Date.now() - 80000000 + i * 60000).toISOString(), status: 'open' }))
}`)

/** Moving, tying and naming: by mouse or a held finger, and by keyboard. */
async function handSection(h, browser, size) {
  const { newPage, openTree, expect, out, savedState } = h
  const { tag } = size
  const touch = !!size.hasTouch
  const slot = touch ? 'phone' : 'wide'
  const { context, page, errors } = await newPage(browser, size, [five])
  await openTree(page)
  await page.waitForTimeout(900)
  const cdp = touch ? await context.newCDPSession(page) : null
  const finger = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] })
  const task = async (id) => (await savedState(page)).tasks.find((t) => t.id === id)
  const spots = async () => Object.fromEntries((await savedState(page)).tasks.map((t) => [t.id, JSON.stringify(t.spots?.[slot])]))
  const board = (id) => page.locator(`.leaf-tag[data-task="${id}"]`)
  const middle = async (id) => {
    const b = await board(id).boundingBox()
    return { x: b.x + b.width / 2, y: b.y + b.height * 0.6 }
  }
  /** Where a board's knot is drawn, in the scene. */
  const knot = (id) => board(id).evaluate((el) => [el.offsetLeft, el.offsetTop])
  /** On a phone, scrolls so that all of these are clear of the edges that scroll by themselves. */
  const bring = async (...ids) => {
    if (!touch) return
    const all = await Promise.all(ids.map(middle))
    const off = (Math.min(...all.map((p) => p.y)) + Math.max(...all.map((p) => p.y))) / 2 - 380
    await page.evaluate((by) => document.querySelector('.tp-view').scrollBy(0, by), off)
    await page.waitForTimeout(300)
  }
  /** Takes a board and carries it; `end` says how it is let go. */
  const drag = async (from, to, end = 'drop', picture) => {
    if (touch) {
      await finger('touchStart', from)
      await page.waitForTimeout(550)
    } else {
      await page.mouse.move(from.x, from.y, { steps: 2 })
      await page.mouse.down()
    }
    for (let i = 1; i <= 12; i++) {
      const at = { x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 }
      if (touch) await finger('touchMove', at)
      else await page.mouse.move(at.x, at.y)
      await page.waitForTimeout(20)
    }
    if (picture) {
      await page.waitForTimeout(350)
      await page.screenshot({ path: `${out}/${tag}-${picture}.png` })
    }
    if (end === 'escape') await page.keyboard.press('Escape')
    if (touch) await finger(end === 'lost' ? 'touchCancel' : 'touchEnd')
    else await page.mouse.up()
    await page.waitForTimeout(900)
  }
  const quiet = async () => (await page.locator('.tree-view').count()) === 1 && (await page.locator('.closer').count()) === 0

  const first = await spots()
  const homeKnot = await knot('m1')

  await bring('m0', 'm1')
  await drag(await middle('m1'), await middle('m0'), 'escape', 'tree-drag')
  expect(tag, 'Escape during a drag puts the board back', !(await task('m1')).tied && (await spots()).m1 === first.m1 && (await knot('m1')).join() === homeKnot.join(), await task('m1'))
  expect(tag, 'a drag never opens or swings the close-up', await quiet())
  if (touch) {
    await drag(await middle('m1'), await middle('m0'), 'lost')
    expect(tag, 'a lost finger puts it back too', !(await task('m1')).tied && (await spots()).m1 === first.m1 && (await quiet()))
  }

  if (!touch) {
    // A mouse that rested first has the close-up under it, and takes the board by that.
    await page.mouse.move(2, 450)
    const at = await middle('m1')
    await page.mouse.move(at.x, at.y, { steps: 4 })
    await page.waitForSelector('.closer', { timeout: 3000 })
    await page.waitForTimeout(600)
    await page.mouse.down()
    await page.mouse.move(at.x + 60, at.y + 40, { steps: 6 })
    const held = (await page.locator('.hang.lifted').count()) === 1 && (await quiet())
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.waitForTimeout(700)
    expect(tag, 'a board can be taken by its close-up', held && (await spots()).m1 === first.m1 && (await quiet()), held)
    await page.mouse.move(2, 450)
  }

  await bring('m0', 'm1')
  await drag(await middle('m1'), await middle('m0'))
  const tied = await spots()
  expect(tag, 'let go over a board it is tied beneath it', (await task('m1')).tied === 'm0', await task('m1'))
  expect(tag, 'and nothing else moves', ['m0', 'm2', 'm3', 'm4'].every((id) => tied[id] === first[id]), { first, tied })
  expect(tag, 'and it did not open', await quiet())

  const ask = page.locator('.name-tag')
  expect(tag, 'after a first tie the head asks "name these"', (await ask.count()) === 1 && (await ask.textContent()) === 'name these')
  await bring('m0')
  if (touch) await ask.tap()
  else await ask.click()
  await page.keyboard.type('The trip')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  expect(tag, 'a name written there is kept on the head', (await task('m0')).family === 'The trip' && (await ask.textContent()) === 'The trip', await task('m0'))
  await page.screenshot({ path: `${out}/${tag}-tree-named.png` })

  // Back to the wood it came from, then under the head again.
  await bring('m1')
  const grab = await middle('m1')
  const hungAt = await knot('m1')
  const scale = await board('m1').evaluate((el) => el.getBoundingClientRect().width / el.offsetWidth)
  await drag(grab, { x: grab.x + (homeKnot[0] - hungAt[0]) * scale, y: grab.y + (homeKnot[1] - hungAt[1]) * scale })
  expect(tag, 'let go on open wood it hangs there, untied', !(await task('m1')).tied && (await quiet()), { task: await task('m1'), homeKnot, hungAt })
  await bring('m0', 'm1')
  await drag(await middle('m1'), await middle('m0'))
  expect(tag, 'tied again, the head still has its name', (await task('m1')).tied === 'm0' && (await ask.textContent()) === 'The trip', await task('m1'))

  // The head carries its family, and they are all where they were put after a reload.
  await bring('m0')
  const headWas = await knot('m0')
  const under = await knot('m1')
  const from = await middle('m0')
  await drag(from, { x: from.x, y: from.y + (touch ? 150 : 110) }, 'drop', 'tree-carry')
  const headNow = await knot('m0')
  const underNow = await knot('m1')
  expect(tag, 'dragging the head carries the family', headNow.join() !== headWas.join() && underNow.join() !== under.join() && (await task('m1')).tied === 'm0', { headWas, headNow, under, underNow })
  const moved = await spots()
  expect(tag, 'and nobody else moves', ['m2', 'm3', 'm4'].every((id) => moved[id] === first[id]), { first, moved })
  await page.reload()
  await openTree(page)
  await page.waitForTimeout(900)
  expect(tag, 'after a reload the family, its name and its places are as they were', JSON.stringify(await spots()) === JSON.stringify(moved) && (await task('m1')).tied === 'm0' && (await ask.textContent()) === 'The trip', { moved, now: await spots() })

  if (touch) {
    // A finger that moves at once is scrolling, also from a board.
    await bring('m2')
    const at = await middle('m2')
    const top = () => page.evaluate(() => document.querySelector('.tp-view').scrollTop)
    const before = await top()
    const way = before > 300 ? 1 : -1
    await finger('touchStart', at)
    for (let i = 1; i <= 8; i++) await finger('touchMove', { x: at.x, y: at.y + way * i * 25 })
    await finger('touchEnd')
    await page.waitForTimeout(600)
    expect(tag, 'a swipe that starts on a board scrolls, and moves nothing', Math.abs((await top()) - before) > 60 && (await spots()).m2 === moved.m2 && (await quiet()), { before, after: await top() })

    // Near the foot the view scrolls under a carried board.
    await page.evaluate(() => (document.querySelector('.tp-view').scrollTop = 0))
    await page.waitForTimeout(300)
    await bring('m2')
    const start = await middle('m2')
    const was = await top()
    await finger('touchStart', start)
    await page.waitForTimeout(550)
    await finger('touchMove', { x: start.x, y: 700 })
    await finger('touchMove', { x: start.x, y: 780 })
    await page.waitForTimeout(500)
    expect(tag, 'near the foot the view scrolls while a board is carried', (await top()) > was + 40, { was, now: await top() })
    await finger('touchCancel')
    await page.waitForTimeout(600)
  }

  // ---- the keyboard's way ----
  const menu = page.getByRole('menu')
  await board('m2').focus()
  await page.keyboard.press('Shift+F10')
  await menu.getByRole('menuitem', { name: 'Tie to…' }).waitFor({ timeout: 3000 })
  await page.keyboard.press('Enter')
  await page.screenshot({ path: `${out}/${tag}-tree-menu.png` })
  await menu.getByRole('menuitem', { name: 'Send the invoice' }).focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(700)
  expect(tag, 'Shift+F10 and "Tie to…" ties by keyboard, and the board keeps the focus', (await task('m2')).tied === 'm3' && (await board('m2').evaluate((el) => el === document.activeElement)), await task('m2'))
  await page.keyboard.press('Shift+F10')
  await menu.getByRole('menuitem', { name: 'Hang by itself' }).focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(700)
  expect(tag, '"Hang by itself" unties it', !(await task('m2')).tied && !!(await task('m2')).spots?.[slot], await task('m2'))
  await page.keyboard.press('Shift+F10')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  expect(tag, 'Escape closes the menu and stays on the tree', (await menu.count()) === 0 && (await quiet()))

  // Asked to keep still, a drop simply lands.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await bring('m1', 'm4')
  await drag(await middle('m4'), await middle('m1'), 'drop', 'tree-still')
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.matches?.('.hang, .leaf-tag') && a.playState === 'running').length)
  expect(tag, 'with reduced motion it lands without swinging', (await task('m4')).tied === 'm1' && moving === 0, { moving, task: await task('m4') })
  expect(tag, 'no page errors while moving and tying', errors.length === 0, errors)
  await context.close()
}

function treeSection(h) {
  const { newPage, openTree, openLeaf, expect, out, emptySpot, tapAt, doubleTap, chooseTool, thingsOnScreen, savedState } = h

  return async function run(browser, size) {
    const { tag } = size
    const { width: w, height: hgt } = size.viewport
    const { context, page, errors, foreign } = await newPage(browser, size)
    const press = async (locator, pg = page) => {
      if (size.hasTouch) await locator.tap()
      else await locator.click()
      await pg.waitForTimeout(250)
    }
    const back = async () => {
      await press(page.getByRole('button', { name: /^Back to/ }))
      await page.waitForSelector('.tree-view')
      await page.waitForTimeout(500)
    }
    const grid = []
    for (let y = 0.22; y < 0.9; y += 0.08) for (let x = size.hasTouch ? 0.12 : 0.45; x < 0.9; x += 0.08) grid.push([Math.round(w * x), Math.round(hgt * y)])
    const spot = async () => {
      const found = await emptySpot(page, grid)
      if (!found) throw new Error('no empty paper on screen')
      return found
    }
    const tagOf = (title) => page.locator('.leaf-tag', { hasText: title })
    const leafWords = (id) => page.evaluate((taskId) => {
      const el = document.querySelector(`.board-leaf [data-task="${taskId}"], .board [data-task="${taskId}"]`)
      return (el && (el.getAttribute('aria-label') || el.textContent)) ?? ''
    }, id)
    /** Points at a board, or holds a finger on it, until it has swung close. */
    const closer = async (locator) => {
      await locator.scrollIntoViewIfNeeded()
      const b = await locator.boundingBox()
      const at = { x: b.x + b.width / 2, y: b.y + b.height * 0.6 }
      if (size.hasTouch) {
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
        await page.waitForSelector('.closer', { timeout: 3000 })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await page.mouse.move(at.x, at.y, { steps: 4 })
        await page.waitForSelector('.closer', { timeout: 3000 })
      }
      await page.waitForTimeout(700)
    }

    // ---- the screen itself ----
    await openTree(page)
    const plain = await page.locator('.tag-progress').count()
    expect(tag, 'a board with no checklist shows no progress', plain === 0, plain)
    const frame = await page.evaluate(() => {
      const rect = (sel) => {
        const r = document.querySelector(sel)?.getBoundingClientRect()
        return r && { x: r.x, y: r.y, w: r.width, h: r.height }
      }
      return { camp: rect('.camp-sign'), name: rect('.name-sign'), line: rect('.dialogue'), input: rect('.input-bar'), sideways: document.documentElement.scrollWidth > innerWidth }
    })
    const seen = (r) => !!r && r.y >= -1 && r.y + r.h <= hgt + 1 && r.x >= -1 && r.x + r.w <= w + 1
    expect(tag, 'the way back, the name, his line and the input are all on the screen', seen(frame.camp) && seen(frame.name) && seen(frame.line) && seen(frame.input), frame)
    expect(tag, 'the page does not scroll sideways', !frame.sideways)

    // ---- a checklist made on the board shows on the tree ----
    await openLeaf(page, 'Study for the quiz')
    await chooseTool(page, size, 'Checklist')
    if (!size.hasTouch) await tapAt(page, size, await spot())
    await page.keyboard.type('Chapters', { delay: 10 })
    for (const line of ['Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4']) {
      await page.keyboard.press('Enter')
      await page.keyboard.type(line, { delay: 10 })
    }
    await tapAt(page, size, await spot())
    const ticks = page.locator('.thing.checklist [role="checkbox"]')
    for (const i of [0, 1]) await press(ticks.nth(i))
    await back()
    const quiz = tagOf('Study for the quiz')
    const progress = await quiz.locator('.tag-progress').allTextContents()
    expect(tag, 'after ticking 2 of 4 the board on the tree reads "2 of 4", even after a quick visit', progress.length === 1 && progress[0] === '2 of 4', progress)
    expect(tag, 'it still holds the title and the due words', /Study for the quiz/.test(await quiz.innerText()) && (await quiz.locator('.tag-due').textContent()) === 'Thursday')
    await page.screenshot({ path: `${out}/${tag}-tree.png` })

    // ---- looking closer, and ticking there ----
    await closer(quiz)
    const lines = await page.locator('.closer [role="checkbox"]').evaluateAll((all) => all.map((l) => ({ text: l.textContent.trim(), done: l.getAttribute('aria-checked') === 'true', h: l.getBoundingClientRect().height })))
    expect(tag, 'up close it shows the real lines, ticked as they are', lines.length === 4 && lines[2].text === 'Chapter 3' && lines.map((l) => l.done).join() === 'true,true,false,false', lines)
    await page.screenshot({ path: `${out}/${tag}-tree-closer.png` })
    await press(page.locator('.closer [role="checkbox"]').nth(2))
    await page.waitForTimeout(500)
    expect(tag, 'a tick up close shows at once', (await page.locator('.closer .tag-progress').textContent()) === '3 of 4')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(600)
    expect(tag, 'Escape sends it home', (await page.locator('.closer').count()) === 0)
    await page.mouse.move(2, hgt / 2)
    await openLeaf(page, 'Study for the quiz')
    const really = await page.locator('.thing.checklist [role="checkbox"]').evaluateAll((all) => all.map((l) => l.getAttribute('aria-checked') === 'true' || !!l.checked))
    expect(tag, 'and the board itself holds that tick', really.join() === 'true,true,true,false', really)
    await back()

    // ---- one press opens a board, and Done lowers it into the hollow ----
    await press(tagOf('Email the registrar'))
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
    await page.waitForTimeout(500)
    const embers0 = (await savedState(page)).embers
    await press(page.locator('[data-task="t2"]'))
    await press(page.getByRole('button', { name: 'Done', exact: true }))
    await page.waitForFunction(() => /Finished/.test(document.querySelector('[data-task="t2"]')?.getAttribute('aria-label') || document.querySelector('[data-task="t2"]')?.textContent || ''), null, { timeout: 8000 })
    await back()
    const after = await savedState(page)
    expect(tag, 'Done on the board saved the task as done and paid 10 embers', after.tasks.find((t) => t.id === 't2').status === 'done' && after.embers === embers0 + 10, { embers0, now: after.embers })
    await page.waitForFunction(() => !document.querySelector('.leaf-tag[data-task="t2"]'), null, { timeout: 8000 }).catch(() => {})
    expect(tag, 'a finished board does not go on hanging', (await page.locator('.leaf-tag[data-task="t2"]').count()) === 0)

    // ---- the hollow ----
    const hollow = page.getByRole('button', { name: 'Tucked away' })
    expect(tag, 'the hollow has its tag', (await hollow.count()) === 1)
    await press(hollow)
    const list = page.getByRole('dialog', { name: 'Tucked away' })
    const entries = await list.locator('li button').evaluateAll((all) => all.map((b) => ({ name: b.textContent.trim(), h: b.getBoundingClientRect().height, mark: !!b.querySelector('svg, img') })))
    expect(tag, 'it lists what is closed, most recent first, each with a mark', entries.length === 2 && entries[0].name === 'Email the registrar' && entries[1].name === 'Old essay' && entries.every((e) => e.mark), entries)
    expect(tag, 'it holds no dates and no counts', !/\d/.test(await list.innerText()), await list.innerText())
    expect(tag, 'on a phone every entry is at least 44 px tall', !size.hasTouch || entries.every((e) => e.h >= 44), entries)
    await page.screenshot({ path: `${out}/${tag}-tree-hollow.png` })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    expect(tag, 'Escape closes the list and the tag has the focus again', (await list.count()) === 0 && (await hollow.evaluate((el) => el === document.activeElement)))
    await press(hollow)
    await press(list.locator('li button', { hasText: 'Old essay' }))
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
    await page.waitForTimeout(500)
    expect(tag, 'pressing "Old essay" opens its board, whose leaf button reads Let go', /Let go/.test(await leafWords('t3')), await leafWords('t3'))
    const writing0 = (await thingsOnScreen(page)).filter((t) => /\bwriting\b/.test(t.kind)).length
    await doubleTap(page, size, await spot())
    await page.keyboard.type('still mine', { delay: 10 })
    await tapAt(page, size, await spot())
    const written = (await thingsOnScreen(page)).filter((t) => /\bwriting\b/.test(t.kind))
    expect(tag, 'its things can still be edited', written.length === writing0 + 1 && written.some((t) => t.text.trim() === 'still mine'), written.map((t) => t.text))
    await back()
    expect(tag, 'the tree screen keeps its one lantern target', (await page.locator('.tree-view .lantern-target').count()) === 1)
    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()

    // ---- twenty hang, all readable, and keep their places; forty leave a bundle ----
    for (const n of [20, 40]) {
      const many = await newPage(browser, size, [crowd(n)])
      const pg = many.page
      await openTree(pg)
      await pg.waitForTimeout(600)
      const hung = await pg.locator('.leaf-tag').evaluateAll((all) =>
        all.map((el) => {
          const r = el.getBoundingClientRect()
          const t = el.querySelector('.title')
          const scale = r.width / el.offsetWidth
          return { id: el.dataset.task, x: Math.round(r.x), y: Math.round(r.y), w: r.width, h: r.height, px: parseFloat(getComputedStyle(t).fontSize) * scale, whole: t.scrollHeight <= t.clientHeight + 2 && t.scrollWidth <= t.clientWidth + 2 }
        }),
      )
      // The rope triangle on top of a board is open air: only the parchment under it counts.
      const covers = []
      for (const a of hung) for (const b of hung) if (a.id < b.id && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y + a.h * 0.22 < b.y + b.h - 1 && b.y + b.h * 0.22 < a.y + a.h - 1) covers.push([a.id, b.id])
      expect(tag, `${n} tasks: no board covers another`, covers.length === 0, covers)
      const least = size.hasTouch ? 15 : 16
      expect(tag, `${n} tasks: every title is at least ${least} px`, hung.every((b) => b.px >= least - 0.05), hung.filter((b) => b.px < least - 0.05))
      const waiting = pg.locator('.bundle')
      if (n === 20) {
        expect(tag, 'all twenty hang, with nothing rolled up', hung.length === 20 && (await waiting.count()) === 0, hung.length)
        const before = await savedState(pg)
        await pg.reload()
        await openTree(pg)
        await pg.waitForTimeout(600)
        const kept = await savedState(pg)
        const same = before.tasks.every((t, i) => JSON.stringify(t.spots) === JSON.stringify(kept.tasks[i].spots))
        expect(tag, 'after a reload every board hangs where it was', same && before.tasks.every((t) => t.spots), before.tasks.filter((t) => !t.spots).map((t) => t.id))
        if (size.hasTouch) {
          for (const [name, at] of [['mid', 0.5], ['top', 0]]) {
            await pg.evaluate((f) => { const v = document.querySelector('.tp-view'); v.scrollTop = (v.scrollHeight - v.clientHeight) * f }, at)
            await pg.waitForTimeout(300)
            await pg.screenshot({ path: `${out}/${tag}-tree-20-${name}.png` })
          }
        } else await pg.screenshot({ path: `${out}/${tag}-tree-20.png` })
      } else {
        expect(tag, 'forty: the rest wait in a bundle that says how many', (await waiting.count()) === 1 && (await waiting.textContent()).trim() === `and ${n - hung.length} more`, await waiting.allTextContents())
        await press(waiting, pg)
        const rows = pg.getByRole('dialog').locator('li button')
        expect(tag, 'the bundle lists them all', (await rows.count()) === n - hung.length, await rows.count())
        const name = (await rows.last().textContent()).trim()
        await rows.last().scrollIntoViewIfNeeded()
        await press(rows.last(), pg)
        await pg.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
        const label = await pg.evaluate(() => { const el = document.querySelector('.board [data-task]'); return el.getAttribute('aria-label') || el.textContent })
        expect(tag, 'and the last of them opens its board', label.includes(name), { name, label })
      }
      expect(tag, `${n} tasks: no page errors`, many.errors.length === 0, many.errors)
      await many.context.close()
    }

    // ---- twelve closed leaves: the list scrolls inside its own sheet ----
    {
      const many = await newPage(browser, size, [manyClosed])
      const pg = many.page
      await openTree(pg)
      await press(pg.getByRole('button', { name: 'Tucked away' }), pg)
      const rows = pg.getByRole('dialog').locator('li button')
      expect(tag, 'twelve closed leaves are all listed', (await rows.count()) === 12, await rows.count())
      await rows.last().scrollIntoViewIfNeeded()
      await pg.waitForTimeout(200)
      const last = await rows.last().evaluate((el) => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return { top: r.y, bottom: r.bottom, uncovered: !!hit && el.contains(hit) }
      })
      expect(tag, 'the last can be scrolled into view, whole and uncovered', last.top >= 0 && last.bottom <= hgt && last.uncovered, last)
      expect(tag, 'no page errors with twelve closed leaves', many.errors.length === 0, many.errors)
      await many.context.close()
    }

    await handSection(h, browser, size)

    // ---- nothing open: he says so ----
    {
      const bare = await newPage(browser, size, [nothingOpen])
      await openTree(bare.page)
      expect(tag, 'an empty tree says what to do', /Nothing on this tree yet\. Tell .+ what belongs here\./.test((await bare.page.locator('.tree-empty').textContent()) ?? ''))
      await bare.page.screenshot({ path: `${out}/${tag}-tree-empty.png` })
      expect(tag, 'no page errors on an empty tree', bare.errors.length === 0, bare.errors)
      await bare.context.close()
    }
  }
}

module.exports = { treeSection }
