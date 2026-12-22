// The board's `ink` section: the pen, string and named areas, at wide-screen and phone size.
// Kept beside board.cjs, which passes in its own helpers, so that file does not grow further.

const { pressSign } = require('./press.cjs')

/** A looping underline, as a hand writes one: a prolate cycloid running right from (x, y), `span` long. */
function loops(x, y, span) {
  const pts = []
  const turns = 3
  const a = span / (turns * 2 * Math.PI)
  const b = a * 1.9
  for (let i = 0; i <= 90; i++) {
    const t = (i / 90) * turns * 2 * Math.PI
    pts.push({ x: x + a * t - b * Math.sin(t), y: y + b * (1 - Math.cos(t)) * 0.8 })
  }
  return pts
}
/** A loose loop drawn round a box, starting at the top and overlapping itself a little at the end. */
function ring(box, pad) {
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const rx = box.w / 2 + pad
  const ry = box.h / 2 + pad
  const pts = []
  for (let i = 0; i <= 80; i++) {
    const t = -Math.PI / 2 + (i / 80) * Math.PI * 2.12
    const wobble = 1 + 0.04 * Math.sin(t * 3)
    pts.push({ x: cx + Math.cos(t) * rx * wobble, y: cy + Math.sin(t) * ry * wobble })
  }
  return pts
}
/** A gently curved shaft from a to b, then its two-stroke head. */
function arrow(a, b) {
  const mid = { x: (a.x + b.x) / 2 + (b.y - a.y) * 0.18, y: (a.y + b.y) / 2 - (b.x - a.x) * 0.18 }
  const shaft = []
  for (let i = 0; i <= 30; i++) {
    const t = i / 30
    shaft.push({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * mid.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * mid.y + t * t * b.y })
  }
  const back = Math.atan2(b.y - mid.y, b.x - mid.x) + Math.PI
  const barb = (side) => {
    const ang = back + side * 0.5
    const end = { x: b.x + Math.cos(ang) * 22, y: b.y + Math.sin(ang) * 22 }
    return [0, 1, 2, 3, 4, 5, 6].map((i) => ({ x: end.x + ((b.x - end.x) * i) / 6, y: end.y + ((b.y - end.y) * i) / 6 }))
  }
  return [shaft, barb(1), barb(-1)]
}

/** Distance in screen px from a screen point to the drawn edge of a thing (turned, scaled), from its world place. */
function edgeDistance(thing, cam, p) {
  const w = thing.ow * thing.scale
  const h = thing.oh * thing.scale
  const c = { x: thing.x + w / 2, y: thing.y + h / 2 }
  const world = { x: (p.x - cam.tx) / cam.z, y: (p.y - cam.ty) / cam.z }
  // Into the thing's own unturned frame.
  const r = (-thing.turn * Math.PI) / 180
  const dx = world.x - c.x
  const dy = world.y - c.y
  const lx = dx * Math.cos(r) - dy * Math.sin(r)
  const ly = dx * Math.sin(r) + dy * Math.cos(r)
  // Distance to the rectangle's outline.
  const ox = Math.abs(lx) - w / 2
  const oy = Math.abs(ly) - h / 2
  const outside = Math.hypot(Math.max(ox, 0), Math.max(oy, 0))
  const inside = Math.min(Math.max(ox, oy), 0)
  return Math.abs(outside + inside) * cam.z
}

