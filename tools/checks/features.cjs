const { chromium } = require('playwright');
const { awake } = require('./walk.cjs');
const { pressSign } = require('./press.cjs');
const out = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const say = async (t) => { await page.fill('textarea', t); await page.keyboard.press('Enter'); };
  const settle = async (ms = 900) => { await page.waitForTimeout(ms); await page.locator('.dialogue').click(); await page.waitForTimeout(350); };

  // 1. Fresh start, plant a tree, finish a task by tapping its leaf: the ember should fly, then the count rise.
  await awake(page, process.env.PRODTY_URL || 'http://localhost:4173/'); await page.waitForTimeout(900);
  await settle(2200);
  await say('call grandma, book dentist, water the plants'); await settle(1100);
  await page.click('.choices .pill.solid'); await settle(1500);
  await pressSign(page); await page.waitForTimeout(700);
  // Done is on the leaf's board now, where the ember count is not drawn, so no count is read mid-flight on this
  // path. The embers in the air are counted, and the landed count is read at the tree after Back. The count
  // is still watched mid-flight in scenario 2 below.
  await page.click('.leaf-tag >> nth=0'); await page.waitForSelector('.board[data-ready="true"]'); await page.waitForTimeout(500);
  await page.click('.board-leaf button'); await page.getByRole('button', { name: 'Done', exact: true }).click();
  // Taper walks into view first, so wait for the ember to be in the air.
  await page.waitForSelector('.flying-ember', { state: 'attached', timeout: 5000 }); await page.waitForTimeout(100);
  const mid = await page.evaluate(() => ({ flying: document.querySelectorAll('.flying-ember').length, count: 'not on the board' }));
  await page.screenshot({ path: `${out}/1-ember-in-flight.png` });
  await page.waitForFunction(() => /Finished/.test(document.querySelector('.board-leaf button').getAttribute('aria-label') || document.querySelector('.board-leaf button').textContent), null, { timeout: 8000 });
  await page.getByRole('button', { name: /^Back to/ }).click(); await page.waitForSelector('.tree-view'); await page.waitForTimeout(1500);
  const after = await page.evaluate(() => ({ flying: document.querySelectorAll('.flying-ember').length, count: document.querySelector('.ember-count').textContent.trim() }));
  console.log('tap in tree view  | mid-flight:', JSON.stringify(mid), '| landed:', JSON.stringify(after));

  // 2. Back at camp, finish one by telling him: the ember flies from the tree to his lantern.
  await page.click('.camp-sign'); await settle();
  await say('done book dentist'); await page.waitForTimeout(820);
  const mid2 = await page.evaluate(() => ({ flying: document.querySelectorAll('.flying-ember').length, count: document.querySelector('.ember-count').textContent.trim() }));
  await page.screenshot({ path: `${out}/2-ember-at-camp.png` });
  await page.waitForTimeout(1700);
  const after2 = await page.evaluate(() => document.querySelector('.ember-count').textContent.trim());
  console.log('told him at camp  | mid-flight:', JSON.stringify(mid2), '| landed count:', after2);

  // 3. Poses: speaking while his text types, sipping on his own timer.
  await say('hello'); await page.waitForTimeout(700);
  const speaking = await page.evaluate(() => document.querySelector('.taper.sitting').className);
  console.log('while he speaks   |', speaking.match(/pose-\w+/)[0]);
  await settle(); await page.screenshot({ path: `${out}/3-resting.png` });

  // 4. Months later: many embers and many lit days. Lit windows, constellations, a big light.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('prodty.state.v1')); s.embers = 900; localStorage.setItem('prodty.state.v1', JSON.stringify(s));
    const log = JSON.parse(localStorage.getItem('prodty.log.v1'));
    for (let d = 1; d <= 16; d++) log.unshift({ at: new Date(Date.now() - d * 86400000).toISOString(), type: 'task_done' });
    localStorage.setItem('prodty.log.v1', JSON.stringify(log));
  });
  await page.reload(); await settle(1800);
  const later = await page.evaluate(() => ({
    windows: document.querySelectorAll('.window-lit').length, lines: document.querySelectorAll('.constellations line').length,
    brightStars: document.querySelectorAll('.constellations path').length, toCome: document.querySelectorAll('.constellations circle').length,
    smallStars: document.querySelectorAll('.stars i').length, beacon: document.querySelectorAll('.beacon').length,
  }));
  console.log('months later      |', JSON.stringify(later));
  await page.screenshot({ path: `${out}/4-months-later.png` });
  // Earned stars can really be seen: the pixels where each one is change when it is taken away.
  const STARS = '.stars i, .constellations path';
  for (const [size, width, height] of [['phone', 390, 844], ['wide', 1440, 900]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(900);
    const shot = () => page.screenshot({ scale: 'css', animations: 'disabled' }).then((b) => b.toString('base64'));
    const boxes = await page.locator(STARS).evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
    const shown = await shot();
    const hide = await page.addStyleTag({ content: `.stars i, .constellations path { visibility: hidden !important; }` });
    const without = await shot();
    await hide.evaluate((e) => e.remove());
    const seen = await page.evaluate(async ([a, b, stars]) => {
      const pixels = async (data) => {
        const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g;
      };
      const [one, two] = [await pixels(a), await pixels(b)];
      return stars.filter(([x, y, w, h]) => {
        const read = (g) => g.getImageData(Math.floor(x), Math.floor(y), Math.ceil(w) + 1, Math.ceil(h) + 1).data;
        const [p, q] = [read(one), read(two)];
        return p.some((v, i) => Math.abs(v - q[i]) > 60);
      }).length;
    }, [shown, without, boxes]);
    // One or two may sit under the count or the sound button.
    const ok = boxes.length > 0 && seen >= boxes.length * 0.9;
    if (!ok) process.exitCode = 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${size}: earned stars can be seen (${seen} of ${boxes.length})`);
  }
  const sounds = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/audio/')).map((r) => r.name.split('/').pop()));
  console.log('sound files loaded:', sounds.join(', '));
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})();
