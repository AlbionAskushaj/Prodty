/**
 * The neighbours in the camp, at one size or both. Finishing something brings its animal in with a tag; the tag opens
 * and closes without touching the tree behind it; whoever is still to come waits while a tree is open, and nobody comes
 * twice; three at once take turns with their tags; and every animal can be pressed with one, two and six trees.
 * usage: node neighbours.cjs <screenshot folder> [wide|phone]
 */
const { chromium } = require('playwright')
const { pressSign } = require('./press.cjs')
const out = process.argv[2]
const SIZES = { wide: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
const TREES = [['School', 'rust'], ['Home', 'moss'], ['Music', 'gold'], ['Work', 'teal'], ['Health', 'rose'], ['Reading', 'violet']]
// One errand for each of the twelve.
const ERRANDS = {
  owl: 'Dentist', raccoon: 'Do the laundry', mouse: 'Buy groceries', bear: 'Go to the gym', goose: 'Practise guitar', mole: 'History exam',
  badger: 'Tax form', rabbit: 'Pack for the camping trip', squirrel: 'Send the invitations', otter: 'Clean the bathroom', magpie: 'Pay the rent', hedgehog: 'Water the plants',
}

let failures = 0
const expect = (ok, what) => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
}

function camp(trees, done, open = []) {
  const old = '2026-11-01T12:00:00.000Z'
  const task = (title, i, extra) => ({ id: `${extra.status}${i}`, treeId: `t${title === ERRANDS.hedgehog ? 0 : i % trees}`, title, createdAt: old, ...extra })
  return {
    phase: 'ready', wizardName: 'Bill', embers: done.length * 10, pending: null, soundOn: false,
    // The tree's own name speaks only when an errand's words say nothing, so the first is called something plain.
    trees: TREES.slice(0, trees).map(([name, color], i) => ({ id: `t${i}`, name: i ? name : 'Odds', color, createdAt: old })),
    tasks: [
      ...done.map((animal, i) => task(ERRANDS[animal], i, { status: 'done', closedAt: `2026-12-${String(i + 3).padStart(2, '0')}T12:00:00.000Z` })),
      ...open.map((animal, i) => task(ERRANDS[animal], i, { status: 'open' })),
    ],
  }
}

