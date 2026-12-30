// The opening, at one size: from black to the camp by real presses, and the ways round it.
// usage: node opening.cjs <screenshot folder> <wide|phone>
const { chromium } = require('playwright');
const { toParchment } = require('./walk.cjs');

const out = process.argv[2];
const size = process.argv[3] || 'wide';
const viewport = size === 'phone' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const URL_ = process.env.PRODTY_URL || 'http://localhost:4173/';
const SAID = 'I have to make a menu for Toscana Italian Grill';
let failures = 0;
const expect = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures += 1; };

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('prodty.state.v1')));

/** A simulated Claude that counts what it is asked, and a record of every recording made. */
function spies() {
  window.__asked = [];
  const json = async (turns) => {
    window.__asked.push(turns[turns.length - 1].content);
    await new Promise((r) => setTimeout(r, 600));
    return { speech: 'That sounds like a full plate. Shall I plant a tree for Work?', add: [{ title: 'Make menu', tree: 'Work' }], ask_plant: ['Work'] };
  };
  window.claude = { use: async () => Object.assign(async () => ({ text: '' }), { json }) };
  window.__audio = [];
  const Real = window.Audio;
  window.Audio = function (src) { const a = new Real(src); window.__audio.push(a); return a; };
  const route = AudioContext.prototype.createMediaElementSource;
  AudioContext.prototype.createMediaElementSource = function (el) { el.__opening = true; return route.call(this, el); };
}

async function open(browser, { reducedMotion, noGl, block, seed, hash = '', living, view = viewport } = {}) {
  const context = await browser.newContext({ viewport: view, reducedMotion: reducedMotion ? 'reduce' : 'no-preference', hasTouch: false });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !block) errors.push(m.text()); });
  await page.addInitScript(spies);
  if (living) await page.addInitScript(() => { window.prodtyDrawAnyway = true; });
  if (noGl) await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, o) { return kind === 'webgl2' ? null : get.call(this, kind, o); }; });
  if (seed) await page.addInitScript((s) => { if (!localStorage.getItem('prodty.state.v1')) localStorage.setItem('prodty.state.v1', JSON.stringify(s)); }, seed);
  if (block) await page.route(block, (r) => r.abort());
  await page.goto(URL_ + hash);
  return { context, page, errors };
}

const note = (page) => page.evaluate(() => {
  const el = document.querySelector('.op-hint'), r = el.getBoundingClientRect(), ring = document.querySelector('.op-ring .fill');
  return { on: document.querySelector('.op-hold').classList.contains('on'), text: el.textContent, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, left: +ring.style.strokeDashoffset };
});

