// The note snail, at one size: each of the three notes comes and goes, none for a camp that was already there.
// usage: node notes.cjs <screenshot folder> <wide|phone>
const { chromium } = require('playwright');
const { toParchment, awake } = require('./walk.cjs');
const { pressSign } = require('./press.cjs');

const out = process.argv[2];
const size = process.argv[3] || 'wide';
const phone = size === 'phone';
const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const URL_ = process.env.PRODTY_URL || 'http://localhost:4173/';
const SAID = 'essay friday, laundry, call the dentist';
let failures = 0;
const expect = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures += 1; };

const note = (id) => `.snail-note.here[data-note="${id}"]`;
const any = '.snail-note';
const comes = (page, id, timeout = 12000) => page.waitForSelector(note(id), { timeout }).then(() => true, () => false);
const gone = (page, timeout = 2000) => page.waitForSelector(any, { state: 'detached', timeout }).then(() => true, () => false);
/** Waits long enough for any note to have come. */
const none = async (page) => { await page.waitForTimeout(4500); return !(await page.$(any)); };
/** Long enough for the unfolding and the crawl to be over. */
const settle = (page) => page.waitForTimeout(5200);

/** Which of these the note or its snail lies over. */
const covered = (page, selector) => page.evaluate((selector) => {
  const parts = [...document.querySelectorAll('.snail-note.here .snail-card, .snail-note.here .snail-crawl')].map((e) => e.getBoundingClientRect());
  return [...document.querySelectorAll(selector)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width && r.height && parts.some((p) => Math.min(p.right, r.right) - Math.max(p.left, r.left) > 2 && Math.min(p.bottom, r.bottom) - Math.max(p.top, r.top) > 2);
  }).map((el) => el.className || el.tagName);
}, selector);
const clear = async (page, selector, what) => { const on = await covered(page, selector); expect(on.length === 0, `${what} ${on.join(' | ')}`); };
const onScreen = (page) => page.evaluate(() => [...document.querySelectorAll('.snail-card, .snail-crawl')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -3 && r.top >= -3 && r.right <= innerWidth + 3 && r.bottom <= innerHeight + 3; }));
/** A press just off each side of the note reaches the page, not the snail. */
const beside = (page) => page.evaluate(() => {
  const r = document.querySelector('.snail-card').getBoundingClientRect();
  return [[r.left - 6, r.top + r.height / 2], [r.right + 6, r.top + r.height / 2], [r.left + r.width / 2, r.bottom + 6]]
    .every(([x, y]) => !document.elementFromPoint(x, y)?.closest('.snail-layer'));
});

async function open(browser, { reducedMotion, seed, blank } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: reducedMotion ? 'reduce' : 'no-preference', hasTouch: phone, isMobile: phone });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (seed) await page.addInitScript((s) => { if (!localStorage.getItem('prodty.state.v1')) localStorage.setItem('prodty.state.v1', JSON.stringify(s)); }, seed);
  if (!blank) await page.goto(URL_);
  return { context, page, errors };
}

