/**
 * The strange nights in the camp, at one size or both: nothing of them on a clear night, the shadow when it is asked for
 * in the address (leaving no trace), a real visitor's night by the calendar with his one line said once, the mist still
 * standing after a visit to a tree, and all of it still with reduced motion.
 * usage: node night.cjs <screenshot folder> [wide|phone]
 */
const { chromium } = require('playwright')
const { pressSign } = require('./press.cjs')
const out = process.argv[2]
const base = process.env.PRODTY_URL || 'http://localhost:4173/'
const SIZES = { wide: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
const CUP = 'That cup is spoken for'
const old = '2026-11-01T12:00:00.000Z'
const STATE = {
  phase: 'ready', wizardName: 'Bill', embers: 200, pending: null, soundOn: false,
  trees: [['School', 'rust'], ['Home', 'moss'], ['Music', 'gold']].map(([name, color], i) => ({ id: `t${i}`, name, color, createdAt: old })),
  tasks: [0, 1, 2].map((i) => ({ id: `o${i}`, treeId: `t${i}`, title: `Thing ${i}`, createdAt: old, status: 'open' })),
}
const WOKEN = [{ at: old, type: 'wizard_woken' }, { at: '2026-12-29T20:00:00.000Z', type: 'task_done' }]

let failures = 0
const expect = (ok, what) => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
}

async function run(size) {
  const browser = await chromium.launch()
  async function camp(address, { evening, still, state = STATE } = {}) {
    const phone = size === 'phone'
    const context = await browser.newContext({ viewport: SIZES[size], hasTouch: phone, isMobile: phone, timezoneId: 'America/New_York', reducedMotion: still ? 'reduce' : 'no-preference' })
    const page = await context.newPage()
    page.pictures = []
    page.on('response', (r) => r.url().includes('art/night/') && page.pictures.push(r.status()))
    page.on('pageerror', (e) => expect(false, `${size}: no error in the page (${e})`))
    if (evening) await page.clock.install({ time: new Date(evening) })
    await page.addInitScript(([s, log]) => {
      if (localStorage.getItem('prodty.state.v1')) return
      localStorage.setItem('prodty.state.v1', JSON.stringify(s))
      localStorage.setItem('prodty.log.v1', JSON.stringify(log))
    }, [state, WOKEN])
    await page.goto(base + address)
    await page.locator('.scene.camp').waitFor()
    return page
  }
  const says = (page, words) => page.waitForFunction((w) => document.body.innerText.includes(w), words, { timeout: 9000 }).then(() => true, () => false)
  const trace = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('prodty.log.v1')).filter((e) => e.type === 'cup_set_out').length)
  const shade = (page) => page.locator('.n-night').evaluate((e) => Number(getComputedStyle(e).opacity))

  await Promise.all([
    (async () => {
      const page = await camp('?night=clear')
      await page.waitForTimeout(1500)
      expect((await page.locator('.n-night').count()) === 0 && page.pictures.length === 0, `${size}: a clear night has no mist and asks for none of its pictures`)
    })(),
    (async () => {
      const page = await camp('#visitor')
      expect(await says(page, CUP), `${size}: #visitor shows the visitor's night, and he sets out the cup`)
      await page.waitForTimeout(9000)
      expect(page.pictures.length > 4 && page.pictures.every((s) => s === 200), `${size}: every picture of the night is found (${page.pictures.join()})`)
      expect((await trace(page)) === 0, `${size}: a night that was asked for leaves no trace`)
      const before = await shade(page)
      await pressSign(page, 0)
      await page.locator('.tree-view').waitFor()
      await page.getByRole('button', { name: /back/i }).first().click()
      await page.locator('.n-night').waitFor()
      const after = await shade(page)
      expect(before > 0.9 && after >= before - 0.02, `${size}: the mist still stands after a visit to a tree (${before}, then ${after})`)
      await page.waitForTimeout(4500)
      await page.screenshot({ path: `${out}/${size}-night-visitor.png` })
    })(),
    (async () => {
      // 30 December 2026 is a visitor's night by the calendar.
      const page = await camp('', { evening: '2026-12-30T21:00:00-05:00' })
      expect(await says(page, CUP), `${size}: on a real visitor's night he says his line`)
      expect((await trace(page)) === 1, `${size}: and it is remembered`)
      await page.reload()
      expect((await says(page, 'none of them are in a hurry')) && (await page.locator('.n-visitor').count()) === 1, `${size}: opened again that evening, the visitor is there and he says nothing of it`)
    })(),
    (async () => {
      const page = await camp('', { evening: '2026-12-30T21:00:00-05:00', state: { ...STATE, trees: [], tasks: [] } })
      expect((await says(page, 'What is on your mind?')) && (await trace(page)) === 0, `${size}: with nothing planted, what to do comes before the cup`)
    })(),
    (async () => {
      const page = await camp('?night=shadow', { still: true })
      await page.locator('.n-night').waitFor()
      await page.waitForTimeout(800)
      const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.effect.target.closest('.n-night')).length)
      expect((await shade(page)) === 1 && moving === 0, `${size}: with reduced motion the shadow is there at once and still`)
      await page.screenshot({ path: `${out}/${size}-night-still.png` })
    })(),
  ])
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
