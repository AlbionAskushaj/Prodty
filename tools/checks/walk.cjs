// Not a check: walking the opening by real presses, or starting past it.
const at = (page) => page.evaluate(() => document.querySelector('.op')?.dataset.at ?? null);

/** From the cold lantern to the parchment. Holds to breathe, then presses through the silences. */
async function toParchment(page, { keys = false, onStage } = {}) {
  await page.waitForSelector('.op[data-at="glass"]', { timeout: 40000 });
  const { width, height } = page.viewportSize();
  const down = () => (keys ? page.keyboard.down(' ') : page.mouse.down());
  const up = () => (keys ? page.keyboard.up(' ') : page.mouse.up());
  if (!keys) await page.mouse.move(width / 2, height / 2);
  if (onStage) await onStage('glass');
  await down();
  if (onStage) { await page.waitForTimeout(1600); await onStage('breathing'); }
  await page.waitForSelector('.op[data-at="after"]', { timeout: 60000 });
  await up();
  let n = 0;
  const end = Date.now() + 120000;
  while ((await at(page)) === 'after' && Date.now() < end) {
    await down(); await page.waitForTimeout(60); await up();
    await page.waitForTimeout(1100);
    n += 1;
    if (onStage) await onStage(`after-${n}`);
  }
  await page.waitForSelector('.op[data-at="write"]', { timeout: 10000 });
}

/** A camp where he is already awake, for the checks that are about something else. */
async function awake(page, url) {
  await page.goto(`${url}#reset`);
  await page.waitForSelector('.op');
  await page.evaluate(() => {
    localStorage.setItem('prodty.state.v1', JSON.stringify({ phase: 'ready', wizardName: null, embers: 0, trees: [], tasks: [], pending: null, soundOn: true }));
    localStorage.setItem('prodty.log.v1', JSON.stringify([{ at: new Date().toISOString(), type: 'wizard_woken' }]));
  });
  await page.reload();
  await page.waitForSelector('.taper.sitting');
}

module.exports = { toParchment, awake };