(async () => {
  const browser = await chromium.launch();
  const shot = (page, name) => page.screenshot({ path: `${out}/notes-${size}-${name}.png` });

  // 1. A newcomer: the letter, the first trees, the first board.
  {
    const { context, page, errors } = await open(browser);
    await toParchment(page, { keys: true });
    await page.waitForTimeout(1200);
    expect(!(await page.$(any)), 'nothing while the letter is still unrolling');
    expect(await comes(page, 'letter'), 'the letter’s note comes in the opening');
    await settle(page);
    await shot(page, '01-letter');
    expect((await page.getAttribute('.op-mind', 'placeholder')) === 'essay friday, laundry, call the dentist…', 'the empty letter shows the example');
    expect(await page.evaluate(() => { const m = document.querySelector('.op-mind'); return m.scrollHeight <= m.clientHeight + 2; }), 'the example is not cut off');
    await clear(page, '.op-sheet, .op-bell', 'it keeps off the letter and the bell');
    expect(await onScreen(page), 'it is all on the screen');
    expect(await beside(page), 'a press beside it goes through');
    if (phone) {
      await page.fill('.op-mind', 'a\nb\nc\nd');
      await page.waitForTimeout(700);
      await clear(page, '.op-sheet', 'it stays above a letter that grows');
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForTimeout(900);
      expect(!(await page.$('.snail-note.here')), 'a phone on its side has no room, so it is not shown');
      await page.setViewportSize(viewport);
      expect(await comes(page, 'letter'), 'it is back when the phone is upright');
    }
    await page.fill('.op-mind', SAID);
    await page.press('.op-mind', 'Enter');
    expect(await gone(page), 'sending the first words puts it away');
    await page.waitForSelector('.op', { state: 'detached', timeout: 60000 });
    await page.waitForSelector('.choices .pill', { timeout: 20000 });
    expect(await none(page), 'nothing while he waits for an answer');
    await page.click('.choices .pill >> nth=0');
    await page.waitForSelector('.tree-tag');
    await page.waitForTimeout(1200);
    expect(!(await page.$(any)), 'the leaf’s note does not rush in');
    expect(await comes(page, 'leaf'), 'the leaf’s note comes once the trees are planted');
    await settle(page);
    await shot(page, '02-leaf');
    await clear(page, '.app .taper.sitting, .input-bar, .dialogue p, .embers, .sound', 'it keeps off him, his words and the bar');
    await clear(page, '.tree-tag, .v-leaf', 'it keeps off the signs and the glowing leaves');
    expect(await onScreen(page), 'it is all on the screen');
    expect(await beside(page), 'a press beside it goes through');
    await pressSign(page);
    await page.waitForSelector('.tree-view');
    expect(await gone(page), 'opening a tree puts it away');
    await page.waitForTimeout(600);
    await page.click('.leaf-tag >> nth=0');
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 });
    expect(await comes(page, 'finish'), 'the finishing note comes on a board');
    await settle(page);
    await shot(page, '03-finish');
    const words = await page.textContent('.snail-fold p');
    expect(words.includes(phone ? 'Press the tick.' : 'Press its name.'), 'it names the button this screen has');
    await clear(page, '.board button, .board input, .app .taper, .board-minimap', 'it keeps off every control and him');
    expect(await beside(page), 'a press beside it goes through');
    await page.click('.board-leaf > button');
    expect(await gone(page), 'pressing the leaf’s button puts it away');
    await page.reload();
    await page.waitForSelector('.taper.sitting');
    expect(await none(page), 'a reload brings no finished note back');
    expect(errors.length === 0, `no page errors ${errors.join(' | ')}`);
    await context.close();
  }

  // A small phone: the note makes way for the controls that come and go on a board.
  if (phone) {
    const at = '2026-12-01T12:00:00Z';
    const seed = {
      phase: 'ready', wizardName: null, embers: 0, pending: null, soundOn: false,
      trees: [{ id: 't', name: 'School', color: 'moss', createdAt: at }],
      tasks: [{ id: 'a', treeId: 't', title: 'Essay', createdAt: at, status: 'open', note: 'Chapters one to three. Focus on chapter three.' }],
    };
    const { context, page, errors } = await open(browser, { seed, blank: true });
    await context.addInitScript(() => { if (!localStorage.getItem('prodty.notes.v1')) localStorage.setItem('prodty.notes.v1', '["letter","leaf"]'); });
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(URL_);
    await page.waitForSelector('.tree-tag');
    await page.waitForTimeout(800);
    await pressSign(page);
    await page.waitForSelector('.tree-view');
    await page.waitForTimeout(600);
    await page.click('.leaf-tag >> nth=0');
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 });
    expect(await comes(page, 'finish'), 'small phone: the finishing note comes');
    await settle(page);
    const controls = '.board button, .board textarea, .board-bar, .board-handle, .board-fan-list, .board-tray, .board-minimap, .app .taper';
    const check = async (name, what) => {
      await page.waitForTimeout(900);
      await shot(page, name);
      await clear(page, controls, what);
    };
    await page.locator('.board [data-thing]').first().tap();
    await page.waitForSelector('.board-bar');
    await check('07-small-card', 'small phone: with a card picked out it covers no control');
    await page.getByRole('button', { name: `Back to School` }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Add something' }).tap();
    await page.waitForSelector('.board-fan-list');
    await check('08-small-add', 'small phone: with + open it covers no control');
    await page.getByRole('button', { name: 'Add something' }).tap();
    await page.waitForTimeout(400);
    const paper = await page.evaluate(() => {
      for (let y = innerHeight * 0.55; y > 100; y -= 20) for (let x = 60; x < innerWidth - 60; x += 20) {
        // Clear for 24 px around: a phone moves a tap onto anything close enough to it.
        const free = (dx, dy) => { const el = document.elementFromPoint(x + dx, y + dy); return el && el.closest('.board') && !el.closest('[data-thing], .board-control, button, textarea'); };
        if ([[0, 0], [-24, 0], [24, 0], [0, -24], [0, 24]].every(([dx, dy]) => free(dx, dy))) return { x, y };
      }
    });
    // Two quick taps on empty paper write there.
    await page.touchscreen.tap(paper.x, paper.y);
    await page.waitForTimeout(60);
    await page.touchscreen.tap(paper.x, paper.y);
    await page.waitForFunction(() => document.activeElement?.matches('[data-thing] textarea'), null, { timeout: 5000 });
    await page.keyboard.type('words on the paper');
    expect(await page.evaluate(() => document.activeElement.value === 'words on the paper'), 'small phone: words are being written');
    await check('09-small-write', 'small phone: while writing it covers neither words nor controls');
    await page.keyboard.press('Escape');
    expect(await comes(page, 'finish', 3000), 'small phone: it is back once there is room');
    expect(await page.evaluate(() => document.getAnimations().every((a) => !a.effect.target.closest?.('.snail-layer') || a.playState === 'finished' || a.currentTime > 4800)), 'small phone: it comes back quietly');
    expect(errors.length === 0, `no page errors on a small phone ${errors.join(' | ')}`);
    await context.close();
  }

  // 2. Awake, no trees, never dealt with it. Then with reduced motion.
  for (const reducedMotion of [false, true]) {
    const { context, page, errors } = await open(browser, { reducedMotion, blank: true });
    await awake(page, URL_);
    const how = reducedMotion ? ' (reduced motion)' : '';
    expect(await comes(page, 'letter'), `in the camp the letter’s note comes${how}`);
    if (reducedMotion) {
      expect(await page.evaluate(() => document.getAnimations().every((a) => !a.effect.target.closest?.('.snail-layer'))), 'it simply appears');
    } else {
      await settle(page);
    }
    await shot(page, reducedMotion ? '05-reduced' : '04-camp-letter');
    await clear(page, '.app .taper.sitting, .input-bar, .dialogue p, .embers, .sound', `it keeps off him, his words and the bar${how}`);
    expect((await page.getAttribute('.snail-away', 'aria-label')) === 'Put this note away', 'its button is named');
    expect((await page.textContent('.snail-said')).startsWith('This is a to-do list'), 'it is said politely');
    await page.focus('.input-bar textarea');
    await page.click('.snail-away');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.input-bar')), 'pressing it does not take the keyboard');
    expect(await gone(page, reducedMotion ? 300 : 700), `pressing it puts it away${how}`);
    await page.reload();
    await page.waitForSelector('.taper.sitting');
    expect(await none(page), `it does not come back after a reload${how}`);
    expect(errors.length === 0, `no page errors${how} ${errors.join(' | ')}`);
    await context.close();
  }

  // 3. A camp that was already there gets none, the opening asked for again included.
  {
    const seed = {
      phase: 'ready', wizardName: 'Bill', embers: 40,
      trees: [{ id: 't', name: 'School', color: 'rust', createdAt: '2026-12-01T12:00:00Z' }],
      tasks: [{ id: 'a', treeId: 't', title: 'Essay', createdAt: '2026-12-01T12:00:00Z', status: 'open' }],
      pending: null, soundOn: false,
    };
    const { context, page, errors } = await open(browser, { seed });
    await page.waitForSelector('.tree-tag');
    expect(await none(page), 'no note in an existing camp');
    await pressSign(page);
    await page.waitForSelector('.tree-view');
    await page.waitForTimeout(600);
    await page.click('.leaf-tag >> nth=0');
    await page.waitForSelector('.board[data-ready="true"]', { timeout: 5000 });
    expect(await none(page), 'no note on its boards');
    await page.goto(`${URL_}#opening`);
    await toParchment(page, { keys: true });
    expect(await none(page), 'no note over a replayed opening');
    await shot(page, '06-existing');
    expect(errors.length === 0, `no page errors in an existing camp ${errors.join(' | ')}`);
    await context.close();
  }

  await browser.close();
  if (failures) process.exit(1);
  console.log('all expectations passed');
})().catch((e) => { console.log(`FAIL ${e.stack}`); process.exit(1); });
