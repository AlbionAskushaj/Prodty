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

/** Eleven more let-go leaves, so twelve are closed with Old essay. Once per tab. */
function manyClosed() {
  if (sessionStorage.getItem('board-check-many')) return
  sessionStorage.setItem('board-check-many', '1')
  const state = JSON.parse(localStorage.getItem('prodty.state.v1'))
  const names = ['Alpha', 'Bravo', 'Camel', 'Delta', 'Eagle', 'Fable', 'Grove', 'Heron', 'Ivory', 'Joust', 'Kites']
  names.forEach((n, i) => state.tasks.push({ id: `c${i}`, treeId: 'tree-school', title: `Let go ${n}`, createdAt: new Date(Date.now() - 90000000).toISOString(), status: 'dropped', closedAt: new Date(Date.now() - (i + 2) * 3600000).toISOString() }))
  localStorage.setItem('prodty.state.v1', JSON.stringify(state))
}

/** Six leaves on the tree, finished (D) and open (O) in the order given, so blossoms sit beside tags. */
const mixedTree = (pattern) =>
  new Function(`
    if (sessionStorage.getItem('board-check-mixed')) return
    sessionStorage.setItem('board-check-mixed', '1')
    const state = JSON.parse(localStorage.getItem('prodty.state.v1'))
    const base = Date.now() - 80000000
    state.tasks = [...${JSON.stringify(pattern)}].map((c, i) => {
      const done = c === 'D'
      return { id: 'm' + i, treeId: 'tree-school', title: (done ? 'Done ' : 'Open ') + i, createdAt: new Date(base + i * 1000).toISOString(), status: done ? 'done' : 'open', ...(done ? { closedAt: new Date(Date.now() - 600000).toISOString() } : {}) }
    })
    localStorage.setItem('prodty.state.v1', JSON.stringify(state))
  `)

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

    /** With the list open: the scene keeps below the header and the back arrow, his line and the input stay seen, no sideways scroll. */
    const layout = async (pg, label) => {
      const m = await pg.evaluate(() => {
        const rect = (sel) => {
          const el = document.querySelector(sel)
          const r = el && el.getBoundingClientRect()
          return r && { x: r.x, y: r.y, w: r.width, h: r.height }
        }
        return { header: rect('.tree-header'), arrow: rect('.tree-header .icon-button'), scene: rect('.tree-view .scene'), line: rect('.dialogue'), input: rect('.input-bar'), sideways: document.documentElement.scrollWidth > innerWidth }
      })
      // The round paper reaches 1% above the scene's own box.
      const top = m.scene.y - m.scene.h * 0.01
      expect(tag, `${label}: the scene's top is at or below the header's bottom and the back arrow's bottom`, top >= m.header.y + m.header.h - 1 && top >= m.arrow.y + m.arrow.h - 1, { top, header: m.header, arrow: m.arrow })
      const seen = (r) => !!r && r.y >= 0 && r.y + r.h <= hgt && r.x >= 0 && r.x + r.w <= w
      expect(tag, `${label}: his line and the input stay on the screen`, seen(m.line) && seen(m.input), { line: m.line, input: m.input })
      expect(tag, `${label}: the page does not scroll sideways`, !m.sideways)
      return m
    }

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
    await layout(page, 'list open with 2 entries')
    await page.screenshot({ path: `${out}/${tag}-tree-old-boards.png` })

    // The mark that shows the list opens, and the app's focus ring
    const chevron = async () => details.evaluate((el) => {
      const c = el.querySelector('summary .old-chevron')
      if (!c) return null
      const r = c.getBoundingClientRect()
      return { transform: getComputedStyle(c).transform, w: r.width, h: r.height }
    })
    const open = await chevron()
    await tap(details.locator('summary'))
    await page.waitForTimeout(400)
    const shut = await chevron()
    expect(tag, 'the summary has a small mark whose turn differs between open and closed', !!open && !!shut && open.w > 0 && shut.w > 0 && open.transform !== shut.transform, { open, shut })
    await tap(details.locator('summary'))
    await page.waitForTimeout(300)
    let focused = false
    for (let i = 0; i < 40 && !focused; i++) {
      await page.keyboard.press('Tab')
      focused = await page.evaluate(() => document.activeElement?.matches('details.old-boards > summary'))
    }
    const ring = await page.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.color = 'var(--rust)'
      document.body.append(probe)
      const rust = getComputedStyle(probe).color
      probe.remove()
      const cs = getComputedStyle(document.activeElement)
      return { rust, style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor }
    })
    expect(tag, 'tabbed to, the summary shows the app\'s rust focus outline', focused && ring.style === 'solid' && ring.width === '2px' && ring.color === ring.rust, ring)
    await page.keyboard.press('Escape')
    await page.evaluate(() => document.activeElement?.blur())
    await page.waitForTimeout(150)
    if (!(await details.evaluate((el) => el.open))) await tap(details.locator('summary'))

    // The let-go mark in the list, to compare with the board's leaf button.
    const fallMark = await page.evaluate(() => document.querySelector('details.old-boards .old-mark svg')?.innerHTML ?? null)
    // An old leaf opens its board, still editable
    await tap(old)
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
    await page.waitForTimeout(500)
    const word = await page.evaluate(() => {
      const el = document.querySelector('[data-task="t3"]')
      return el && (el.getAttribute('aria-label') || el.textContent)
    })
    expect(tag, 'pressing "Old essay" opens its board, whose leaf button reads Let go', /Let go/.test(word ?? ''), word)
    if (size.hasTouch) {
      const mark = await page.evaluate(() => document.querySelector('.board-round[data-task="t3"] svg')?.innerHTML ?? null)
      expect(tag, 'on a phone a let-go leaf\'s round button shows the falling leaf, not a tick', !!fallMark && mark === fallMark, { mark, fallMark })
    }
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

    // Twelve closed leaves: the list scrolls inside its own region and the tree keeps its place
    {
      const many = await newPage(browser, size, [manyClosed])
      await openTree(many.page)
      const list = many.page.locator('details.old-boards')
      if (size.hasTouch) await list.locator('summary').tap()
      else await list.locator('summary').click()
      await many.page.waitForTimeout(400)
      const count = await list.locator('button').count()
      expect(tag, 'twelve closed leaves are all listed', count === 12, count)
      await layout(many.page, 'list open with 12 entries')
      await many.page.screenshot({ path: `${out}/${tag}-tree-old-boards-many.png` })
      const lastEntry = list.locator('button').last()
      await lastEntry.scrollIntoViewIfNeeded()
      await many.page.waitForTimeout(200)
      const lb = await lastEntry.boundingBox()
      const onTop = await lastEntry.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return !!hit && el.contains(hit)
      })
      expect(tag, 'the last entry can be scrolled into view, whole and uncovered', !!lb && lb.y >= 0 && lb.y + lb.height <= hgt && onTop, { lb, onTop })
      const lastName = ((await lastEntry.textContent()) ?? '').trim()
      if (size.hasTouch) await many.page.touchscreen.tap(lb.x + lb.width / 2, lb.y + lb.height / 2)
      else await many.page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2)
      await many.page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 })
      const named = await many.page.evaluate(() => document.querySelector('.board-leaf button')?.dataset.task)
      const state = await many.page.evaluate(() => JSON.parse(localStorage.getItem('prodty.state.v1')).tasks.find((t) => t.boardId && document.querySelector(`[data-task="${t.id}"]`))?.title)
      expect(tag, 'pressing the last entry opens its board', state === lastName, { lastName, state, named })
      expect(tag, 'no page errors with twelve closed leaves', many.errors.length === 0, many.errors)
      await many.context.close()
    }

    // Blossoms beside tags: a real press at each centre opens that leaf's own board
    for (const pattern of ['ODODOD', 'DODODO', 'DDDOOO']) {
      const mix = await newPage(browser, size, [mixedTree(pattern)])
      const pg = mix.page
      await openTree(pg)
      const targets = await pg.evaluate(() =>
        [...document.querySelectorAll('.tree-item[data-task]')].map((item) => {
          const aim = item.querySelector('.leaf-tag') ?? item.querySelector('img.blossom')
          const r = aim.getBoundingClientRect()
          return { id: item.dataset.task, kind: item.querySelector('.leaf-tag') ? 'tag' : 'blossom', x: r.x + r.width / 2, y: r.y + r.height / 2 }
        }),
      )
      expect(tag, `the ${pattern} tree shows three tags and three blossoms`, targets.filter((t) => t.kind === 'tag').length === 3 && targets.filter((t) => t.kind === 'blossom').length === 3, targets)
      for (const t of targets) {
        if (size.hasTouch) await pg.touchscreen.tap(t.x, t.y)
        else await pg.mouse.click(t.x, t.y)
        const opened = await pg.waitForSelector('.board[data-ready="true"]', { timeout: 3000 }).then(() => pg.evaluate(() => document.querySelector('.board-leaf button')?.dataset.task), () => null)
        expect(tag, `${pattern}: a real press at the centre of ${t.kind} ${t.id} opens that leaf's board`, opened === t.id, { opened, wanted: t.id })
        if (opened) {
          await pg.getByRole('button', { name: /^Back to/ }).click()
          await pg.waitForSelector('.tree-view')
          await pg.waitForTimeout(400)
        }
      }
      await pg.screenshot({ path: `${out}/${tag}-tree-mixed-${pattern}.png` })
      expect(tag, `no page errors on the ${pattern} tree`, mix.errors.length === 0, mix.errors)
      await mix.context.close()
    }
  }
}

module.exports = { treeSection }
