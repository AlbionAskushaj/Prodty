// The board's `map` section: finding your way (the toggle, the small map, area names) and Tidy, at
// wide-screen and phone size. Kept beside board.cjs, which passes in its own helpers.

const TIDYABLE = '.board-world > .thing:is(.card, .writing, .checklist, .picture, .link, .timer)'
const NOTICE_GOOD = /^[^!]*$/

function mapSection(h) {
  const { newPage, openTree, openLeaf, camera, still, touch, expect, out, worldThings, pointOn, emptySpot, tapAt, dragBy, chooseTool, press, openFan, closeFan, rectOf, handleAt, pngBytes, underControls } = h

  /** Where each tidyable thing is on the screen, as the person sees it (turned things as turned). */
  const seen = (page) =>
    page.evaluate((sel) =>
      [...document.querySelectorAll(sel)].map((el) => {
        const r = el.querySelector(':scope > .thing-body').getBoundingClientRect()
        return { id: el.dataset.thing, kind: [...el.classList][1], x: r.x, y: r.y, w: r.width, h: r.height }
      }), TIDYABLE)
  const overlaps = (things, ids = null) => {
    const list = ids ? things.filter((t) => ids.includes(t.id)) : things
    const pairs = []
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]
        // Half a pixel of give: edges sit on fractions of a pixel once the paper is zoomed.
        if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) pairs.push([a.id.slice(0, 6), b.id.slice(0, 6)])
      }
    }
    return pairs
  }
  const noticeText = (page) => page.evaluate(() => document.querySelector('.board-notice')?.textContent ?? null)
  const selectedIds = (page) => page.evaluate(() => [...document.querySelectorAll('.board-world > .thing.selected')].map((el) => el.dataset.thing).sort())
  /** The toggle's words: what pressing it does next. */
  const toggleName = (page, size) =>
    size.hasTouch
      ? page.locator('.board-bottom .board-round').getAttribute('aria-label')
      : page.locator('.board-bottom .pill:not(.board-zoom)').innerText()
  const centreOf = (cam, w, hgt) => ({ x: (w / 2 - cam.tx) / cam.z, y: (hgt / 2 - cam.ty) / cam.z })
  const near = (a, b, d = 1) => Math.abs(a - b) <= d
  const sameWorld = (a, b) => a.length === b.length && a.every((t, i) => t.id === b[i].id && near(t.x, b[i].x, 0.01) && near(t.y, b[i].y, 0.01) && near(t.scale, b[i].scale, 0.0001) && near(t.turn, b[i].turn, 0.05))
  const byId = (things) => [...things].sort((a, b) => a.id.localeCompare(b.id))

  async function pinch(page, cdp, centre, from, to) {
    const at = (gap) => [[centre.x - gap / 2, centre.y], [centre.x + gap / 2, centre.y]]
    await touch(cdp, 'touchStart', at(from))
    for (let i = 1; i <= 10; i++) {
      await touch(cdp, 'touchMove', at(from + ((to - from) * i) / 10))
      await page.waitForTimeout(16)
    }
    await touch(cdp, 'touchEnd', [])
    await page.waitForTimeout(300)
  }

  return async function run(browser, size) {
    const { tag } = size
    const { width: w, height: hgt } = size.viewport
    const wide = !size.hasTouch
    let context, page, errors, foreign, cdp
    /** A fresh tab with a fresh camp, the leaf's board open. */
    const fresh = async () => {
      ;({ context, page, errors, foreign } = await newPage(browser, size))
      cdp = size.hasTouch ? await context.newCDPSession(page) : null
      await openTree(page)
      await openLeaf(page, 'Study for the quiz')
      await page.waitForTimeout(400)
    }
    const grid = []
    for (let y = 0.15; y < 0.9; y += 0.05) for (let x = 0.08; x < 0.94; x += 0.05) grid.push([Math.round(w * x), Math.round(hgt * y)])

    await fresh()
    const home0 = await camera(page)

    // ---- The toggle always says what pressing it does next ----
    {
      expect(tag, 'at the notes the toggle offers the whole sheet', (await toggleName(page, size)) === 'See it all', await toggleName(page, size))
      await press(page, size, 'See it all')
      await still(page)
      expect(tag, 'zoomed right out it offers the way back', (await toggleName(page, size)) === 'Back to my notes', await toggleName(page, size))
      const far = await camera(page)

      // Zoomed in by hand it offers the whole sheet again.
      if (wide) {
        await page.mouse.move(w / 2, hgt / 2)
        await page.keyboard.down('Control')
        await page.mouse.wheel(0, -500)
        await page.keyboard.up('Control')
      } else await pinch(page, cdp, { x: w / 2, y: hgt / 2 }, 40, 180)
      await still(page)
      const zoomed = await camera(page)
      expect(tag, 'zooming by hand moved the zoom', zoomed.z > far.z * 1.3, { far: far.z, zoomed: zoomed.z })
      expect(tag, 'zoomed in by hand the toggle offers the whole sheet', (await toggleName(page, size)) === 'See it all', await toggleName(page, size))

      // A glide cut short by the hand leaves the toggle true to where the paper is.
      const toggle = wide ? page.locator('.board-bottom .pill:not(.board-zoom)') : page.locator('.board-bottom .board-round')
      // The spot is found first, so the hand is on the paper while the glide has just begun.
      const spot = await emptySpot(page, grid)
      await toggle.evaluate((el) => el.click())
      await page.waitForTimeout(60)
      if (spot) await dragBy(page, size, cdp, spot, -60, -40, { steps: 6 })
      await still(page)
      const cut = await camera(page)
      const label = await toggleName(page, size)
      expect(tag, 'a glide was cut short, between where it began and where it was going', cut.z < zoomed.z && cut.z > far.z * 1.02, { zoomed: zoomed.z, cut: cut.z, far: far.z })
      expect(tag, 'after a cut-short glide the toggle offers the whole sheet', label === 'See it all', label)
      await press(page, size, 'See it all')
      await still(page)
      expect(tag, 'and pressing it shows the whole sheet, then offers the way back', (await toggleName(page, size)) === 'Back to my notes' && (await camera(page)).z < cut.z, { z: (await camera(page)).z })

      // Panning by hand while zoomed out does not change what it offers.
      const spot2 = await emptySpot(page, grid)
      if (spot2) await dragBy(page, size, cdp, spot2, 30, 20, { steps: 6 })
      await still(page)
      expect(tag, 'panning the whole sheet keeps offering the way back', (await toggleName(page, size)) === 'Back to my notes', await toggleName(page, size))
      await press(page, size, 'Back to my notes')
      await still(page)
      const back = await camera(page)
      expect(tag, 'Back to my notes returns to the notes', near(back.tx, home0.tx, 2) && near(back.ty, home0.ty, 2) && near(back.z, home0.z, 0.001), { back: back.raw, home: home0.raw })
      expect(tag, 'and the toggle offers the whole sheet again', (await toggleName(page, size)) === 'See it all')
    }

    // ---- The small map: wide screens only ----
    if (!wide) {
      expect(tag, 'a phone has no small map', (await page.locator('.board-minimap').count()) === 0)
    } else {
      const frame = await rectOf(page, '.board-minimap-frame')
      const zoomButtons = await rectOf(page, '.board-bottom')
      expect(tag, 'the small map is 180 by 140', !!frame && Math.round(frame.w) === 180 && Math.round(frame.h) === 140, frame)
      expect(tag, 'it stands above the zoom buttons at the bottom right', !!frame && !!zoomButtons && frame.y + frame.h <= zoomButtons.y && Math.abs(frame.x + frame.w - (zoomButtons.x + zoomButtons.w)) <= 2 && frame.x + frame.w <= w, { frame, zoomButtons })
      const marks = await page.evaluate(() => {
        const c = document.querySelector('.board-minimap canvas')
        const g = c.getContext('2d')
        const d = g.getImageData(0, 0, c.width, c.height).data
        const colours = new Set()
        for (let i = 0; i < d.length; i += 16) colours.add(`${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3]}`)
        return colours.size
      })
      expect(tag, 'it draws the sheet and its marks', marks >= 3, marks)

      // The view's rectangle: where the screen is on the sheet.
      const viewRect = await rectOf(page, '.board-minimap-view')
      expect(tag, 'the view\'s rectangle lies on the map', !!viewRect && viewRect.x >= frame.x - 1 && viewRect.y >= frame.y - 1 && viewRect.x + viewRect.w <= frame.x + frame.w + 1 && viewRect.y + viewRect.h <= frame.y + frame.h + 1, { viewRect, frame })

      // Pressing the far corner moves the view toward it.
      const before = await camera(page)
      const c0 = centreOf(before, w, hgt)
      await page.mouse.click(frame.x + frame.w - 7, frame.y + frame.h - 7)
      await still(page)
      const after = await camera(page)
      const c1 = centreOf(after, w, hgt)
      expect(tag, 'pressing the far corner moves the view toward it', c1.x > c0.x + 200 && c1.y > c0.y + 200, { c0, c1 })
      expect(tag, 'without changing the zoom', near(after.z, before.z, 0.0001), { before: before.z, after: after.z })
      const moved = await rectOf(page, '.board-minimap-view')
      expect(tag, 'and the rectangle follows to that corner', !!moved && !!viewRect && moved.x + moved.w / 2 > viewRect.x + viewRect.w / 2 + 20 && moved.y + moved.h / 2 > viewRect.y + viewRect.h / 2 + 10, { viewRect, moved })

      // Dragging on it moves the view all the way, not in jumps at the end.
      await page.mouse.move(frame.x + frame.w - 7, frame.y + frame.h - 7)
      await page.mouse.down()
      await page.mouse.move(frame.x + 90, frame.y + 70, { steps: 8 })
      const mid = centreOf(await camera(page), w, hgt)
      await page.mouse.move(frame.x + 8, frame.y + 8, { steps: 8 })
      await page.mouse.up()
      await still(page)
      const end = centreOf(await camera(page), w, hgt)
      expect(tag, 'dragging on the map moves the view as it goes', mid.x < c1.x - 100 && mid.x > end.x + 100 && mid.y < c1.y - 100 && mid.y > end.y + 100, { c1, mid, end })
      const endRect = await rectOf(page, '.board-minimap-view')
      expect(tag, 'the view reached the sheet\'s far corner, never past it', !!endRect && endRect.x + endRect.w / 2 < frame.x + 40, endRect)

      // Dragging the map must not move things on the paper or pick anything out.
      expect(tag, 'nothing is picked out by working the map', (await selectedIds(page)).length === 0)

      // The compass flies back to the notes.
      const compass = page.getByRole('button', { name: 'Compass: fly to my notes' })
      expect(tag, 'the compass stands in the map\'s corner', (await compass.count()) === 1 && (await rectOf(page, '.board-minimap-compass')).x > frame.x + frame.w - 40)
      await compass.click()
      await still(page)
      const home = await camera(page)
      expect(tag, 'the compass returns to the notes', near(home.tx, home0.tx, 2) && near(home.ty, home0.ty, 2) && near(home.z, home0.z, 0.001), { home: home.raw, was: home0.raw })
      expect(tag, 'there are no area names yet, so no list', (await page.locator('.board-minimap-areas').count()) === 0)
    }

    // ---- A realistic heap ----
    const newCards = []
    const idsNow = async () => new Set((await worldThings(page)).map((t) => t.id))
    let heapAt = 0
    /** Makes one thing, and on a wide screen drags it onto the heap (a click on a thing picks it, so it cannot be placed on one). */
    async function add(tool, type, onto = null) {
      const was = await idsNow()
      await chooseTool(page, size, tool)
      if (wide) await tapAt(page, size, await emptySpot(page, grid))
      for (const line of type ?? []) {
        if (line === '\n') await page.keyboard.press('Enter')
        else await page.keyboard.type(line, { delay: 5 })
      }
      if (type) await page.keyboard.press('Escape')
      await page.waitForTimeout(150)
      const id = [...(await idsNow())].find((x) => !was.has(x))
      if (wide && id) {
        const r = await rectOf(page, `[data-thing="${id}"]`)
        const on = await pointOn(page, id)
        // A spot given as a function is read after typing, since keeping the card clear of the controls may have moved the camera.
        const to = (typeof onto === 'function' ? await onto() : onto) ?? { x: w * 0.5 + heapAt * 36, y: hgt * 0.36 + heapAt * 30 }
        if (on && r) await dragBy(page, size, cdp, on, to.x - (r.x + r.w / 2), to.y - (r.y + r.h / 2), { steps: 12 })
        await page.keyboard.press('Escape')
        heapAt++
      }
      return id
    }
    {
      const a = await add('Card', ['Chapter one notes, to read twice'])
      const b = await add('Card', ['Ask the professor about chapter three'])
      const list = await add('Checklist', ['Before the quiz', '\n', 'Re-read chapter 3', '\n', 'Do the practice sheet', '\n', 'Sleep'])
      const picker = page.waitForEvent('filechooser', { timeout: 4000 })
      if (size.hasTouch) {
        await page.getByRole('button', { name: 'Add something' }).tap()
        await page.waitForTimeout(250)
        await page.getByRole('button', { name: 'Picture', exact: true }).tap()
      } else await page.getByRole('button', { name: 'Picture', exact: true }).click()
      const was = await idsNow()
      await (await picker).setFiles({ name: 'diagram.png', mimeType: 'image/png', buffer: await pngBytes(page, { w: 900, h: 600 }) })
      await page.waitForTimeout(900)
      const pic = [...(await idsNow())].find((x) => !was.has(x))
      const kettle = await add('Timer', null)
      const c = await add('Card', ['Quiz is on Thursday'])
      newCards.push(a, b, list, pic, kettle, c)
      expect(tag, 'a heap of cards, a checklist, a picture and a kettle was made', newCards.every(Boolean), newCards)

      // One of them turned: picked out afresh, so the tap does not start editing it.
      await page.keyboard.press('Escape')
      await page.waitForTimeout(100)
      await tapAt(page, size, await pointOn(page, c))
      const turn = await handleAt(page, 'turn')
      if (turn) await dragBy(page, size, cdp, turn, 70, 10, { steps: 8 })
      await page.keyboard.press('Escape')
      await page.waitForTimeout(150)
      const turned = (await worldThings(page)).find((t) => t.id === c)
      expect(tag, 'one card is turned', !!turned && Math.abs(turned.turn) > 5, turned)
      // Away from any selection, so the picture shows as it will.
      const away = await emptySpot(page, grid)
      if (away) await tapAt(page, size, away)
    }

    const heap = byId(await worldThings(page))
    const seenBefore = await seen(page)
    const heapPairs = overlaps(seenBefore)
    expect(tag, 'the heap overlaps before it is tidied', heapPairs.length >= 3, heapPairs.length)
    await page.screenshot({ path: `${out}/${tag}-before-tidy.png` })

    // ---- Tidy up: only when asked ----
    {
      const still0 = byId(await worldThings(page))
      await page.waitForTimeout(800)
      expect(tag, 'nothing was tidied on its own', sameWorld(still0, byId(await worldThings(page))))

      const tools = await rectOf(page, '.board-tools')
      if (wide) expect(tag, 'the tool column still fits the screen with Tidy up in it', !!tools && tools.y >= 0 && tools.y + tools.h <= hgt, tools)
      await openFan(page, size)
      if (!wide) {
        const fan = await page.evaluate(() => [...document.querySelectorAll('.board-fan-list .pill')].map((el) => el.textContent.trim().split(/\s+/)[0]))
        expect(tag, 'Tidy up is in the fan with Undo, Redo and Fallen above the tools', fan.includes('Tidy'), fan)
      }
      await press(page, size, 'Tidy up')
      await still(page)
      await page.waitForTimeout(300)
      const afterRects = await seen(page)
      const afterOverlaps = overlaps(afterRects)
      expect(tag, 'after Tidy up no two things overlap', afterOverlaps.length === 0, afterOverlaps)
      const afterWorld = byId(await worldThings(page))
      const kept = afterWorld.every((t) => {
        const was = heap.find((x) => x.id === t.id)
        return !was || (near(t.scale, was.scale, 0.0001) && near(t.turn, was.turn, 0.05) && near(t.w, was.w, 0.01))
      })
      expect(tag, 'tidying never changes a thing\'s turn, scale or width', kept)
      const inView = afterRects.filter((r) => newCards.includes(r.id)).every((r) => r.x >= -1 && r.y >= -1 && r.x + r.w <= w + 1 && r.y + r.h <= hgt + 1)
      expect(tag, 'the view shows all of what was tidied', inView, afterRects.filter((r) => newCards.includes(r.id)))
      const note = await noticeText(page)
      expect(tag, 'a plain line says it was tidied and that undo returns it', !!note && /tidied/i.test(note) && /undo/i.test(note) && NOTICE_GOOD.test(note), note)
      await page.screenshot({ path: `${out}/${tag}-tidied.png` })
      const tidiedUnder = await underControls(page, newCards)
      expect(tag, 'what was tidied is framed clear of the controls', tidiedUnder.length === 0, tidiedUnder)
      const taperOn = await page.evaluate(() => {
        const me = document.querySelector('.board-world .taper-sprite')?.getBoundingClientRect()
        const meets = (r) => !!me && r.width > 0 && me.left < r.right - 0.5 && r.left < me.right - 0.5 && me.top < r.bottom - 0.5 && r.top < me.bottom - 0.5
        return {
          things: [...document.querySelectorAll('.board-world > .thing:is(.card, .writing, .checklist, .picture, .link, .timer)')].filter((el) => meets((el.querySelector(':scope > .thing-body') ?? el).getBoundingClientRect())).map((el) => el.dataset.thing.slice(0, 8)),
          controls: [...document.querySelectorAll('.board-top > *, .board-tools, .board-minimap, .board-bottom > *, .taper-line')].filter((el) => meets(el.getBoundingClientRect())).map((el) => el.className),
        }
      })
      expect(tag, 'after Tidy up Taper stands on no thing and under no control', taperOn.things.length === 0 && taperOn.controls.length === 0, taperOn)

      // One undo puts every thing back exactly where it was.
      await openFan(page, size)
      await press(page, size, 'Undo')
      await closeFan(page, size)
      await page.waitForTimeout(300)
      const undone = byId(await worldThings(page))
      const mine = (list) => list.filter((t) => heap.some((x) => x.id === t.id))
      expect(tag, 'one undo returns every thing to its exact place', sameWorld(mine(undone), mine(heap)) && mine(undone).length === heap.length, { heap: heap.length, undone: mine(undone).length })

      // Redo does it again; the disabled button waits when there is nothing to do.
      await openFan(page, size)
      await press(page, size, 'Redo')
      await closeFan(page, size)
      await page.waitForTimeout(300)
      expect(tag, 'redo tidies again', overlaps(await seen(page)).length === 0)
      if (wide) await page.screenshot({ path: `${out}/wide-map.png` })
      await openFan(page, size)
      await press(page, size, 'Undo')
      await closeFan(page, size)
      await page.waitForTimeout(300)
    }

    // ---- Tidy on a selection ----
    {
      const mine = byId(await worldThings(page))
      let chosen = []
      if (wide) {
        await page.keyboard.press('Control+a')
        await page.waitForTimeout(250)
        chosen = await selectedIds(page)
      } else {
        // The ones lying on top first, since a heap hides the rest.
        let more = false
        for (const id of [...newCards].reverse()) {
          const on = await pointOn(page, id)
          if (!on) continue
          // Select more stays on once pressed; pressing it again would turn it off.
          if (chosen.length > 0 && !more) { await press(page, size, 'Select more'); more = true }
          await tapAt(page, size, on)
          chosen = await selectedIds(page)
          if (chosen.length >= 3) break
        }
      }
      expect(tag, 'two or more things are picked out', chosen.length >= 2, chosen)
      const bar = await rectOf(page, '.board-bar')
      const tidyButton = await rectOf(page, '.board-bar button[aria-label="Tidy"]')
      expect(tag, 'the bar offers Tidy', !!tidyButton)
      expect(tag, 'the bar stays on the screen with Tidy in it', !!bar && bar.x >= 0 && bar.y >= 0 && bar.x + bar.w <= w && bar.y + bar.h <= hgt && !!tidyButton && tidyButton.x + tidyButton.w <= bar.x + bar.w + 0.5, { bar, tidyButton })
      if (!wide) {
        const buttons = await page.evaluate(() => [...document.querySelectorAll('.board-bar button')].map((el) => { const r = el.getBoundingClientRect(); return { name: el.getAttribute('aria-label') || el.textContent.trim(), w: r.width, h: r.height } }))
        const inBar = buttons.every((b) => b.h >= 36 && b.w >= 36) && buttons.filter((b) => !['Plain', 'Gold', 'Rust', 'Moss'].includes(b.name)).every((b) => b.w >= 40)
        expect(tag, 'on a phone every bar button is at least 36 px tall and wide, the words 40', inBar, buttons)
        await page.screenshot({ path: `${out}/${tag}-tidy-bar.png` })
      }
      await press(page, size, 'Tidy')
      await still(page)
      await page.waitForTimeout(300)
      const rects = await seen(page)
      const together = overlaps(rects, chosen)
      expect(tag, 'after Tidy none of what was picked out overlaps', together.length === 0, together)
      const nowWorld = byId(await worldThings(page))
      expect(tag, 'Tidy on a selection moved something', !sameWorld(nowWorld, mine))
      await openFan(page, size)
      await press(page, size, 'Undo')
      await closeFan(page, size)
      await page.waitForTimeout(300)
      expect(tag, 'one undo puts the picked things back too', sameWorld(byId(await worldThings(page)), mine))
      await page.keyboard.press('Escape')
    }

    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()

    // ---- Area names, and Tidy up with an area on the board: a fresh board with just the camp's two cards ----
    await fresh()
    heapAt = 0
    {
      // Both seeded cards in a loop of their own, named.
      const cards = (await seen(page)).filter((t) => t.kind === 'card' && !newCards.includes(t.id))
      expect(tag, 'the two cards of the camp are still there', cards.length === 2, cards)
      await tapAt(page, size, await pointOn(page, cards[0].id))
      const second = await pointOn(page, cards[1].id)
      if (size.hasTouch) {
        await press(page, size, 'Select more')
        await tapAt(page, size, second)
      } else {
        await page.keyboard.down('Shift')
        await page.mouse.click(second.x, second.y)
        await page.keyboard.up('Shift')
        await page.waitForTimeout(200)
      }
      const was = await idsNow()
      await press(page, size, 'Name this area')
      const areaId = (await page.evaluate(() => [...document.querySelectorAll('.thing.area')].map((el) => el.dataset.thing))).find((id) => !was.has(id))
      await page.keyboard.type('Quiz week')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
      expect(tag, 'an area was named', !!areaId)

      if (wide) {
        const names = await page.evaluate(() => [...document.querySelectorAll('.board-minimap-areas button')].map((el) => el.textContent))
        expect(tag, 'the map lists the area by name', names.length === 1 && names[0] === 'Quiz week', names)
        // Out to a far corner, then the name brings the area back into view.
        const frame = await rectOf(page, '.board-minimap-frame')
        await page.mouse.click(frame.x + frame.w - 7, frame.y + frame.h - 7)
        await still(page)
        const gone = await rectOf(page, `[data-thing="${areaId}"]`)
        expect(tag, 'with the view moved away, the area is not in it', !gone || gone.x + gone.w < 0 || gone.x > w || gone.y + gone.h < 0 || gone.y > hgt, gone)
        await page.getByRole('button', { name: 'Quiz week', exact: true }).click()
        await still(page)
        const area = await rectOf(page, `[data-thing="${areaId}"]`)
        expect(tag, 'pressing the area\'s name puts the whole area inside the viewport', !!area && area.x >= -1 && area.y >= -1 && area.x + area.w <= w + 1 && area.y + area.h <= hgt + 1, area)
        const areaUnder = await underControls(page, [areaId])
        expect(tag, 'and frames it clear of the controls', areaUnder.length === 0, areaUnder)

        // Many areas: the list scrolls inside a few rows and never climbs the screen. (Names added to the page for the look of it.)
        await page.evaluate(() => {
          const ul = document.querySelector('.board-minimap-areas')
          for (const n of ['Reading list', 'Lab reports', 'Groceries', 'Birthday plans', 'Flat repairs', 'Letters to write', 'Someday']) {
            const li = document.createElement('li')
            const b = document.createElement('button')
            b.type = 'button'
            b.textContent = n
            li.append(b)
            ul.append(li)
          }
        })
        const list = await page.evaluate(() => { const ul = document.querySelector('.board-minimap-areas'); return { h: ul.getBoundingClientRect().height, scroll: ul.scrollHeight, client: ul.clientHeight, over: getComputedStyle(ul).overflowY } })
        expect(tag, 'eight area names take five rows at most and scroll inside', list.h <= 170 && list.scroll > list.client && list.over === 'auto', list)
        const stack = await rectOf(page, '.board-minimap')
        expect(tag, 'the map and its list stay on the screen, clear of the top buttons', !!stack && stack.y > 60, stack)
        await page.screenshot({ path: `${out}/wide-map-areas.png` })
        await page.evaluate(() => { const ul = document.querySelector('.board-minimap-areas'); while (ul.children.length > 1) ul.lastChild.remove() })

        // The bar keeps clear of the map when they meet: a thing in the map's corner of the screen.
        const bottomRight = await emptySpot(page, [[w - 330, hgt - 330], [w - 360, hgt - 300], [w - 420, hgt - 320]])
        if (bottomRight) {
          await chooseTool(page, size, 'Card')
          await tapAt(page, size, bottomRight)
          await page.keyboard.type('Near the map')
          await page.keyboard.press('Escape')
          await page.waitForTimeout(300)
          const bar = await rectOf(page, '.board-bar')
          const map = await rectOf(page, '.board-minimap')
          const clash = bar && map && bar.x < map.x + map.w && map.x < bar.x + bar.w && bar.y < map.y + map.h && map.y < bar.y + bar.h
          expect(tag, 'the bar never covers or sits under the small map', !!bar && !clash, { bar, map })
        }
      } else {
        // Zoomed out below 0.4, an area's name on the paper flies to it.
        await press(page, size, 'See it all')
        await still(page)
        const far = await camera(page)
        expect(tag, 'See it all is zoomed out below 0.4', far.z < 0.4, far.z)
        const name = await rectOf(page, `[data-thing="${areaId}"] .area-name`)
        await tapAt(page, size, { x: name.x + name.w / 2, y: name.y + name.h / 2 })
        await still(page)
        const area = await rectOf(page, `[data-thing="${areaId}"]`)
        const cam = await camera(page)
        expect(tag, 'tapping the area\'s name flies to it, the whole area in view', cam.z > far.z * 1.5 && !!area && area.x >= -1 && area.y >= -1 && area.x + area.w <= w + 1 && area.y + area.h <= hgt + 1, { far: far.z, now: cam.z, area })
      }
    }

    // ---- Tidy up, with an area on the board: what is in the loop is tidied in the loop ----
    {
      const area = (await page.evaluate(() => [...document.querySelectorAll('.thing.area')].map((el) => el.dataset.thing)))[0]
      // Two more cards, in the loop with the two the camp has.
      const middle = async () => { const r = await rectOf(page, `[data-thing="${area}"]`); return { x: r.x + r.w / 2, y: r.y + r.h / 2 } }
      await add('Card', ['A third note'], async () => { const m = await middle(); return { x: m.x - 30, y: m.y - 30 } })
      await add('Card', ['A fourth note'], async () => { const m = await middle(); return { x: m.x + 20, y: m.y + 10 } })
      const loop0 = await rectOf(page, `[data-thing="${area}"]`)
      const inLoop = (rects, loop) => rects.filter((t) => t.kind === 'card' && t.x + t.w / 2 > loop.x && t.x + t.w / 2 < loop.x + loop.w && t.y + t.h / 2 > loop.y && t.y + t.h / 2 < loop.y + loop.h).map((t) => t.id).sort()
      const inside = inLoop(await seen(page), loop0)
      expect(tag, 'four cards lie in the loop, overlapping', inside.length === 4 && overlaps(await seen(page), inside).length > 0, { inside, pairs: overlaps(await seen(page), inside).length })
      const before = byId(await worldThings(page))
      await page.screenshot({ path: `${out}/${tag}-area-before-tidy.png` })

      // The loop is drawn tight round its cards, so four cards in rows would not fit: it is left alone, and the line says why.
      await openFan(page, size)
      await press(page, size, 'Tidy up')
      await page.waitForTimeout(300)
      const crowded = await noticeText(page)
      expect(tag, 'an area with too little room is left as it is, and the line says why', /too little room/.test(crowded ?? '') && NOTICE_GOOD.test(crowded) && sameWorld(byId(await worldThings(page)), before), crowded)
      await page.screenshot({ path: `${out}/${tag}-area-crowded.png` })

      if (wide) {
        // Stretched, it holds them: they are tidied in rows that stop at its edge.
        // Its lower right corner is brought clear of the controls first, wherever the framing left it, so the
        // stretch reaches the card left near the map.
        {
          const r = await rectOf(page, `[data-thing="${area}"]`)
          const spot = await emptySpot(page, grid)
          await page.mouse.move(spot.x, spot.y)
          await page.mouse.wheel(r.x + r.w - (w - 420), r.y + r.h - (hgt - 380))
          await page.waitForTimeout(300)
        }
        const name = await rectOf(page, `[data-thing="${area}"] .area-name`)
        await tapAt(page, size, { x: name.x + name.w / 2, y: name.y + name.h / 2 })
        let corner = null
        for (const c of ['se', 'sw', 'ne', 'nw']) {
          const r = await rectOf(page, `.board-handle[data-handle="${c}"]`)
          if (r && r.x + r.w / 2 > 140 && r.x + r.w / 2 < w - 260 && r.y > 80 && r.y + r.h < hgt - 300) { corner = { c, at: { x: r.x + r.w / 2, y: r.y + r.h / 2 } }; break }
        }
        expect(tag, 'a corner of the area can be reached to stretch it', !!corner)
        if (corner) {
          const east = corner.c.includes('e'), south = corner.c.includes('s')
          await dragBy(page, size, cdp, corner.at, east ? 180 : -180, south ? 220 : -220)
          await page.keyboard.press('Escape')
          await page.waitForTimeout(250)
          const roomy = byId(await worldThings(page))
          const loop = await rectOf(page, `[data-thing="${area}"]`)
          expect(tag, 'the area was stretched', loop.w > loop0.w + 100 && loop.h > loop0.h + 100, { loop0, loop })
          await openFan(page, size)
          await press(page, size, 'Tidy up')
          await still(page)
          await page.waitForTimeout(300)
          const tidied = await noticeText(page)
          const loop1 = await rectOf(page, `[data-thing="${area}"]`)
          const rects = await seen(page)
          expect(tag, 'stretched, the area is tidied', /^Tidied up\./.test(tidied ?? '') && NOTICE_GOOD.test(tidied), tidied)
          // The stretched loop also takes in the card left near the map, so five cards are its own.
          const own = inLoop(rects, loop1)
          expect(tag, 'its cards are still inside it, and do not overlap', own.length === 5 && inside.every((id) => own.includes(id)) && overlaps(rects, own).length === 0, { own, pairs: overlaps(rects, own) })
          await page.screenshot({ path: `${out}/wide-area-tidied.png` })
          const after = byId(await worldThings(page))
          const areaWas = roomy.find((t) => t.id === area), areaNow = after.find((t) => t.id === area)
          expect(tag, 'the area itself stays put', !!areaWas && !!areaNow && near(areaWas.x, areaNow.x, 0.01) && near(areaWas.y, areaNow.y, 0.01) && near(areaWas.w, areaNow.w, 0.01))
          // Tidied once, a second Tidy up finds nothing more to do and says so.
          await press(page, size, 'Tidy up')
          const again = await noticeText(page)
          const drift = byId(await worldThings(page)).flatMap((t) => { const was = after.find((x) => x.id === t.id); return was && (Math.abs(was.x - t.x) > 0.005 || Math.abs(was.y - t.y) > 0.005) ? [{ id: t.id.slice(0, 6), dx: +(t.x - was.x).toFixed(2), dy: +(t.y - was.y).toFixed(2) }] : [] })
          expect(tag, 'a second Tidy up finds nothing more, and says so plainly', /already/.test(again ?? '') && NOTICE_GOOD.test(again) && drift.length === 0, { again, drift })
          await press(page, size, 'Undo')
          await page.waitForTimeout(300)
          expect(tag, 'one undo puts every card back, the stretched area as it was', sameWorld(byId(await worldThings(page)), roomy))
        }
      }
    }

    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()

    // ---- Tidy up with an area on the board: loose things keep off the area and off its things ----
    await fresh()
    heapAt = 0
    {
      const seeded = (await seen(page)).filter((t) => t.kind === 'card').map((t) => t.id)
      await tapAt(page, size, await pointOn(page, seeded[0]))
      const second = await pointOn(page, seeded[1])
      if (size.hasTouch) {
        await press(page, size, 'Select more')
        await tapAt(page, size, second)
      } else {
        await page.keyboard.down('Shift')
        await page.mouse.click(second.x, second.y)
        await page.keyboard.up('Shift')
        await page.waitForTimeout(200)
      }
      const was = await idsNow()
      await press(page, size, 'Name this area')
      const area = (await page.evaluate(() => [...document.querySelectorAll('.thing.area')].map((el) => el.dataset.thing))).find((id) => !was.has(id))
      await page.keyboard.type('Reading')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
      // Room to the left of the loop for the loose cards: on a phone the paper is slid across first.
      if (!wide) {
        const r = await rectOf(page, `[data-thing="${area}"]`)
        const spot = await emptySpot(page, grid)
        const dx = Math.round(w / 2 + 70 - r.x)
        if (dx > 0 && spot) await dragBy(page, size, cdp, { x: Math.min(spot.x, 40), y: spot.y }, Math.min(dx, w - 80 - Math.min(spot.x, 40)), 0, { steps: 8 })
        await still(page)
      }
      const loop = await rectOf(page, `[data-thing="${area}"]`)
      const left = (i) => (wide ? { x: Math.max(260, loop.x - 70) + i * 30, y: loop.y + loop.h / 2 + i * 40 } : null)
      const loose = [await add('Card', ['A loose note'], left(0)), await add('Card', ['Another loose note'], left(1)), await add('Card', ['A third loose note'], left(2))]
      expect(tag, 'three loose cards were made beside the loop', loose.every(Boolean), loose)
      const ownCards = seeded
      const before = byId(await worldThings(page))
      await page.screenshot({ path: `${out}/${tag}-areas-before-tidy.png` })
      await openFan(page, size)
      await press(page, size, 'Tidy up')
      await still(page)
      await page.waitForTimeout(300)
      const rects = await seen(page)
      const box = await rectOf(page, `[data-thing="${area}"]`)
      const hits = (r) => r.x < box.x + box.w && box.x < r.x + r.w && r.y < box.y + box.h && box.y < r.y + r.h
      // The outline as drawn: the box of the area's own <path>, which is bigger than the thing's box.
      const line = await page.evaluate((id) => { const r = document.querySelector(`[data-thing="${id}"] path.area-line`).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }, area)
      const meetsLine = (r) => r.x < line.x + line.w && line.x < r.x + r.w && r.y < line.y + line.h && line.y < r.y + r.h
      const moved = !sameWorld(byId(await worldThings(page)), before)
      expect(tag, 'Tidy up moved the loose cards', moved)
      expect(tag, 'no two tidied things overlap, across the loop and outside it', overlaps(rects).length === 0, overlaps(rects))
      expect(tag, 'no loose card meets the area\'s box', rects.filter((r) => loose.includes(r.id)).every((r) => !hits(r)), rects.filter((r) => loose.includes(r.id) && hits(r)))
      expect(tag, 'the drawn outline is bigger than the area\'s box, so this checks something', line.w > box.w + 10 && line.h > box.h + 10, { line, box })
      expect(tag, 'no loose card meets the area\'s drawn outline', rects.filter((r) => loose.includes(r.id)).every((r) => !meetsLine(r)), rects.filter((r) => loose.includes(r.id) && meetsLine(r)))
      expect(tag, 'the cards that were in the loop are still in it', ownCards.every((id) => { const r = rects.find((x) => x.id === id); return !!r && r.x + r.w / 2 > box.x && r.x + r.w / 2 < box.x + box.w && r.y + r.h / 2 > box.y && r.y + r.h / 2 < box.y + box.h }))
      // Put the selection away, so the bar covers nothing of the area.
      await page.keyboard.press('Escape')
      await page.waitForTimeout(200)
      await page.screenshot({ path: `${out}/${tag}-tidied-areas.png` })
      const areasUnder = await underControls(page, rects.map((r) => r.id))
      expect(tag, 'what was tidied round the area is framed clear of the controls', areasUnder.length === 0, areasUnder)
      const after = byId(await worldThings(page))
      await openFan(page, size)
      await press(page, size, 'Tidy up')
      const again = await noticeText(page)
      expect(tag, 'tidied twice, nothing more moves', sameWorld(byId(await worldThings(page)), after) && /already|too little room/.test(again ?? ''), again)
      await openFan(page, size)
      await press(page, size, 'Undo')
      await closeFan(page, size)
      await page.waitForTimeout(300)
      expect(tag, 'one undo puts everything back', sameWorld(byId(await worldThings(page)), before))
    }

    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()
  }
}

module.exports = { mapSection }
