// The board's `tree` section: leaves open their boards, tags show checklist progress, and finished or
// let-go leaves are listed quietly under the tree, at wide-screen and phone size. Kept beside board.cjs,
// which passes in its own helpers.

const OLD_WORDS = 'Finished and let go'

/** Adds six more open tasks, so the tree has an overflow list. Once per tab, like the camp itself. */
function crowdTree() {
  if (sessionStorage.getItem('board-check-crowded')) return
  sessionStorage.setItem('board-check-crowded', '1')
  const state = JSON.parse(localStorage.getItem('prodty.state.v1'))
  const at = new Date(Date.now() - 80000000).toISOString()
  for (let i = 1; i <= 6; i++) state.tasks.push({ id: `x${i}`, treeId: 'tree-school', title: `Extra thing ${i}`, createdAt: at, status: 'open' })
  localStorage.setItem('prodty.state.v1', JSON.stringify(state))
}

function treeSection(h) {
  const { newPage, openTree, openLeaf, expect, out, emptySpot, tapAt, doubleTap, chooseTool, thingsOnScreen, savedState } = h

  return async function run(browser, size) {
    const { tag } = size
    const { width: w, height: hgt } = size.viewport
    const { context, page, errors, foreign } = await newPage(browser, size)
    const tap = async (locator) => {
      if (size.hasTouch) await locator.tap()
      else await locator.click()
      await page.waitForTimeout(250)
    }
    const back = async () => {
      await tap(page.getByRole('button', { name: /^Back to/ }))
      await page.waitForSelector('.tree-view')
      await page.waitForTimeout(400)
    }
    const grid = []
    for (let y = 0.22; y < 0.9; y += 0.08) for (let x = size.hasTouch ? 0.12 : 0.45; x < 0.9; x += 0.08) grid.push([Math.round(w * x), Math.round(hgt * y)])
    const spot = async () => {
      const found = await emptySpot(page, grid)
      if (!found) throw new Error('no empty paper on screen')
      return found
    }
    const tagOf = (title) => page.locator('.leaf-tag', { hasText: title })
    /** After Done, waits for the leaf button to say Finished: Back before that loses the Done. */
    const finished = (id) =>
      page.waitForFunction(
        (taskId) => {
          const el = document.querySelector(`[data-task="${taskId}"]`)
          return !!el && /Finished/.test(el.getAttribute('aria-label') || el.textContent)
        },
        id,
        { timeout: 8000 },
      )

    // Tick 2 of 4 on a board, then go back
    await openTree(page)
    const plain = await page.locator('.tag-progress').count()
    expect(tag, 'a tag with no checklist shows no progress', plain === 0, plain)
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
    for (const i of [0, 1]) await tap(ticks.nth(i))
    await page.waitForTimeout(500)
    await back()
    const quiz = tagOf('Study for the quiz')
    const progress = await quiz.locator('.tag-progress').allTextContents()
    expect(tag, 'after ticking 2 of 4 the leaf\'s tag reads "2 of 4"', progress.length === 1 && progress[0] === '2 of 4', progress)
    expect(tag, 'the tag still holds the title and the due words', /Study for the quiz/.test(await quiz.innerText()) && (await quiz.locator('.tag-due').textContent()) === 'Thursday')
    expect(tag, 'a leaf with no checklist still shows no progress', (await tagOf('Email the registrar').locator('.tag-progress').count()) === 0)
    const colours = await quiz.evaluate((el) => ({ p: getComputedStyle(el.querySelector('.tag-progress')).color, t: getComputedStyle(el).color }))
    expect(tag, 'the progress is in the tag\'s own ink, not a warning colour', colours.p === colours.t, colours)
    await page.screenshot({ path: `${out}/${tag}-tree.png` })

    // A leaf opens its board with one press, and there is no sheet
    await tap(tagOf('Email the registrar'))
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
    await page.waitForTimeout(500)
    const sheetless = await page.evaluate(() => ({
      buttons: [...document.querySelectorAll('button')].filter((b) => /Open the board|Not yet/.test(b.textContent)).length,
      dialogs: document.querySelectorAll('[role="dialog"].sheet').length,
    }))
    expect(tag, 'one press on a tag shows the board, with no sheet between', sheetless.buttons === 0 && sheetless.dialogs === 0, sheetless)

    // Done on the board; wait for Finished before Back
    const embers0 = (await savedState(page)).embers
    await tap(page.locator('[data-task="t2"]'))
    await tap(page.getByRole('button', { name: 'Done', exact: true }))
    await finished('t2')
    await back()
    const after = await savedState(page)
    expect(tag, 'Done on the board saved the task as done and paid 10 embers', after.tasks.find((t) => t.id === 't2').status === 'done' && after.embers === embers0 + 10, { embers0, now: after.embers })
    const blossom = await page.evaluate(() => {
      const item = document.querySelector('.tree-item[data-task="t2"]')
      return { blossom: !!item?.querySelector('img.blossom'), tag: !!item?.querySelector('.leaf-tag') }
    })
    expect(tag, 'back at the tree that leaf is a blossom with no tag', blossom.blossom && !blossom.tag, blossom)
    const press = page.locator('.tree-item[data-task="t2"] button')
    const pressBox = await press.boundingBox()
    expect(tag, 'the blossom can be pressed, and has a name', (await press.count()) === 1 && !!pressBox && /Email the registrar/.test((await press.getAttribute('aria-label')) ?? ''), pressBox)
    await tap(press)
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
    const reads = await page.evaluate(() => {
      const el = document.querySelector('[data-task="t2"]')
      return el.getAttribute('aria-label') || el.textContent
    })
    expect(tag, 'one press on a blossom opens its board, where the button reads Finished', /Finished/.test(reads), reads)
    await page.waitForTimeout(400)
    await back()

    // The quiet list
    const details = page.locator('details.old-boards')
    expect(tag, 'the list is a details element titled "Finished and let go"', (await details.count()) === 1 && (await details.locator('summary').textContent()).trim() === OLD_WORDS, await details.count())
    expect(tag, 'it starts closed', (await details.evaluate((el) => el.open)) === false)
    await page.screenshot({ path: `${out}/${tag}-tree-old-boards-closed.png` })
    await tap(details.locator('summary'))
    await page.waitForTimeout(300)
    const entries = await details.locator('button').evaluateAll((list) =>
      list.map((b) => {
        const r = b.getBoundingClientRect()
        return { name: b.textContent.trim(), h: r.height, mark: !!b.querySelector('svg, img') }
      }),
    )
    expect(tag, 'it lists the closed leaves, most recently closed first, each a real button with a mark', entries.length === 2 && entries[0].name === 'Email the registrar' && entries[1].name === 'Old essay' && entries.every((e) => e.mark), entries)
    expect(tag, 'it holds no dates and no counts', !/\d/.test(await details.innerText()), await details.innerText())
    expect(tag, 'on a phone every entry is at least 44 px tall', !size.hasTouch || entries.every((e) => e.h >= 44), entries.map((e) => e.h))
    const old = details.locator('button', { hasText: 'Old essay' })
    await old.scrollIntoViewIfNeeded()
    const oldBox = await old.boundingBox().then((b) => b && { x: b.x, y: b.y, w: b.width, h: b.height })
    expect(tag, 'the list can be reached and its last entry is on the screen', !!oldBox && oldBox.y >= 0 && oldBox.y + oldBox.h <= hgt && oldBox.x >= 0 && oldBox.x + oldBox.w <= w, oldBox)
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    expect(tag, 'the page does not scroll sideways', !sideways)
    await page.screenshot({ path: `${out}/${tag}-tree-old-boards.png` })

    // An old leaf opens its board, still editable
    await tap(old)
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
    await page.waitForTimeout(500)
    const word = await page.evaluate(() => {
      const el = document.querySelector('[data-task="t3"]')
      return el && (el.getAttribute('aria-label') || el.textContent)
    })
    expect(tag, 'pressing "Old essay" opens its board, whose leaf button reads Let go', /Let go/.test(word ?? ''), word)
    const writing0 = (await thingsOnScreen(page)).filter((t) => /\bwriting\b/.test(t.kind)).length
    await doubleTap(page, size, await spot())
    await page.keyboard.type('still mine', { delay: 10 })
    await tapAt(page, size, await spot())
    const written = (await thingsOnScreen(page)).filter((t) => /\bwriting\b/.test(t.kind))
    expect(tag, 'its things can still be edited', written.length === writing0 + 1 && written.some((t) => t.text.trim() === 'still mine'), written.map((t) => t.text))
    await page.screenshot({ path: `${out}/${tag}-old-board.png` })
    await back()
    expect(tag, 'back at the tree the list is still there', (await page.locator('details.old-boards').count()) === 1)

    // Nothing of the sheet is left
    const sheet = await page.evaluate(() => {
      const hasSheet = (el) => [...el.classList].some((c) => c === 'sheet' || c.startsWith('sheet-'))
      const rules = []
      for (const s of document.styleSheets) for (const r of s.cssRules) if (/(^|[^\w-])\.sheet(?![\w])/.test(r.cssText.split('{')[0])) rules.push(r.cssText.slice(0, 40))
      return { elements: [...document.querySelectorAll('*')].filter(hasSheet).length, rules }
    })
    expect(tag, 'there is no .sheet anywhere: no element and no style rule', sheet.elements === 0 && sheet.rules.length === 0, sheet)
    expect(tag, 'the tree screen keeps its one lantern target', (await page.locator('.tree-view .lantern-target').count()) === 1)

    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()

    // More leaves than the tree can hold: the list below opens boards with one press
    {
      const crowd = await newPage(browser, size, [crowdTree])
      await openTree(crowd.page)
      const more = crowd.page.locator('.overflow .leaf-tag')
      const n = await more.count()
      expect(tag, 'a crowded tree lists its extra leaves below', n >= 1, n)
      await crowd.page.screenshot({ path: `${out}/${tag}-tree-crowded.png` })
      const name = ((await more.first().textContent()) ?? '').trim()
      if (size.hasTouch) await more.first().tap()
      else await more.first().click()
      await crowd.page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
      const title = await crowd.page.evaluate(() => document.querySelector('.board [data-task]')?.getAttribute('aria-label') ?? document.querySelector('.board [data-task]')?.textContent ?? '')
      expect(tag, 'one press on a tag in the list opens that leaf\'s board', name.length > 0 && title.includes(name.replace(/\d+ of \d+$/, '').trim()), { name, title })
      await crowd.page.screenshot({ path: `${out}/${tag}-tree-crowded-board.png` })
      expect(tag, 'no page errors with a crowded tree', crowd.errors.length === 0, crowd.errors)
      await crowd.context.close()
    }
  }
}

module.exports = { treeSection }