function inkSection(h) {
  const { newPage, openTree, openLeaf, camera, still, touch, expect, out, thingsOnScreen, worldThings, pointOn, emptySpot, tapAt, dragBy, chooseTool, press, openFan, closeFan, rectOf, topAt } = h

  /** One stroke of a pen: the mouse held down, or one finger. */
  async function drawPath(page, size, cdp, pts) {
    if (size.hasTouch) {
      await touch(cdp, 'touchStart', [[pts[0].x, pts[0].y]])
      for (const p of pts.slice(1)) {
        await touch(cdp, 'touchMove', [[p.x, p.y]])
        await page.waitForTimeout(4)
      }
      await touch(cdp, 'touchEnd', [])
    } else {
      await page.mouse.move(pts[0].x, pts[0].y)
      await page.mouse.down()
      for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y)
      await page.mouse.up()
    }
    await page.waitForTimeout(120)
  }

  const strokes = (page) => page.evaluate(() => [...document.querySelectorAll('.thing.stroke')].map((el) => el.dataset.thing))
  const strokePaths = (page) => page.locator('.thing.stroke path').count()
  const selectedIds = async (page) => (await worldThings(page)).filter((t) => t.selected).map((t) => t.id).sort()
  /** Where a thing is drawn in the world, with its unscaled size. */
  const placed = (page, id) => page.evaluate((id) => {
    const el = document.querySelector(`[data-thing="${id}"]`)
    if (!el) return null
    const n = el.style.transform.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g).map(Number)
    return { x: n[0], y: n[1], scale: n[2], ow: el.offsetWidth, oh: el.offsetHeight, turn: parseFloat(el.querySelector('.thing-body').style.rotate) || 0 }
  }, id)
  /** A string's two ends and the middle of its curve, in screen px. Null when it is not drawn. */
  const stringEnds = async (page, id) => {
    const d = await page.evaluate((id) => document.querySelector(`[data-thing="${id}"] path.string-line`)?.getAttribute('d') ?? null, id)
    if (!d) return null
    const cam = await camera(page)
    const n = d.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g).map(Number)
    const s = (x, y) => ({ x: x * cam.z + cam.tx, y: y * cam.z + cam.ty })
    const a = s(n[0], n[1]), c = s(n[2], n[3]), b = s(n[4], n[5])
    return { a, b, mid: { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 } }
  }
  const putDown = async (page, size) => {
    if (size.hasTouch) {
      const button = page.getByRole('button', { name: /^Put the (pen|string) down$/ })
      if (await button.count()) await button.tap()
    } else await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
  }
  const armed = (page) => page.evaluate(() => document.querySelector('.board').dataset.tool ?? null)

  return async function sectionInk(browser, size) {
    const { tag } = size
    const { context, page, errors, foreign } = await newPage(browser, size)
    const { width: w, height: hgt } = size.viewport
    const cdp = size.hasTouch ? await context.newCDPSession(page) : null
    const NOTE = 'Chapters one to three. The professor said to focus on chapter three.'

    await openTree(page)
    await openLeaf(page, 'Study for the quiz')
    await page.waitForTimeout(400)
    const cards = (await thingsOnScreen(page)).filter((t) => /\bcard\b/.test(t.kind))
    const note = cards.find((t) => t.text.trim() === NOTE)
    const said = cards.find((t) => t !== note)
    if (!note || !said) throw new Error(`expected the note card and the said card, found ${cards.length} cards`)

    // The pen: chosen from the column, or from the fan on a phone, and it stays chosen.
    await chooseTool(page, size, 'Pen', size.hasTouch ? 'phone-fan' : null)
    expect(tag, 'choosing Pen arms it', (await armed(page)) === 'pen', await armed(page))
    if (size.hasTouch) {
      // The fan, with Pen and String added, still fits on the screen below the top buttons.
      await page.getByRole('button', { name: 'Add something' }).tap()
      await page.waitForTimeout(250)
      const fan = await page.evaluate(() => [...document.querySelectorAll('.board-fan-list button')].map((b) => {
        const r = b.getBoundingClientRect()
        return { name: b.innerText.trim(), x: r.x, y: r.y, w: r.width, h: r.height }
      }))
      const fits = fan.length >= 9 && fan.every((b) => b.y >= 64 && b.y + b.h <= hgt && b.x >= 0 && b.x + b.w <= w)
      expect(tag, 'the fan holds Pen and String and fits on the screen', fits && fan.some((b) => b.name === 'Pen') && fan.some((b) => b.name === 'String'), fan)
      await page.getByRole('button', { name: 'Add something' }).tap()
      await page.waitForTimeout(200)
      expect(tag, 'the pen stays armed after the fan folds', (await armed(page)) === 'pen')
      const downButton = await page.getByRole('button', { name: 'Put the pen down' }).count()
      expect(tag, 'a phone shows a way to put the pen down', downButton === 1)

      // Two fingers still pan and zoom with the pen armed, and leave no ink behind.
      const before = await strokes(page)
      const z0 = (await camera(page)).z
      await touch(cdp, 'touchStart', [[120, 470], [280, 470]])
      for (let i = 1; i <= 8; i++) {
        await touch(cdp, 'touchMove', [[120 + i * 3, 470], [280 - i * 3, 470]])
        await page.waitForTimeout(16)
      }
      await touch(cdp, 'touchEnd', [])
      await still(page)
      const z1 = (await camera(page)).z
      expect(tag, 'with the pen armed, a pinch still changes the zoom', z1 < z0 * 0.85, { z0, z1 })
      expect(tag, 'and adds no stroke', (await strokes(page)).length === before.length, { before: before.length, after: (await strokes(page)).length })
      expect(tag, 'the pen is still armed after the pinch', (await armed(page)) === 'pen')
    }

    // A looping underline beneath the note, a loop round the other card, and an arrow joining them.
    const noteBox = await rectOf(page, `[data-thing="${note.id}"]`)
    const saidBox = await rectOf(page, `[data-thing="${said.id}"]`)
    const strokes0 = await strokes(page)
    const underline = loops(noteBox.x + 4, noteBox.y + noteBox.h + 26, Math.min(noteBox.w + 20, w * 0.55))
    await drawPath(page, size, cdp, underline)
    const strokes1 = await strokes(page)
    expect(tag, 'a pen drag adds a stroke of ink', strokes1.length === strokes0.length + 1 && (await strokePaths(page)) >= 1, { before: strokes0.length, after: strokes1.length })
    expect(tag, 'drawing selects no text on the page', await page.evaluate(() => String(getSelection()) === ''))
    const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }))
    expect(tag, 'drawing does not scroll the page', scroll.x === 0 && scroll.y === 0, scroll)

    // One undo removes it; redo brings it back.
    await openFan(page, size)
    await press(page, size, 'Undo')
    const afterUndo = await strokes(page)
    expect(tag, 'one undo removes the stroke', afterUndo.length === strokes0.length, { after: afterUndo.length })
    await press(page, size, 'Redo')
    await closeFan(page, size)
    expect(tag, 'redo brings it back', (await strokes(page)).length === strokes1.length)
    expect(tag, 'the pen stays armed through undo and redo', (await armed(page)) === 'pen', await armed(page))

    const circle = ring(saidBox, size.hasTouch ? 30 : 60)
    await drawPath(page, size, cdp, circle)
    const ringId = (await strokes(page)).find((id) => !strokes1.includes(id))
    const tail = underline[underline.length - 1]
    const [shaft, barb1, barb2] = arrow({ x: tail.x + 10, y: tail.y - 6 }, { x: saidBox.x + saidBox.w * 0.3, y: saidBox.y + saidBox.h + (size.hasTouch ? 18 : 40) })
    for (const s of [shaft, barb1, barb2]) await drawPath(page, size, cdp, s)
    const strokes2 = await strokes(page)
    expect(tag, 'the arrow is three strokes and the loop one', strokes2.length === strokes1.length + 4, { had: strokes1.length, now: strokes2.length })

    // Touch: a stray finger landing late does not spoil the stroke being drawn, nor move the paper.
    if (size.hasTouch) {
      const cam0 = await camera(page)
      const start = { x: 60, y: hgt - 150 }
      await touch(cdp, 'touchStart', [[start.x, start.y]])
      for (let i = 1; i <= 6; i++) {
        await touch(cdp, 'touchMove', [[start.x + i * 8, start.y - i * 3]])
        await page.waitForTimeout(30)
      }
      await page.waitForTimeout(120)
      // A palm comes down 300 ms in, and moves about.
      await touch(cdp, 'touchStart', [[start.x + 48, start.y - 18], [300, hgt - 80]])
      for (let i = 1; i <= 6; i++) {
        await touch(cdp, 'touchMove', [[start.x + 48 + i * 8, start.y - 18 + i * 4], [300 - i * 9, hgt - 80 - i * 6]])
        await page.waitForTimeout(16)
      }
      await touch(cdp, 'touchEnd', [[start.x + 96, start.y + 6]])
      await touch(cdp, 'touchEnd', [])
      await page.waitForTimeout(200)
      const cam1 = await camera(page)
      const strokes3 = await strokes(page)
      expect(tag, 'a late second finger leaves one stroke and the paper still', strokes3.length === strokes2.length + 1 && cam1.raw === cam0.raw, { strokes: strokes3.length, before: cam0.raw, after: cam1.raw })
      const late = strokes3.find((id) => !strokes2.includes(id))
      const lateBox = late && (await rectOf(page, `[data-thing="${late}"]`))
      expect(tag, 'and the stroke runs only where the drawing finger went', !!lateBox && lateBox.x > start.x - 20 && lateBox.x + lateBox.w < start.x + 140 && lateBox.y > start.y - 60, lateBox)
      // Undo that scribble, so the screenshots show only the drawing.
      await openFan(page, size)
      await press(page, size, 'Undo')
      await closeFan(page, size)

      // A second finger within 150 ms of the first cancels the stroke just begun: no dot, no undo step.
      await touch(cdp, 'touchStart', [[80, hgt - 160]])
      await touch(cdp, 'touchMove', [[86, hgt - 162]])
      await page.waitForTimeout(40)
      await touch(cdp, 'touchStart', [[86, hgt - 162], [240, hgt - 160]])
      for (let i = 1; i <= 4; i++) {
        await touch(cdp, 'touchMove', [[86 - i * 4, hgt - 162], [240 + i * 4, hgt - 160]])
        await page.waitForTimeout(16)
      }
      await touch(cdp, 'touchEnd', [])
      await still(page)
      expect(tag, 'a second finger within 150 ms leaves no dot behind', (await strokes(page)).length === strokes2.length, { now: (await strokes(page)).length, want: strokes2.length })
    }

    // A tap with the pen makes a dot; undone again so the drawing stays as it was.
    {
      const spot = await emptySpot(page, [[w * 0.2, hgt - 110], [w * 0.5, hgt - 110], [w * 0.8, hgt - 160]])
      if (spot) {
        await drawPath(page, size, cdp, [spot])
        const dots = await strokes(page)
        const dot = dots.find((id) => !strokes2.includes(id))
        const box = dot && (await rectOf(page, `[data-thing="${dot}"]`))
        expect(tag, 'a tap with the pen makes a dot', dots.length === strokes2.length + 1 && !!box && box.w > 0 && box.w < 40, box)
        await openFan(page, size)
        await press(page, size, 'Undo')
        await closeFan(page, size)
      }
    }
    await putDown(page, size)
    expect(tag, 'Escape, or the phone\'s button, puts the pen down', (await armed(page)) === null, await armed(page))

    // A stroke is picked out by its ink, never by the empty middle of its loop.
    {
      let onInk = null
      for (const p of circle) {
        if ((await topAt(page, p)) === ringId && p.x > 12 && p.x < w - 12 && p.y > 70 && p.y < hgt - 70) {
          onInk = p
          break
        }
      }
      expect(tag, 'the loop\'s ink is the thing at its line', !!onInk)
      if (onInk) {
        await tapAt(page, size, onInk)
        expect(tag, 'pressing the ink picks the stroke out', JSON.stringify(await selectedIds(page)) === JSON.stringify([ringId]), await selectedIds(page))
        const handles = await page.evaluate(() => [...document.querySelectorAll('.board-handle')].map((el) => el.dataset.handle).sort().join(' '))
        expect(tag, 'a stroke has four corners and a turn handle', handles === 'ne nw se sw turn', handles)
        expect(tag, 'a picked stroke is not offered Name this area', (await page.getByRole('button', { name: 'Name this area' }).count()) === 0)
      }
      const inner = await pointOn(page, said.id)
      await tapAt(page, size, inner)
      expect(tag, 'a card inside the loop is pressed through it', JSON.stringify(await selectedIds(page)) === JSON.stringify([said.id]), await selectedIds(page))
      // Paper inside the loop, between the loop and the card, is empty paper: nothing there but the sheet.
      const sb = await rectOf(page, `[data-thing="${said.id}"]`)
      const gap = size.hasTouch ? 15 : 30
      const inside = await page.evaluate((points) => points.find(([x, y]) => {
        const el = document.elementFromPoint(x, y)
        return el && el.closest('.board') && !el.closest('[data-thing], .board-control, .board-picked, button')
      }) ?? null, [[sb.x + sb.w / 2, sb.y - gap], [sb.x + sb.w / 2, sb.y + sb.h + gap], [sb.x - gap, sb.y + sb.h / 2], [sb.x + sb.w + gap, sb.y + sb.h / 2]].map(([x, y]) => [Math.round(x), Math.round(y)]))
      const inRing = inside && (await page.evaluate(({ ring: id, p }) => {
        const r = document.querySelector(`[data-thing="${id}"]`).getBoundingClientRect()
        return p[0] > r.x && p[0] < r.x + r.width && p[1] > r.y && p[1] < r.y + r.height
      }, { ring: ringId, p: inside }))
      expect(tag, 'the middle of a loop of ink is empty paper', !!inRing, inside)
      if (inside) {
        await tapAt(page, size, { x: inside[0], y: inside[1] })
        expect(tag, 'a tap there picks nothing out', (await selectedIds(page)).length === 0, await selectedIds(page))
      }
    }

    // String: from the note card to the other one. It is armed for one use.
    await chooseTool(page, size, 'String')
    expect(tag, 'choosing String arms it', (await armed(page)) === 'string')
    let stringId = null
    {
      const before = new Set((await worldThings(page)).map((t) => t.id))
      const from = await pointOn(page, note.id)
      const to = await pointOn(page, said.id)
      await dragBy(page, size, cdp, from, to.x - from.x, to.y - from.y, { steps: 12 })
      stringId = (await page.evaluate(() => [...document.querySelectorAll('.thing.string')].map((el) => el.dataset.thing))).find((id) => !before.has(id)) ?? null
      expect(tag, 'a string drag adds a string', !!stringId)
      expect(tag, 'the string is put down after one use', (await armed(page)) === null, await armed(page))
      if (!stringId) throw new Error('no string to check')
      const cam = await camera(page)
      const ends = await stringEnds(page, stringId)
      const da = edgeDistance(await placed(page, note.id), cam, ends.a)
      const db = edgeDistance(await placed(page, said.id), cam, ends.b)
      expect(tag, 'its ends are within 6 px of the cards\' edges', da <= 6 && db <= 6, { da, db })
      const look = await page.evaluate((id) => {
        const p = document.querySelector(`[data-thing="${id}"] path.string-line`)
        const s = getComputedStyle(p)
        return { dash: s.strokeDasharray, width: s.strokeWidth, colour: s.stroke }
      }, stringId)
      expect(tag, 'it is a dashed sepia line, 2 px, dashes 8 6', /^8(px)?,? 6(px)?$/.test(look.dash.replace(/\s+/g, ' ')) && look.width === '2px' && look.colour === 'rgb(58, 42, 28)', look)
      await tapAt(page, size, ends.mid)
      expect(tag, 'pressing the line picks the string out', JSON.stringify(await selectedIds(page)) === JSON.stringify([stringId]), await selectedIds(page))
      const handles = await page.evaluate(() => document.querySelectorAll('.board-handle').length)
      expect(tag, 'a string fastened at both ends has no end handles', handles === 0, handles)
      expect(tag, 'a picked string is not offered Name this area', (await page.getByRole('button', { name: 'Name this area' }).count()) === 0)
      await tapAt(page, size, ends.mid)
      const bar = await page.locator('.board-bar').count()
      expect(tag, 'a second tap leaves it picked out, with its bar', bar === 1 && JSON.stringify(await selectedIds(page)) === JSON.stringify([stringId]), { bar, picked: await selectedIds(page) })
    }

    // Moving a card moves its end of the string, while it is carried as well as after.
    {
      const was = await stringEnds(page, stringId)
      const on = await pointOn(page, said.id)
      const dx = size.hasTouch ? 40 : 110, dy = size.hasTouch ? 70 : 60
      let mid = null
      if (size.hasTouch) {
        await touch(cdp, 'touchStart', [[on.x, on.y]])
        await page.waitForTimeout(450)
        for (let i = 1; i <= 10; i++) {
          await touch(cdp, 'touchMove', [[on.x + (dx * i) / 10, on.y + (dy * i) / 10]])
          await page.waitForTimeout(16)
          if (i === 5) mid = await stringEnds(page, stringId)
        }
        await page.waitForTimeout(140)
        await touch(cdp, 'touchEnd', [])
      } else {
        await page.mouse.move(on.x, on.y)
        await page.mouse.down()
        await page.mouse.move(on.x + dx / 2, on.y + dy / 2, { steps: 5 })
        mid = await stringEnds(page, stringId)
        await page.mouse.move(on.x + dx, on.y + dy, { steps: 5 })
        await page.mouse.up()
      }
      await page.waitForTimeout(250)
      const now = await stringEnds(page, stringId)
      const cam = await camera(page)
      const db = edgeDistance(await placed(page, said.id), cam, now.b)
      expect(tag, 'the end follows the card while it is carried', !!mid && Math.hypot(mid.b.x - was.b.x, mid.b.y - was.b.y) > 10, { was: was.b, mid: mid?.b })
      expect(tag, 'and after: moving a card moves that end, still on its edge', Math.hypot(now.b.x - was.b.x, now.b.y - was.b.y) > 20 && db <= 6, { was: was.b, now: now.b, db })
      expect(tag, 'the other end stays put', Math.hypot(now.a.x - was.a.x, now.a.y - was.a.y) < 30, { was: was.a, now: now.a })
    }

    // The string picked out, now that the card has moved away and it is longer.
    {
      const ends = await stringEnds(page, stringId)
      await tapAt(page, size, ends.mid)
      expect(tag, 'the longer string is picked out by its line', JSON.stringify(await selectedIds(page)) === JSON.stringify([stringId]), await selectedIds(page))
      await page.screenshot({ path: `${out}/${tag}-string-selected.png` })
    }

    // Removing a card hides its string; picking it up brings the string back.
    {
      await tapAt(page, size, await pointOn(page, said.id))
      expect(tag, 'the card is picked out', JSON.stringify(await selectedIds(page)) === JSON.stringify([said.id]), await selectedIds(page))
      await press(page, size, 'Remove')
      expect(tag, 'removing the card hides the string', (await stringEnds(page, stringId)) === null)
      await openFan(page, size)
      const fallen = page.getByRole('button', { name: /^Fallen/ })
      if (size.hasTouch) await fallen.tap()
      else await fallen.click()
      await page.waitForTimeout(300)
      await press(page, size, 'Pick up')
      await closeFan(page, size)
      expect(tag, 'picking the card up brings the string back', (await stringEnds(page, stringId)) !== null)
      const away = await emptySpot(page, [[w / 2, hgt - 120], [w * 0.8, hgt * 0.3], [w * 0.2, hgt * 0.3], [w / 2, 110]])
      if (away) await tapAt(page, size, away)
    }

    // A string with both ends free is still a thing: it is picked out, shows its ends, moves and is removed.
    {
      const grid = []
      for (let y = 0.62; y < 0.86; y += 0.04) for (let x = 0.15; x < 0.85; x += 0.05) grid.push([Math.round(w * x), Math.round(hgt * y)])
      const a = await emptySpot(page, grid)
      const b = a && (await emptySpot(page, grid.filter(([x, y]) => Math.hypot(x - a.x, y - a.y) > 120)))
      expect(tag, 'there is room for a string on empty paper', !!a && !!b)
      if (a && b) {
        await chooseTool(page, size, 'String')
        const before = new Set((await worldThings(page)).map((t) => t.id))
        await dragBy(page, size, cdp, a, b.x - a.x, b.y - a.y, { steps: 12 })
        const free = (await page.evaluate(() => [...document.querySelectorAll('.thing.string')].map((el) => el.dataset.thing))).find((id) => !before.has(id))
        const handles = await page.evaluate(() => [...document.querySelectorAll('.board-handle')].map((el) => el.dataset.handle).sort().join(' '))
        expect(tag, 'a string between two spots of paper is picked out with its two free ends as handles', !!free && handles === 'from to' && JSON.stringify(await selectedIds(page)) === JSON.stringify([free]), { free, handles })
        if (free) {
          const was = await stringEnds(page, free)
          await dragBy(page, size, cdp, was.mid, 40, 30)
          const now = await stringEnds(page, free)
          const moved = Math.abs(now.a.x - was.a.x - 40) < 1.5 && Math.abs(now.a.y - was.a.y - 30) < 1.5 && Math.abs(now.b.x - was.b.x - 40) < 1.5 && Math.abs(now.b.y - was.b.y - 30) < 1.5
          expect(tag, 'dragging it by its line moves both its free ends', moved, { was, now })
          await press(page, size, 'Remove')
          expect(tag, 'Remove takes it off the paper', (await stringEnds(page, free)) === null)
        }
      }
    }

    // Name this area: both cards picked out, then the bar's button, then a name typed.
    let areaId = null
    {
      const one = await pointOn(page, note.id)
      await tapAt(page, size, one)
      const two = await pointOn(page, said.id)
      if (size.hasTouch) {
        await press(page, size, 'Select more')
        await tapAt(page, size, two)
      } else {
        await page.keyboard.down('Shift')
        await page.mouse.click(two.x, two.y)
        await page.keyboard.up('Shift')
        await page.waitForTimeout(200)
      }
      expect(tag, 'both cards are picked out', JSON.stringify(await selectedIds(page)) === JSON.stringify([note.id, said.id].sort()), await selectedIds(page))
      const bar = await rectOf(page, '.board-bar')
      const button = page.getByRole('button', { name: 'Name this area' })
      expect(tag, 'the bar offers Name this area', (await button.count()) === 1)
      const named = await rectOf(page, '.board-bar button[aria-label="Name this area"]')
      expect(tag, 'the bar stays on the screen with its new button', !!bar && bar.x >= 0 && bar.x + bar.w <= w && !!named && named.x + named.w <= bar.x + bar.w + 0.5, { bar, named })
      if (size.hasTouch) await page.screenshot({ path: `${out}/${tag}-area-bar.png` })
      const before = new Set((await worldThings(page)).map((t) => t.id))
      await press(page, size, 'Name this area')
      areaId = (await page.evaluate(() => [...document.querySelectorAll('.thing.area')].map((el) => el.dataset.thing))).find((id) => !before.has(id)) ?? null
      expect(tag, 'it adds an area', !!areaId)
      const caret = await page.evaluate(() => document.activeElement?.closest('[data-thing]')?.className ?? null)
      expect(tag, 'with the caret in its name', /\barea\b/.test(caret ?? ''), caret)
      await page.keyboard.type('Chapter One')
      const away = await emptySpot(page, [[w / 2, hgt - 100], [w * 0.85, hgt * 0.25], [w * 0.15, hgt * 0.25], [w / 2, 100], [w * 0.15, hgt * 0.8]])
      if (away) await tapAt(page, size, away)
      const name = await page.evaluate((id) => {
        const el = document.querySelector(`[data-thing="${id}"] .area-name`)
        if (!el) return null
        const s = getComputedStyle(el)
        return { text: el.textContent, font: s.fontFamily, size: parseFloat(s.fontSize), spacing: s.letterSpacing, opacity: Number(s.opacity), events: s.pointerEvents }
      }, areaId)
      expect(tag, 'the typed name is lettered on the paper in IM Fell English SC', !!name && name.text === 'Chapter One' && /IM Fell English SC/.test(name.font), name)
      expect(tag, 'widely spaced, 28 to 120 px, at about 45% strength', !!name && parseFloat(name.spacing) > 0 && name.size >= 28 && name.size <= 120 && name.opacity > 0.35 && name.opacity < 0.55, name)
      // The two cards still lie over the area: it is under everything.
      const onCard = await pointOn(page, note.id)
      expect(tag, 'cards over the area keep their presses', !!onCard && (await topAt(page, onCard)) === note.id)
      await page.screenshot({ path: `${out}/${tag}-area.png` })
    }

    // Picked out, an area's corners change its width and height freely, and it has no turn handle.
    {
      const nameBox = await rectOf(page, `[data-thing="${areaId}"] .area-name`)
      await tapAt(page, size, { x: nameBox.x + nameBox.w / 2, y: nameBox.y + nameBox.h / 2 })
      expect(tag, 'pressing the area\'s name picks it out', JSON.stringify(await selectedIds(page)) === JSON.stringify([areaId]), await selectedIds(page))
      const handles = await page.evaluate(() => [...document.querySelectorAll('.board-handle')].map((el) => el.dataset.handle).sort().join(' '))
      expect(tag, 'an area has four corners and no turn handle', handles === 'ne nw se sw', handles)
      const was = await rectOf(page, `[data-thing="${areaId}"]`)
      // Whichever corner is on the screen: dragging it 40 across and 30 up grows or shrinks each side by that.
      let corner = null
      for (const name of ['se', 'sw', 'ne', 'nw']) {
        const r = await rectOf(page, `.board-handle[data-handle="${name}"]`)
        if (r && r.x + r.w / 2 > 12 && r.x + r.w / 2 < w - 12 && r.y > 70 && r.y + r.h < hgt - 70) {
          corner = { name, at: { x: r.x + r.w / 2, y: r.y + r.h / 2 } }
          break
        }
      }
      expect(tag, 'a corner of the area is on the screen', !!corner)
      if (corner) {
        const east = corner.name.includes('e'), south = corner.name.includes('s')
        await dragBy(page, size, cdp, corner.at, 40, -30)
        const now = await rectOf(page, `[data-thing="${areaId}"]`)
        const want = { w: was.w + (east ? 40 : -40), h: was.h + (south ? -30 : 30) }
        // The corner opposite stays where it was.
        const keptX = east ? Math.abs(now.x - was.x) < 1 : Math.abs(now.x + now.w - was.x - was.w) < 1
        const keptY = south ? Math.abs(now.y - was.y) < 1 : Math.abs(now.y + now.h - was.y - was.h) < 1
        expect(tag, 'dragging a corner changes its width and height freely', Math.abs(now.w - want.w) < 2 && Math.abs(now.h - want.h) < 2 && keptX && keptY, { corner: corner.name, was, now, want })
        await openFan(page, size)
        await press(page, size, 'Undo')
        await closeFan(page, size)
      }
      const away = await emptySpot(page, [[w / 2, hgt - 100], [w * 0.85, hgt * 0.2], [w * 0.15, hgt * 0.2], [w / 2, 100], [w * 0.15, hgt * 0.85]])
      if (away) await tapAt(page, size, away)
    }

    // Dragging the area by its name carries both cards with it, as one step.
    {
      const before = await worldThings(page)
      const at = (id) => before.find((t) => t.id === id)
      const nameBox = await rectOf(page, `[data-thing="${areaId}"] .area-name`)
      const from = { x: nameBox.x + nameBox.w / 2, y: nameBox.y + nameBox.h / 2 }
      expect(tag, 'the area\'s name can be pressed', (await topAt(page, from)) === areaId)
      const dx = size.hasTouch ? 30 : 90, dy = size.hasTouch ? 50 : 70
      await dragBy(page, size, cdp, from, dx, dy, { rest: size.hasTouch ? 450 : 0 })
      const after = await worldThings(page)
      const moved = (id) => {
        const a = at(id), b = after.find((t) => t.id === id)
        return { dx: +(b.x - a.x).toFixed(2), dy: +(b.y - a.y).toFixed(2) }
      }
      const ma = moved(areaId), mn = moved(note.id), ms = moved(said.id)
      expect(tag, 'dragging the area moves both cards by the same amount', ma.dx !== 0 && JSON.stringify(ma) === JSON.stringify(mn) && JSON.stringify(ma) === JSON.stringify(ms), { ma, mn, ms })
      await openFan(page, size)
      await press(page, size, 'Undo')
      await closeFan(page, size)
      const undone = await worldThings(page)
      const back = [areaId, note.id, said.id].every((id) => {
        const a = at(id), b = undone.find((t) => t.id === id)
        return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01
      })
      expect(tag, 'one undo puts the area and both cards back', back)
    }

    // Inside the loop is empty paper: pressing there and dragging pans.
    {
      const box = await rectOf(page, `[data-thing="${areaId}"]`)
      const grid = []
      for (let y = box.y + 20; y < box.y + box.h - 20; y += 14) for (let x = box.x + 20; x < box.x + box.w - 20; x += 14) if (x > 30 && x < w - 30 && y > 80 && y < hgt - 80) grid.push([Math.round(x), Math.round(y)])
      const spot = await emptySpot(page, grid)
      expect(tag, 'there is empty paper inside the loop', !!spot)
      if (spot) {
        const cam0 = await camera(page)
        const was = await worldThings(page)
        await dragBy(page, size, cdp, spot, -50, -40)
        await still(page)
        const cam1 = await camera(page)
        const now = await worldThings(page)
        const same = was.every((t) => {
          const n = now.find((m) => m.id === t.id)
          return !n || (n.x === t.x && n.y === t.y)
        })
        expect(tag, 'pressing inside the loop on empty paper pans', cam1.raw !== cam0.raw && same, { before: cam0.raw, after: cam1.raw })
        // And back again, so the last picture shows the whole drawing.
        await dragBy(page, size, cdp, { x: spot.x - 50, y: spot.y - 40 }, 50, 40)
        await still(page)
      }
    }

    // Far out, tapping an area's name flies to it.
    {
      await press(page, size, 'See it all')
      await still(page)
      const far = await camera(page)
      const nameBox = await rectOf(page, `[data-thing="${areaId}"] .area-name`)
      const ok = far.z < 0.4 && !!nameBox
      expect(tag, 'See it all zooms out past 0.4', ok, far.z)
      // Far out a thin line is still easy to press: a finger 9 px off the loop's ink still takes it.
      if (ok && size.hasTouch) {
        await page.keyboard.press('Escape')
        await page.waitForTimeout(200)
        const pickedBefore = await selectedIds(page)
        const near = await page.evaluate((id) => {
          const path = document.querySelector(`[data-thing="${id}"] .stroke-ink path`)
          if (!path) return null
          const r = path.getBoundingClientRect()
          // The ink alone, without its unseen margin, finds where the drawn line starts; the spot 9 px
          // outside it must be plain paper, so nothing else could take the press.
          const was = path.style.stroke
          path.style.stroke = 'none'
          const isPath = (x, y) => document.elementFromPoint(x, y) === path
          const paper = (x, y) => x > 16 && x < innerWidth - 16 && !!document.elementFromPoint(x, y)?.matches('.board-sheet')
          let found = null
          for (let y = r.top + 1; !found && y < r.bottom - 1; y += 1) {
            for (let x = r.left - 1; x < r.right; x += 0.5) if (isPath(x, y)) { if (paper(x - 9, y) && !isPath(x - 9, y)) found = { x: x - 9, y }; break }
            if (found) break
            for (let x = r.right + 1; x > r.left; x -= 0.5) if (isPath(x, y)) { if (paper(x + 9, y) && !isPath(x + 9, y)) found = { x: x + 9, y }; break }
          }
          path.style.stroke = was
          return found
        }, ringId)
        expect(tag, 'far out, a tap 9 px off a stroke\'s ink picks it out', pickedBefore.length === 0 && !!near && (await tapAt(page, size, near), JSON.stringify(await selectedIds(page)) === JSON.stringify([ringId])), { pickedBefore, near, picked: await selectedIds(page) })
        await page.keyboard.press('Escape')
        await page.waitForTimeout(200)
      }
      if (ok) {
        await tapAt(page, size, { x: nameBox.x + nameBox.w / 2, y: nameBox.y + nameBox.h / 2 })
        await still(page)
        const near = await camera(page)
        const box = await rectOf(page, `[data-thing="${areaId}"]`)
        const fits = !!box && box.x >= -1 && box.y >= -1 && box.x + box.w <= w + 1 && box.y + box.h <= hgt + 1 && (box.w > w * 0.6 || box.h > hgt * 0.5 || near.z >= 0.999)
        expect(tag, 'tapping the area\'s name, zoomed out, flies to fit the area', near.z > far.z * 1.5 && fits, { far: far.z, near: near.z, box })
      }
    }

    // Everything survives a reload.
    {
      const kept = await strokes(page)
      await page.reload()
      await page.waitForTimeout(800)
      await pressSign(page)
      await page.waitForSelector('.tree-view')
      await page.waitForTimeout(300)
      await openLeaf(page, 'Study for the quiz')
      const back = await strokes(page)
      expect(tag, 'the strokes survive a reload', kept.length > 0 && kept.every((id) => back.includes(id)), { kept: kept.length, back: back.length })
      expect(tag, 'the string survives a reload', (await stringEnds(page, stringId)) !== null)
      const name = await page.evaluate((id) => document.querySelector(`[data-thing="${id}"] .area-name`)?.textContent ?? null, areaId)
      expect(tag, 'the area and its name survive a reload', name === 'Chapter One', name)
      await page.waitForTimeout(300)
      await page.screenshot({ path: `${out}/${tag}-ink.png` })
    }

    expect(tag, 'no page errors', errors.length === 0, errors)
    expect(tag, 'no request leaves the device', foreign.length === 0, foreign)
    await context.close()
  }
}

module.exports = { inkSection }