(async () => {
  const browser = await chromium.launch();
  const shotTo = (page, name) => page.screenshot({ path: `${out}/opening-${size}-${name}.png` });

  // 1. A first visit, all the way through.
  {
    const { context, page, errors } = await open(browser);
    await shotTo(page, '00-black');
    let n = 1;
    await toParchment(page, {
      onStage: async (name) => {
        if (name === 'glass') {
          await page.waitForTimeout(3500);
          expect(await page.evaluate(() => !document.querySelector('.app, .hud, .valley, .camp')), 'a first visit is the opening and nothing else');
          const first = await note(page);
          expect(first.on && first.inside && first.text === 'Press and hold the lantern', `the note says what to do ${JSON.stringify(first)}`);
          await page.mouse.down(); await page.waitForTimeout(1000);
          const held = await note(page);
          await page.mouse.up(); await page.waitForTimeout(200);
          const let_go = await note(page);
          expect(held.text === 'Keep holding' && held.left < 0.95, `the ring fills while it is held ${JSON.stringify(held)}`);
          expect(let_go.text === 'Hold it a little longer', 'letting go early says how to go on');
        }
        await shotTo(page, `${String(n++).padStart(2, '0')}-${name}`);
      },
    });
    await page.waitForTimeout(3000);
    await shotTo(page, '40-parchment');
    let s = await saved(page);
    expect(s.phase === 'ready' && s.wizardName === null, 'at the parchment he is awake and unnamed');
    expect(await page.evaluate(() => window.__audio.every((a) => a.__opening || a.paused)), 'the app music has not started');
    await page.fill('.op-mind', '   ');
    await page.press('.op-mind', 'Enter');
    expect((await page.evaluate(() => document.querySelector('.op').dataset.at)) === 'write', 'spaces alone are not sent');
    await page.fill('.op-mind', SAID);
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    await page.waitForTimeout(500);
    expect((await page.inputValue('.op-mind')) === SAID, 'turning the screen keeps what was written');
    await page.setViewportSize(viewport);
    await page.waitForTimeout(2500);
    await shotTo(page, '41-written');
    await page.evaluate(() => { const f = document.querySelector('.op-sheet'); f.requestSubmit(); f.requestSubmit(); });
    await page.waitForTimeout(5000);
    await shotTo(page, '42-lighter');
    await page.waitForSelector('.op.leaving', { timeout: 30000 });
    for (let i = 0; i < 24 && (await page.$('.op')); i++) {
      await shotTo(page, `50-handover-${String(i).padStart(2, '0')}`);
      await page.waitForTimeout(350);
    }
    await page.waitForSelector('.op', { state: 'detached', timeout: 30000 });
    await page.waitForSelector('.choices .pill', { timeout: 20000 });
    await page.waitForTimeout(800);
    await shotTo(page, '60-camp');
    const asked = await page.evaluate(() => window.__asked);
    expect(asked.length === 1 && asked[0].includes(SAID), 'what was written reaches him, once');
    expect(await page.evaluate(() => !!document.querySelector('.ember-count') && !!document.querySelector('.sound')), 'the ember count and sound sign are there with the camp');
    expect(await page.evaluate(() => window.__audio.filter((a) => a.__opening).every((a) => a.paused) && window.__audio.some((a) => !a.__opening && !a.paused)), 'the opening’s sounds have stopped and the app’s play');

    await page.reload();
    await page.waitForSelector('.taper.sitting');
    expect(!(await page.$('.op')), 'a later visit goes straight to the camp');
    expect(await page.evaluate(() => !performance.getEntriesByType('resource').some((r) => /assets\/(play|page)-|art\/opening/.test(r.name))), 'a later visit downloads none of the opening');
    expect(errors.length === 0, `no page errors ${errors.join(' | ')}`);
    await context.close();
  }

  // 2. Without WebGL; leaving at the parchment.
  {
    const { context, page, errors } = await open(browser, { noGl: true });
    await toParchment(page, { onStage: async (name) => { if (name === 'after-4') await shotTo(page, '70-nogl'); } });
    await page.waitForTimeout(3000);
    await shotTo(page, '71-nogl-parchment');
    await page.reload();
    await page.waitForSelector('.taper.sitting');
    expect(!(await page.$('.op')), 'reloading after the parchment goes to the camp');
    expect(errors.length === 0, `no page errors without WebGL ${errors.join(' | ')}`);
    await context.close();
  }

  // 3. Asked for again over a camp that is there, by keyboard alone, with reduced motion.
  {
    const seed = {
      phase: 'ready', wizardName: 'Bill', embers: 40,
      trees: [{ id: 't', name: 'School', color: 'rust', createdAt: '2026-12-01T12:00:00Z' }],
      tasks: [{ id: 'a', treeId: 't', title: 'Essay', createdAt: '2026-12-01T12:00:00Z', status: 'open' }],
      pending: null, soundOn: false,
    };
    const { context, page, errors } = await open(browser, { reducedMotion: true, seed, hash: '#opening' });
    await page.waitForSelector('.op');
    expect(await page.evaluate(() => location.hash === ''), '#opening is taken out of the address');
    // the hidden button, as a keyboard reaches it: held like the note says, then as single presses
    await page.waitForSelector('.op[data-at="glass"]');
    await page.focus('.op-breathe');
    await page.keyboard.down(' '); await page.waitForTimeout(1200);
    expect((await note(page)).left < 0.9, 'holding space on the button fills the ring');
    await page.keyboard.up(' ');
    await toParchment(page, { keys: true });
    await page.waitForFunction(() => document.activeElement?.classList.contains('op-mind'), null, { timeout: 20000 });
    await shotTo(page, '80-reduced-parchment');
    expect(JSON.stringify(await saved(page)) === JSON.stringify(seed), '#opening leaves the camp as it was');
    await page.keyboard.type(SAID);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.op', { state: 'detached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await shotTo(page, '81-reduced-camp');
    const s = await saved(page);
    expect(s.wizardName === 'Bill' && s.embers === 40 && s.tasks.some((t) => t.id === 'a'), 'his name and what was there are kept');
    expect((await page.evaluate(() => window.__asked.length)) === 1, 'what is told in a replay is a real message');
    expect(errors.length === 0, `no page errors with reduced motion ${errors.join(' | ')}`);
    await context.close();
  }

  // 4. Words sent while he is still thinking are not lost to a reload, and do not show in another tab.
  {
    const { context, page, errors } = await open(browser, { seed: { phase: 'ready', wizardName: null, embers: 0, trees: [], tasks: [], pending: null, soundOn: false } });
    await context.addInitScript(() => { window.claude = { use: async () => Object.assign(async () => ({ text: '' }), { json: () => new Promise(() => {}) }) }; });
    await page.reload();
    await page.fill('textarea', SAID);
    await page.press('textarea', 'Enter');
    const other = await context.newPage();
    await other.goto(URL_);
    await other.waitForSelector('textarea');
    await other.waitForTimeout(800);
    expect((await other.inputValue('textarea')) === '', 'another tab does not show what this one is waiting on');
    await other.close();
    const back = (said) => page.waitForFunction((s) => document.querySelector('textarea')?.value === s, said, { timeout: 10000 });
    await page.reload();
    await back(SAID);
    await page.reload();
    await back(SAID);
    expect(true, 'what he never took in is back in the box after a reload, unsent');
    await page.fill('textarea', '');
    await page.reload();
    await page.waitForSelector('textarea');
    await page.waitForTimeout(800);
    expect((await page.inputValue('textarea')) === '', 'clearing the box lets the words go');
    expect(errors.length === 0, `no page errors with words kept ${errors.join(' | ')}`);
    await context.close();
  }

  // 5. Fire paintings that are slow to come: the breath waits for them, then does without them.
  {
    const { context, page, errors } = await open(browser, {});
    await page.route(/art\/opening\/fire-(wide|phone)(-d)?\.webp/, () => {});
    await page.reload();
    await page.waitForSelector('.op[data-at="glass"]', { timeout: 20000 });
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(6000);
    expect((await page.evaluate(() => document.querySelector('.op').dataset.at)) === 'glass', 'the ember does not catch before the fire is there');
    await shotTo(page, '91-waiting');
    await page.waitForSelector('.op[data-at="after"]', { timeout: 40000 });
    expect(true, 'after a while it goes on with the still pictures');
    await page.mouse.up();
    expect(errors.length === 0, `no page errors while waiting ${errors.join(' | ')}`);
    await context.close();
  }

  // 6. Things that fail to load.
  {
    const { context, page } = await open(browser, { block: '**/assets/play-*.js' });
    await page.waitForSelector('textarea', { timeout: 20000 });
    expect(!!(await page.$('.taper.sitting')), 'without the opening’s file they get the camp');
    await context.close();
    const second = await open(browser, { block: '**/art/opening/**' });
    await second.page.waitForSelector('.op[data-at="write"]', { timeout: 20000 });
    await second.page.waitForTimeout(3000);
    await shotTo(second.page, '90-no-pictures');
    expect(second.errors.length === 0, 'without its pictures they get the parchment');
    await second.context.close();
  }

  // 7. The living page, small because there is no graphics card here: it takes over from the sheets, lights, and hands over to the dark.
  {
    const view = size === 'phone' ? { width: 260, height: 460 } : { width: 460, height: 288 };
    const { context, page, errors } = await open(browser, { living: true, view });
    await page.waitForSelector('.op-leaf.live', { timeout: 90000 });
    await page.waitForTimeout(1500);
    await shotTo(page, '95-living');
    await page.mouse.move(view.width / 2, view.height / 2);
    await page.mouse.down();
    await page.waitForSelector('.op[data-at="after"]', { timeout: 90000 });
    await page.mouse.up();
    await page.waitForTimeout(6000);
    await shotTo(page, '96-living-lit');
    await page.waitForFunction(() => document.querySelector('.op-leaf').hidden, null, { timeout: 120000 });
    expect(errors.length === 0, `no page errors on the living page ${errors.join(' | ')}`);
    await context.close();
  }

  // 8. The drawing fails while it is being made: the sheets stay, and still light. And presses with no hold at all add up.
  {
    const { context, page } = await open(browser, { living: true, block: 'nothing' });
    await page.waitForFunction(() => { const c = document.querySelector('.op-page'); return c && c.width !== 300; }, null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => document.querySelector('.op-page').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await page.waitForTimeout(4000);
    expect(await page.evaluate(() => !document.querySelector('.op-leaf').classList.contains('live') && document.querySelector('.op-bare').classList.contains('on')), 'when the drawing is lost the still sheets stay');
    for (let i = 0; i < 9 && (await page.evaluate(() => document.querySelector('.op').dataset.at)) === 'glass'; i++) { await page.evaluate(() => document.querySelector('.op-breathe').click()); await page.waitForTimeout(3000); }
    expect((await page.evaluate(() => document.querySelector('.op').dataset.at)) === 'after', 'slow single presses light it in the end');
    await context.close();
  }

  await browser.close();
  if (failures) process.exit(1);
  console.log('all expectations passed');
})().catch((e) => { console.log(`FAIL ${e.stack}`); process.exit(1); });
