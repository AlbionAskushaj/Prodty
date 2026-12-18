// The board's `taper` section: Taper stands on the board, speaks on a paper scrap, takes the ember there,
// and has a slim line to talk to him, at wide-screen and phone size. Kept beside board.cjs, which passes
// in its own helpers.

const FINISHED_LINES = ['Well done. The ember liked that one.', 'There it goes. One less thing to carry, and a little more light.', 'Finished. The tree is glad of it, and so am I.']
const NOTICE_MS = 4000

/**
 * A simulated Claude, as capture.cjs makes one. Asking for an orchard gets a question with two choices;
 * anything else adds a task to the School tree. A short wait, so his thinking can be seen.
 */
function fakeClaude() {
  const json = async (turns) => {
    const said = String(turns[turns.length - 1].content).split('The person says:').pop()
    await new Promise((r) => setTimeout(r, 600))
    if (/orchard/i.test(said)) {
      return { speech: 'An orchard of your own. Shall I plant a Garden tree for it?', ask_plant: ['Garden'], add: [{ title: 'Plant the orchard', tree: 'Garden' }] }
    }
    return { speech: 'Noted. Buying chalk is on the School tree now.', add: [{ title: 'Buy chalk', tree: 'School' }] }
  }
  window.claude = { use: async (n) => (n === 'sample' ? Object.assign(async () => ({ text: '' }), { json }) : null) }
}

