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