async function run(size) {
  const browser = await chromium.launch()
  const phone = size === 'phone'
  async function openCamp(state) {
    const context = await browser.newContext({ viewport: SIZES[size], hasTouch: phone, isMobile: phone, timezoneId: 'America/New_York' })
    const page = await context.newPage()
    page.on('pageerror', (e) => expect(false, `${size}: no error in the page (${e})`))
    await page.addInitScript((s) => localStorage.setItem('prodty.state.v1', JSON.stringify(s)), state)
    await page.goto(process.env.PRODTY_URL || 'http://localhost:4173/')
    await page.locator('.scene.camp').waitFor()
    await page.waitForTimeout(700)
    return page
  }
  const press = async (page, selector) => {
    const box = await page.locator(selector).first().boundingBox()
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
    await page.waitForTimeout(120)
  }
  const say = async (page, text) => {
    await page.locator('textarea:enabled').fill(text)
    await page.keyboard.press('Enter')
  }
  const count = (page, selector) => page.locator(selector).count()
  const waitFor = (page, selector, timeout = 8000) => page.locator(selector).first().waitFor({ state: 'attached', timeout }).then(() => true, () => false)

  async function arrival() {
    const page = await openCamp(camp(6, ['mouse'], ['owl']))
    expect((await count(page, '.v-neighbour')) === 1 && (await count(page, '.v-hop, .v-tag')) === 0, `${size}: opening the app replays no arrival`)
    await say(page, 'finished Dentist')
    expect(await waitFor(page, '[data-animal="owl"] .v-hop'), `${size}: finishing "Dentist" brings the owl hopping in`)
    const tag = await page.locator('.v-tag').innerText().catch(() => '')
    expect(/Dentist/.test(tag) && /\d+ [A-Z][a-z]+/.test(tag), `${size}: its tag says what and when`)
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${out}/neighbours-${size}-arrival.png` })
    await press(page, '.v-tag')
    expect((await count(page, '.v-tag')) === 0 && (await count(page, '.tree-view')) === 0, `${size}: pressing a new arrival's tag closes it and opens no tree`)
    for (const how of ['tag', 'Escape']) {
      await press(page, '[data-animal="owl"]')
      expect((await count(page, '.v-tag')) === 1, `${size}: pressing the owl opens its tag`)
      if (how === 'tag') await press(page, '.v-tag')
      else await page.keyboard.press('Escape')
      await page.waitForTimeout(80)
      expect((await count(page, '.v-tag')) === 0 && (await count(page, '.tree-view')) === 0, `${size}: ${how} closes it and opens no tree`)
    }
    await page.context().close()
  }

  async function halfway() {
    const page = await openCamp(camp(6, ['mouse'], ['owl', 'raccoon', 'bear']))
    await pressSign(page)
    await page.locator('.tree-view').waitFor()
    for (const animal of ['owl', 'raccoon', 'bear']) {
      const before = await page.locator('.ember-count').textContent()
      await say(page, `finished ${ERRANDS[animal]}`)
      await page.waitForFunction((n) => document.querySelector('.ember-count')?.textContent !== n, before, { timeout: 8000 })
    }
    const back = () => page.getByRole('button', { name: /back/i }).first().click()
    await back()
    await waitFor(page, '.v-hop')
    // Straight into a tree again, with the others still to come.
    await pressSign(page)
    await page.locator('.tree-view').waitFor()
    await page.waitForTimeout(400)
    await back()
    await waitFor(page, '.v-hop')
    await page.waitForTimeout(2600)
    const hopped = await page.locator('.v-hop').evaluateAll((all) => all.map((e) => e.closest('[data-animal]').dataset.animal))
    expect(!hopped.includes('owl') && hopped.includes('raccoon') && hopped.includes('bear'), `${size}: opening a tree halfway keeps the rest waiting, and nobody comes twice (came after: ${hopped})`)
    await pressSign(page)
    await page.locator('.tree-view').waitFor()
    await back()
    await page.waitForTimeout(1200)
    expect((await count(page, '.v-hop')) === 0 && (await count(page, '.v-neighbour')) === 4, `${size}: once all have come, coming back replays none`)
    await page.context().close()
  }

  /** Three at once: tags take turns, one at a time on a phone, up to three on a wide screen, and never on each other or Taper. */
  async function turns() {
    const three = ['owl', 'raccoon', 'magpie']
    const page = await openCamp(camp(6, ['mouse'], three))
    await pressSign(page)
    await page.locator('.tree-view').waitFor()
    for (const animal of three) {
      const before = await page.locator('.ember-count').textContent()
      await say(page, `finished ${ERRANDS[animal]}`)
      await page.waitForFunction((n) => document.querySelector('.ember-count')?.textContent !== n, before, { timeout: 8000 })
    }
    await page.getByRole('button', { name: /back/i }).first().click()
    await waitFor(page, '.v-tag')
    const seen = new Set()
    let [most, clashes] = [0, 0]
    for (const end = Date.now() + 16000; Date.now() < end; ) {
      const now = await page.evaluate(() => {
        const tags = [...document.querySelectorAll('.v-tag')].map((e) => ({ words: e.innerText, r: e.getBoundingClientRect() }))
        const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3
        return { words: tags.map((t) => t.words), clash: tags.some((a, i) => tags.some((b, j) => i < j && hit(a.r, b.r))) }
      })
      now.words.forEach((w) => seen.add(w))
      most = Math.max(most, now.words.length)
      if (now.clash) clashes++
      if (seen.size === three.length && !now.words.length) break
      await page.waitForTimeout(100)
    }
    expect(seen.size === three.length, `${size}: each of three arrivals gets to show its tag (${seen.size})`)
    expect(most <= (phone ? 1 : 3) && !clashes, `${size}: ${phone ? 'one tag at a time' : 'no more than three tags'}, never on each other (most ${most}, clashes ${clashes})`)
    expect((await count(page, '.v-tag')) === 0, `${size}: and then the tags are gone`)
    await page.context().close()
  }

  async function pressing(trees) {
    const page = await openCamp(camp(trees, Object.keys(ERRANDS)))
    const missed = []
    for (const animal of Object.keys(ERRANDS)) {
      await press(page, `[data-animal="${animal}"]`).catch(() => undefined)
      const opened = await page.locator(`[data-animal="${animal}"][aria-expanded="true"]`).count()
      if (!opened) missed.push(animal)
      if (await count(page, '.tree-view')) {
        await page.getByRole('button', { name: /back/i }).first().click()
        await page.locator('.scene.camp').waitFor()
        await page.waitForTimeout(500)
      }
      await page.keyboard.press('Escape')
    }
    await page.screenshot({ path: `${out}/neighbours-${size}-${trees}.png` })
    expect(missed.length === 0, `${size}: with ${trees} tree${trees > 1 ? 's' : ''} every animal can be pressed${missed.length ? ` (not ${missed.join(', ')})` : ''}`)
    await page.context().close()
  }

  await Promise.all([arrival(), halfway(), turns(), pressing(1), pressing(2), pressing(6)])
  await browser.close()
}

;(async () => {
  for (const size of process.argv[3] ? [process.argv[3]] : ['wide', 'phone']) await run(size)
  console.log(failures ? `${failures} expectation(s) failed` : 'all expectations passed')
  process.exit(failures ? 1 : 0)
})().catch((e) => {
  console.error('FAIL', e)
  process.exit(1)
})