function taperSection(h) {
  const { newPage, openTree, openLeaf, camera, still, touch, expect, out, savedState, emptySpot, tapAt, dragBy, chooseTool, press, openFan, closeFan, rectOf, worldThings, pointOn, pasteTools } = h

  const overlap = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  /** How far apart two boxes are on the screen: 0 when they touch or overlap. */
  const gap = (a, b) => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)))
  const him = (page) => rectOf(page, '.board-world .taper-sprite')
  /** The things on the board, as boxes on the screen. */
  const thingRects = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('.board-world > [data-thing]')].map((el) => {
        const r = el.getBoundingClientRect()
        return { id: el.dataset.thing, x: r.x, y: r.y, w: r.width, h: r.height }
      }),
    )
  /** Which things his scrap lies over. */
  const under = async (page, box) => (box ? (await thingRects(page)).filter((t) => overlap(box, t)).map((t) => t.id) : ['no scrap'])
  /** What he stands on: the person's things under him, and the controls over him. */
  const standsOn = (page) =>
    page.evaluate(() => {
      const me = document.querySelector('.board-world .taper-sprite')?.getBoundingClientRect()
      if (!me) return { things: ['no Taper'], controls: [] }
      const meets = (r) => r.width > 0 && me.left < r.right - 0.5 && r.left < me.right - 0.5 && me.top < r.bottom - 0.5 && r.top < me.bottom - 0.5
      const things = [...document.querySelectorAll('.board-world > .thing:is(.card, .writing, .checklist, .picture, .link, .timer)')]
        .filter((el) => meets((el.querySelector(':scope > .thing-body') ?? el).getBoundingClientRect()))
        .map((el) => el.dataset.thing.slice(0, 8))
      const controls = [...document.querySelectorAll('.board-top > *, .board-tools, .board-minimap, .board-bottom > *, .taper-line')]
        .filter((el) => meets(el.getBoundingClientRect()))
        .map((el) => el.className)
      return { things, controls }
    })
  const lineField = (page) => page.locator('.taper-line textarea')
  const lineValue = (page) => lineField(page).inputValue()
  /** What the scrap shows, and where. */
  const scrap = (page) =>
    page.evaluate(() => {
      const el = document.querySelector('.taper-scrap')
      if (!el) return null
      const r = el.getBoundingClientRect()
      const words = el.querySelector('.taper-words')
      return {
        inWorld: !!el.closest('.board-world'),
        fixed: el.classList.contains('fixed'),
        thinking: !!el.querySelector('.thinking'),
        words: words ? words.textContent : null,
        unseen: el.querySelector('.unseen')?.textContent ?? null,
        notice: el.querySelector('.board-notice')?.textContent ?? null,
        choices: [...el.querySelectorAll('.taper-choices button')].map((b) => b.textContent.trim()),
        status: [...el.querySelectorAll('[role="status"]')].length,
        x: r.x, y: r.y, w: r.width, h: r.height,
      }
    })
  /** Waits until the scrap shows his whole reply, with nothing left to type. */
  const wholeReply = (page, ms = 8000) =>
    page
      .waitForFunction(() => {
        const el = document.querySelector('.taper-scrap')
        const words = el?.querySelector('.taper-words')
        return !!words && !el.querySelector('.thinking') && el.querySelector('.unseen')?.textContent === '' && words.textContent.trim().length > 0
      }, null, { timeout: ms })
      .then(() => true, () => false)
  const send = async (page, size, text) => {
    const field = lineField(page)
    if (size.hasTouch) await field.tap()
    else await field.click()
    await field.fill(text)
    await field.press('Enter')
  }
  const tap = async (page, size, locator) => {
    if (size.hasTouch) await locator.tap()
    else await locator.click()
  }

  return async function run(browser, size) {
    const { tag } = size
    const { width: w, height: hgt } = size.viewport
    const wide = !size.hasTouch
    const { context, page, errors, foreign } = await newPage(browser, size, [pasteTools])
    const cdp = size.hasTouch ? await context.newCDPSession(page) : null
    const onScreen = (r) => !!r && r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= hgt
    const offScreen = (r) => !!r && (r.x + r.w <= 0 || r.y + r.h <= 0 || r.x >= w || r.y >= hgt)
    const grid = []
    for (let y = 0.2; y < 0.86; y += 0.07) for (let x = 0.12; x < 0.92; x += 0.07) grid.push([Math.round(w * x), Math.round(hgt * y)])
    /** Moves the paper by screen pixels, a drag at a time, from empty paper. */
    const pan = async (dx, dy = 0) => {
      const step = wide ? 600 : 300
      const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / step)
      for (let i = 0; i < n; i++) {
        const from = await emptySpot(page, grid)
        if (!from) throw new Error('no empty paper to drag')
        await dragBy(page, size, cdp, from, dx / n, dy / n)
      }
      await still(page)
    }

    await openTree(page)
    await openLeaf(page, 'Study for the quiz')
    await page.waitForTimeout(400)

    // He stands on the board
    const first = await him(page)
    expect(tag, 'he stands wholly inside the first view of a seeded board', onScreen(first), first)
    const cam0 = await camera(page)
    expect(tag, 'he is 200 world px tall', !!first && Math.abs(first.h / cam0.z - 200) < 1.5, { h: first?.h, z: cam0.z })
    const targets = await page.evaluate(() => ({
      all: document.querySelectorAll('.app .lantern-target').length,
      his: !!document.querySelector('.board-world .taper .lantern-target'),
    }))
    expect(tag, 'the one lantern target in the app is his, on the board', targets.all === 1 && targets.his, targets)
    const lantern = await page.evaluate(() => {
      const s = document.querySelector('.taper-sprite').getBoundingClientRect()
      const t = document.querySelector('.taper .lantern-target').getBoundingClientRect()
      return { left: (t.x - s.x) / s.width, top: (t.y - s.y) / s.height }
    })
    expect(tag, 'the lantern target sits at 60% across and 17% down his sprite', Math.abs(lantern.left - 0.6) < 0.01 && Math.abs(lantern.top - 0.17) < 0.01, lantern)
    const layers = await page.evaluate(() => {
      const world = document.querySelector('.board-world')
      const kids = [...world.children]
      const pools = world.querySelector('.taper-pools')
      const body = world.querySelector('.taper')
      const s = body.querySelector('.taper-sprite').getBoundingClientRect()
      const hit = document.elementFromPoint(s.x + s.width / 2, s.y + s.height * 0.6)
      return {
        pools: kids.indexOf(pools),
        edge: kids.findIndex((k) => k.matches('.board-edge')),
        firstThing: kids.findIndex((k) => k.matches('[data-thing]')),
        z: Number(getComputedStyle(body).zIndex),
        bodyPresses: getComputedStyle(body).pointerEvents,
        poolsPress: getComputedStyle(pools).pointerEvents,
        caught: !!hit?.closest('.taper, .taper-pools'),
        radii: [...pools.children].map((c) => c.getBoundingClientRect().width / 2),
      }
    })
    expect(tag, 'the pools of light lie over the map and under the things', layers.pools > layers.edge && layers.pools < layers.firstThing, layers)
    expect(tag, 'he stands above every thing, even one being carried', layers.z > 2, layers.z)
    expect(tag, 'he and his light never catch a press', layers.bodyPresses === 'none' && layers.poolsPress === 'none' && !layers.caught, layers)
    expect(tag, 'his two pools of light have radii 150 and 240', layers.radii.length === 2 && [150, 240].every((r, i) => Math.abs([...layers.radii].sort((a, b) => a - b)[i] / cam0.z - r) < 1.5), layers.radii)

    // His line
    const field = lineField(page)
    const said = { placeholder: await field.getAttribute('placeholder'), label: await field.getAttribute('aria-label') }
    expect(tag, 'his line reads "Tell Bill…", and is named so', said.placeholder === 'Tell Bill…' && said.label === 'Tell Bill…', said)
    const lineFont = await field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    expect(tag, 'his line is at least 16 px, so a phone does not zoom', lineFont >= 16, lineFont)
    const line = await rectOf(page, '.taper-line')
    if (wide) {
      const others = { tools: await rectOf(page, '.board-tools'), map: await rectOf(page, '.board-minimap'), zoom: await rectOf(page, '.board-bottom') }
      expect(tag, 'his line sits at the bottom centre, at most 520 px wide', !!line && line.w <= 520 && Math.abs(line.x + line.w / 2 - w / 2) < 2 && hgt - (line.y + line.h) <= 30, line)
      expect(tag, 'his line meets neither the tool column, the small map nor the zoom buttons', !Object.values(others).some((r) => overlap(r, line)), { line, others })
    } else {
      const round = await page.evaluate(() => [...document.querySelectorAll('.board-bottom > *, .board-fan > button')].map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }))
      const lowest = Math.min(line.y, ...round.map((r) => r.y))
      expect(tag, 'his line sits bottom left of the two round buttons', !!line && line.x >= 12 && round.every((r) => line.x + line.w <= r.x - 4), { line, round })
      expect(tag, 'his line and the round buttons cover no more than 64 px at the bottom', hgt - lowest <= 64, { lowest, h: hgt })
    }

    // Typing in his line never works the board's keys
    const things0 = await worldThings(page)
    const card = things0[0]
    await tapAt(page, size, await pointOn(page, card.id))
    const picked0 = await page.evaluate(() => [...document.querySelectorAll('.thing.selected')].map((el) => el.dataset.thing))
    await tap(page, size, field)
    await page.keyboard.type('Back to it')
    for (const key of ['Backspace', 'ArrowLeft', 'Delete', 'ArrowUp', 'Escape']) await page.keyboard.press(key)
    await page.waitForTimeout(200)
    const after = await worldThings(page)
    const picked1 = await page.evaluate(() => [...document.querySelectorAll('.thing.selected')].map((el) => el.dataset.thing))
    const moved = after.find((t) => t.id === card.id)
    expect(tag, 'Delete, Backspace, the arrows and Escape in his line leave the board alone', after.length === things0.length && !!moved && moved.x === card.x && moved.y === card.y && picked0.length === 1 && picked1.join() === picked0.join(), { before: card, after: moved, picked0, picked1 })
    expect(tag, 'and they work on his words', (await lineValue(page)) === 'Back to ', await lineValue(page))
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(150)
    const undone = await lineValue(page)
    const afterUndo = await worldThings(page)
    expect(tag, 'Ctrl+Z in his line undoes his line, not the board', undone !== 'Back to ' && afterUndo.length === things0.length, { undone, things: afterUndo.length })
    await field.fill('')
    await tapAt(page, size, await emptySpot(page, grid))

    // Talking to him: the stand-in answers on the scrap beside him
    await send(page, size, 'hello')
    expect(tag, 'Enter sends and empties the line', (await lineValue(page)) === '')
    const replied = await wholeReply(page)
    const said1 = await scrap(page)
    const zoom1 = (await camera(page)).z
    expect(tag, 'the scrap ends up showing his whole reply', replied && !!said1?.words, said1)
    expect(tag, 'his words are a status for a screen reader', !!said1 && said1.status >= 1, said1)
    if (zoom1 < 0.5) {
      // Too small to read on the paper: the words show above his line until the paper is nearer.
      const line1 = await rectOf(page, '.taper-line')
      expect(tag, 'zoomed out under 0.5 the scrap shows above his line', !!said1 && said1.fixed && said1.y + said1.h <= line1.y + 1, { scrap: said1, zoom: zoom1 })
      // Nearer by about a third, about his middle, so he stays on the screen.
      const b = await him(page)
      const at = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
      if (wide) {
        await page.mouse.move(at.x, at.y)
        await page.keyboard.down('Control')
        await page.mouse.wheel(0, -120)
        await page.keyboard.up('Control')
      } else {
        await touch(cdp, 'touchStart', [[at.x, at.y - 40], [at.x, at.y + 40]])
        for (let i = 1; i <= 8; i++) {
          await touch(cdp, 'touchMove', [[at.x, at.y - 40 - i * 1.7], [at.x, at.y + 40 + i * 1.7]])
          await page.waitForTimeout(16)
        }
        await touch(cdp, 'touchEnd', [])
      }
      await still(page)
      await page.waitForTimeout(200)
    }
    const said1b = await scrap(page)
    const by = await him(page)
    expect(tag, 'at 0.5 or nearer it lies on the paper beside him', (await camera(page)).z >= 0.5 && !!said1b && said1b.inWorld && gap(said1b, by) < 40, { scrap: said1b, him: by, z: (await camera(page)).z })
    const covered1 = await under(page, said1b)
    expect(tag, 'in the opening view his scrap lies over none of the person\'s things', covered1.length === 0, { covered: covered1, scrap: said1b })
    await page.screenshot({ path: `${out}/${tag}-taper.png` })

    // He follows what is added far away
    await page.keyboard.press('Escape')
    await tapAt(page, size, await emptySpot(page, grid))
    await pan(-3000)
    const spot = await emptySpot(page, grid.filter(([x]) => x > w * 0.4))
    if (wide) {
      await chooseTool(page, size, 'Card')
      await tapAt(page, size, spot)
    } else await chooseTool(page, size, 'Card')
    const fresh = await page.evaluate(() => document.querySelector('.thing.editing')?.dataset.thing ?? null)
    let near = null
    const t0 = Date.now()
    while (Date.now() - t0 < 1500) {
      const c = await rectOf(page, `[data-thing="${fresh}"]`)
      const b = await him(page)
      if (c && b && gap(c, b) <= 400) { near = { gap: gap(c, b), ms: Date.now() - t0 }; break }
      await page.waitForTimeout(80)
    }
    expect(tag, 'after a card is added 3000 px away, within 1.5 s he stands within 400 px of it', !!fresh && !!near, { fresh, near, him: await him(page), card: await rectOf(page, `[data-thing="${fresh}"]`) })
    await page.waitForTimeout(800)
    const followed = await standsOn(page)
    expect(tag, 'where he follows to he stands on no thing and under no control', followed.things.length === 0 && followed.controls.length === 0, followed)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)

    // Off screen, his words show above his line, and pressing them flies to him
    await pan(3000)
    expect(tag, 'he can be left off screen', offScreen(await him(page)), await him(page))
    await send(page, size, 'hello again')
    await wholeReply(page)
    const said2 = await scrap(page)
    const line2 = await rectOf(page, '.taper-line')
    expect(tag, 'with him off screen the scrap shows just above his line, at a fixed size', !!said2 && !said2.inWorld && said2.fixed && said2.y + said2.h <= line2.y + 1 && line2.y - (said2.y + said2.h) < 80, { scrap: said2, line: line2 })
    if (!wide) await page.screenshot({ path: `${out}/${tag}-taper-offscreen.png` })
    await tap(page, size, page.locator('.taper-scrap .taper-go'))
    await still(page)
    await page.waitForTimeout(200)
    expect(tag, 'pressing the scrap brings him inside the view', onScreen(await him(page)), await him(page))

    // Pasting with the caret in his line
    await tap(page, size, field)
    const count = async (sel) => page.locator(sel).count()
    const pictures0 = await count('.board-world > .thing.picture')
    const pic = await page.evaluate(() => window.__paste({ files: [{ w: 600, h: 400, name: 'p.png', type: 'image/png', hue: 50 }] }))
    await page.waitForTimeout(900)
    const pr = await page.evaluate(() => { const els = [...document.querySelectorAll('.board-world > .thing.picture')]; const r = els[els.length - 1]?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height } })
    expect(tag, 'a picture pasted with the caret in his line lands on the board, in view', pic.prevented && (await count('.board-world > .thing.picture')) === pictures0 + 1 && onScreen(pr), { pic, pr })
    await tap(page, size, field)
    const links0 = await count('.board-world > .thing.link')
    const link = await page.evaluate(() => window.__paste({ text: 'https://example.com/chapter-three' }))
    await page.waitForTimeout(500)
    expect(tag, 'a lone link pasted into his line goes to the board', link.prevented && (await count('.board-world > .thing.link')) === links0 + 1, link)
    expect(tag, 'and nothing is put in his line', (await lineValue(page)) === '', await lineValue(page))
    await tap(page, size, field)
    const all0 = await count('.board-world > [data-thing]')
    const words = await page.evaluate(() => window.__paste({ text: 'two eggs and a lemon' }))
    await page.waitForTimeout(300)
    expect(tag, 'pasted words are left to his line, and nothing lands on the board', !words.prevented && words.target === 'TEXTAREA' && (await count('.board-world > [data-thing]')) === all0, words)
    await page.keyboard.press('Escape')
    await tapAt(page, size, await emptySpot(page, grid))

    // Done: he comes into view, the ember flies from the leaf's button to his lantern, then the blossom.
    // He is put just off the nearer side, with what he stood beside still in view.
    const before = await him(page)
    await pan(before.x + before.w / 2 < w / 2 ? -(before.x + before.w + 4) : w - before.x + 4)
    expect(tag, 'before Done he is off screen', offScreen(await him(page)), await him(page))
    const embers0 = (await savedState(page)).embers
    await tap(page, size, page.locator('[data-task="t1"]'))
    await page.waitForTimeout(250)
    await page.evaluate(() => {
      window.__mutations = 0
      const watch = new MutationObserver((list) => { window.__mutations += list.length })
      for (const el of document.querySelectorAll('.board-world > [data-thing]')) watch.observe(el, { attributes: true, childList: true, subtree: true, characterData: true })
      window.__watch = watch
    })
    const watched = await page.locator('.board-world > [data-thing]').count()
    await tap(page, size, page.getByRole('button', { name: 'Done', exact: true }))
    const flew = await page.waitForSelector('.flying-ember', { timeout: 3000 }).then(() => true, () => false)
    const flight = await page.evaluate(() => {
      const ember = document.querySelector('.flying-ember')
      const frames = ember?.getAnimations()[0]?.effect.getKeyframes() ?? []
      const end = frames[frames.length - 1]?.transform?.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/)
      const app = document.querySelector('.app').getBoundingClientRect()
      const t = document.querySelector('.taper .lantern-target').getBoundingClientRect()
      const words = document.querySelector('.taper-scrap .taper-words')?.textContent ?? ''
      window.__watch.disconnect()
      return { end: end ? { x: +end[1] + app.x, y: +end[2] + app.y } : null, lantern: { x: t.x, y: t.y }, words, mutations: window.__mutations }
    })
    const came = await him(page)
    expect(tag, 'Done brings him into view before the ember flies', flew && onScreen(came), { flew, him: came })
    expect(tag, 'a .flying-ember flies to his lantern on the board', !!flight.end && Math.hypot(flight.end.x - flight.lantern.x, flight.end.y - flight.lantern.y) < 3, flight)
    expect(tag, 'his glide redraws none of the things on the paper', watched > 0 && flight.mutations === 0, { watched, mutations: flight.mutations })
    expect(tag, 'while it flies he has not yet said the task is finished', !FINISHED_LINES.some((l) => flight.words.includes(l)), flight.words)
    const landed = await page.waitForFunction(() => !document.querySelector('.flying-ember'), null, { timeout: 4000 }).then(() => true, () => false)
    await wholeReply(page, 5000)
    const end = await page.evaluate(() => {
      const el = document.querySelector('[data-task="t1"]')
      return { blossom: !!el.querySelector('img[src*="blossom"]'), name: el.getAttribute('aria-label') || el.textContent.trim(), board: !!document.querySelector('.board[data-ready="true"]'), words: document.querySelector('.taper-scrap .taper-words')?.textContent ?? '' }
    })
    const s1 = await savedState(page)
    expect(tag, 'once it lands he says it is finished', landed && FINISHED_LINES.some((l) => end.words.includes(l)), end.words)
    expect(tag, 'the embers rise by 10', s1.embers === embers0 + 10, { before: embers0, after: s1.embers })
    expect(tag, 'the board is still showing', end.board)
    expect(tag, 'the leaf button shows the blossom and reads Finished', end.blossom && /Finished/.test(end.name), end)
    const doneOn = await standsOn(page)
    expect(tag, 'where Done brings him he stands on no thing and under no control', doneOn.things.length === 0 && doneOn.controls.length === 0, doneOn)
    await page.screenshot({ path: `${out}/${tag}-taper-done.png` })
    // The selection bar keeps off his line, even for a card taller than the screen with its foot near the bottom
    await chooseTool(page, size, 'Card')
    if (wide) await tapAt(page, size, await emptySpot(page, grid))
    await page.keyboard.insertText(Array.from({ length: 80 }, (_, i) => `line ${i + 1}`).join('\n'))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    const tall = await page.evaluate(() => document.querySelector('.thing.selected')?.dataset.thing ?? null)
    const tr = await rectOf(page, `[data-thing="${tall}"]`)
    if (tr) {
      const dy = hgt - 30 - (tr.y + tr.h)
      if (wide) {
        const side = await emptySpot(page, grid.filter(([x]) => x < tr.x - 30 || x > tr.x + tr.w + 30))
        if (side) await dragBy(page, size, cdp, side, 0, dy)
      } else {
        // Two fingers always move the paper, even on the card: a few strokes up the screen.
        let left = dy
        while (Math.abs(left) > 1) {
          const by = Math.max(-560, Math.min(560, left))
          const x = w / 2, y0 = by < 0 ? hgt * 0.8 : hgt * 0.15
          await touch(cdp, 'touchStart', [[x - 40, y0], [x + 40, y0]])
          for (let i = 1; i <= 12; i++) {
            await touch(cdp, 'touchMove', [[x - 40, y0 + (by * i) / 12], [x + 40, y0 + (by * i) / 12]])
            await page.waitForTimeout(16)
          }
          await page.waitForTimeout(140)
          await touch(cdp, 'touchEnd', [])
          await page.waitForTimeout(200)
          left -= by
        }
      }
      await still(page)
    }
    const tr2 = await rectOf(page, `[data-thing="${tall}"]`)
    const stillPicked = await page.evaluate((id) => !!document.querySelector(`[data-thing="${id}"].selected`), tall)
    if (!stillPicked) await tapAt(page, size, await pointOn(page, tall))
    await page.waitForTimeout(300)
    const bar = await rectOf(page, '.board-bar')
    const line3 = await rectOf(page, '.taper-line')
    expect(tag, 'the selection bar never lands on his line', !!tall && !!bar && !!line3 && !overlap(bar, line3) && tr2.y < 0 && tr2.y + tr2.h > hgt - 60, { tall: tr2, bar, line: line3 })
    // It falls, so the fallen tray has something in it.
    await press(page, size, 'Remove')

    if (!wide) {
      // The tool fan and the fallen tray stay wholly pressable with his line there
      await openFan(page, size)
      const fan = await page.evaluate(() => [...document.querySelectorAll('.board-fan-list button')].map((b) => {
        const r = b.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return { name: b.textContent.trim(), ok: !!hit && b.contains(hit) }
      }))
      expect(tag, 'every button in the open fan can be pressed with his line there', fan.length >= 10 && fan.every((b) => b.ok), fan.filter((b) => !b.ok))
      await page.getByRole('button', { name: /^Fallen things/ }).tap()
      await page.waitForTimeout(300)
      const tray = await page.evaluate(() => [...document.querySelectorAll('.board-tray button')].map((b) => {
        const r = b.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return { name: b.textContent.trim() || b.getAttribute('aria-label'), ok: !!hit && b.contains(hit) }
      }))
      expect(tag, 'every button in the fallen tray can be pressed with his line there', tray.length >= 2 && tray.every((b) => b.ok), tray)
      await page.getByRole('button', { name: 'Put the tray away' }).tap()
      await closeFan(page, size)
    } else {
      // A smaller wide screen: the line shrinks rather than meet the controls
      await page.setViewportSize({ width: 800, height: 600 })
      await page.waitForTimeout(500)
      const small = { line: await rectOf(page, '.taper-line'), tools: await rectOf(page, '.board-tools'), map: await rectOf(page, '.board-minimap'), zoom: await rectOf(page, '.board-bottom') }
      expect(tag, 'at 800x600 his line meets neither the tool column, the small map nor the zoom buttons', !!small.line && !overlap(small.line, small.tools) && !overlap(small.line, small.map) && !overlap(small.line, small.zoom), small)
      await page.setViewportSize({ width: w, height: hgt })
      await page.waitForTimeout(500)
    }

    await page.getByRole('button', { name: /^Back to/ }).click()
    await page.waitForTimeout(500)
    const hud = await page.evaluate(() => document.querySelector('.ember-count')?.textContent ?? null)
    expect(tag, 'back at the tree the count the person sees has risen by 10', hud === String(embers0 + 10), { hud, before: embers0 })
    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()

    // Done, then Back while he is still walking over: the leaf is finished all the same, and its ember lands
    {
      const { context, page, errors } = await newPage(browser, size)
      const cdp2 = size.hasTouch ? await context.newCDPSession(page) : null
      await openTree(page)
      await openLeaf(page, 'Email the registrar')
      const start = await him(page)
      // Off the nearer side, so pressing Done sends him walking.
      const dx = start.x + start.w / 2 < w / 2 ? -(start.x + start.w + 4) : w - start.x + 4
      const step = wide ? 600 : 300
      const n = Math.ceil(Math.abs(dx) / step)
      for (let i = 0; i < n; i++) {
        const from = await emptySpot(page, grid)
        if (!from) throw new Error('no empty paper to drag')
        await dragBy(page, size, cdp2, from, dx / n, 0)
      }
      await still(page)
      const away = offScreen(await him(page))
      const embers0 = (await savedState(page)).embers
      await tap(page, size, page.locator('[data-task="t2"]'))
      await page.waitForTimeout(250)
      await tap(page, size, page.getByRole('button', { name: 'Done', exact: true }))
      await page.waitForTimeout(100)
      await tap(page, size, page.getByRole('button', { name: /^Back to School/ }))
      const flew = await page.waitForSelector('.flying-ember', { timeout: 3000 }).then(() => true, () => false)
      const landed = flew && (await page.waitForFunction(() => !document.querySelector('.flying-ember'), null, { timeout: 4000 }).then(() => true, () => false))
      await page.waitForTimeout(300)
      const s = await savedState(page)
      const t2 = s.tasks.find((t) => t.id === 't2')
      expect(tag, 'Done then Back within 300 ms: the leaf is finished', away && t2.status === 'done', { away, status: t2.status })
      expect(tag, 'Done then Back within 300 ms: the ember flies and lands, and the embers rise by 10', landed && s.embers === embers0 + 10, { flew, landed, before: embers0, after: s.embers })
      expect(tag, 'Done then Back: no page errors', errors.length === 0, errors)
      await context.close()
    }

    // A simulated Claude: thinking, a reply that adds a task, and choices on the scrap
    {
      const { context, page, errors } = await newPage(browser, size, [fakeClaude, pasteTools])
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      await page.waitForTimeout(400)
      await send(page, size, 'I need to buy chalk')
      await page.waitForTimeout(150)
      const busy = await scrap(page)
      const held = await lineField(page).evaluate((el) => el.readOnly || el.disabled)
      expect(tag, 'while he thinks the scrap shows . . . and his line waits', !!busy && busy.thinking && held, { busy, held })
      await wholeReply(page)
      const state = await savedState(page)
      const open = await page.evaluate(() => !!document.querySelector('.board[data-ready="true"]'))
      expect(tag, 'a reply that adds a task leaves the board open', open && state.tasks.some((t) => t.title === 'Buy chalk'), { open, tasks: state.tasks.map((t) => t.title) })
      await page.waitForTimeout(300)
      const plainSaid = await scrap(page)
      const coveredPlain = await under(page, plainSaid)
      expect(tag, 'in the opening view his plain words lie over none of the person\'s things', coveredPlain.length === 0, { covered: coveredPlain, scrap: plainSaid })

      await send(page, size, 'and an orchard')
      await wholeReply(page)
      await page.waitForTimeout(300)
      const asked = await scrap(page)
      expect(tag, 'his choices show as pills on the scrap', !!asked && asked.choices.join('|') === 'Yes, plant|Keep them together', asked)
      const coveredAsk = await under(page, asked)
      expect(tag, 'in the opening view his choices lie over none of the person\'s things', coveredAsk.length === 0, { covered: coveredAsk, scrap: asked })
      if (wide) await page.screenshot({ path: `${out}/${tag}-taper-choices.png` })
      await page.waitForTimeout(9000)
      expect(tag, 'with choices the scrap stays past its fading time', ((await scrap(page))?.choices.length ?? 0) === 2)
      await page.evaluate(() => window.__paste({ selector: 'body', files: [{ content: 'not a picture', name: 'note.txt', type: 'text/plain' }] }))
      await page.waitForTimeout(200)
      const noticed = await scrap(page)
      expect(tag, 'a passing notice shows on his scrap, as a status', !!noticed && !!noticed.notice && noticed.choices.length === 0, noticed)
      await page.waitForTimeout(NOTICE_MS + 600)
      const back = await scrap(page)
      expect(tag, 'when the notice has passed his unanswered choices come back', !!back && !back.notice && back.choices.length === 2, back)
      await tap(page, size, page.getByRole('button', { name: 'Keep them together' }))
      await page.waitForTimeout(150)
      const answered = await scrap(page)
      expect(tag, 'a choice is sent to him', !!answered && answered.choices.length === 0 && (answered.thinking || answered.words !== asked.words), answered)
      await wholeReply(page)

      // A reply that lands while a notice shows waits for it, then shows
      await send(page, size, 'one more thing to buy')
      await page.waitForTimeout(100)
      await page.evaluate(() => window.__paste({ selector: 'body', files: [{ content: 'not a picture', name: 'note.txt', type: 'text/plain' }] }))
      await page.waitForTimeout(1500)
      const during = await scrap(page)
      const answeredNow = !(await lineField(page).evaluate((el) => el.readOnly))
      expect(tag, 'his reply lands while the notice still shows', !!during && !!during.notice && answeredNow, { during, answeredNow })
      await page.waitForTimeout(NOTICE_MS)
      const afterNotice = await scrap(page)
      expect(tag, 'once the notice has passed, the reply that came during it shows', !!afterNotice && !afterNotice.notice && /Buying chalk/.test(afterNotice.words ?? ''), afterNotice)
      expect(tag, 'no page errors with Claude', errors.length === 0, errors)
      await context.close()
    }

    // Reduced motion: he jumps, and the scrap appears without fading in
    {
      const { context, page, errors } = await newPage(browser, size)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const rmCdp = size.hasTouch ? await context.newCDPSession(page) : null
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      await page.waitForTimeout(400)
      const from = await emptySpot(page, grid)
      for (let i = 0; i < (wide ? 5 : 10); i++) await dragBy(page, size, rmCdp, from, wide ? -600 : -300, 0)
      await still(page)
      await chooseTool(page, size, 'Card')
      if (wide) await tapAt(page, size, await emptySpot(page, grid))
      await page.waitForTimeout(50)
      const id = await page.evaluate(() => document.querySelector('.thing.editing')?.dataset.thing ?? null)
      const c = await rectOf(page, `[data-thing="${id}"]`)
      const b = await him(page)
      expect(tag, 'with reduced motion he is beside a new card at once', !!c && !!b && gap(c, b) <= 400, { card: c, him: b })
      await page.keyboard.press('Escape')
      await send(page, size, 'hello')
      await page.waitForSelector('.taper-scrap', { timeout: 3000 })
      const moving = await page.evaluate(() => document.querySelector('.taper-scrap').getAnimations().length)
      expect(tag, 'with reduced motion the scrap appears without an animation', moving === 0, moving)
      expect(tag, 'no page errors with reduced motion', errors.length === 0, errors)
      await context.close()
    }
  }
}

module.exports = { taperSection }
