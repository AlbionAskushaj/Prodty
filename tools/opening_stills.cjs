// Draws the opening's four still sheets (bare and lit, wide and phone) from the living page itself.
// They are up while the page is being made, and instead of it where it cannot run.
// usage, from the repository root, after changing app/src/opening/drawn/: node tools/opening_stills.cjs [wide|phone]
const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));

const app = path.join(__dirname, '../app');
const PORT = 4187;
const SHEETS = { wide: [1440, 900, 1.5], phone: [390, 844, 2.7] };

(async () => {
  const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: app, stdio: 'ignore', detached: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    await Promise.all((process.argv[2] ? [process.argv[2]] : Object.keys(SHEETS)).map(async (name) => {
      const [w, h, d] = SHEETS[name];
      const page = await browser.newPage();
      page.on('pageerror', (e) => console.log(name, String(e)));
      page.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text().slice(0, 400)); });
      for (let i = 0; i < 40; i++) { try { await page.goto(`http://localhost:${PORT}/tsconfig.json`); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
      const got = await page.evaluate(async ([w, h, d]) => {
        const { drawPage } = await import('/src/opening/drawn/page.ts');
        const { NEAR } = await import('/src/opening/rules.ts');
        const canvas = document.createElement('canvas');
        const p = await drawPage(canvas, async () => {});
        p.size(w, h, d);
        p.look(NEAR * NEAR * (3 - 2 * NEAR), 0);
        const out = {};
        for (const [name, v] of Object.entries({ bare: [-0.25, 1, 0, 0], lit: [4, 0.25, 1, 0.16] })) {
          [p.out.uReach.value, p.out.uDim.value, p.U.uOn.value, p.U.uLamp.value] = v;
          p.U.uFog.value = 0.4;
          p.U.uEmber.value = 0.6;
          p.frame(12, 0);
          out[name] = canvas.toDataURL('image/webp', 0.8).split(',')[1];
        }
        return { out, wick: p.wickAt() };
      }, [w, h, d]);
      for (const [k, v] of Object.entries(got.out)) {
        const file = path.join(app, `public/art/opening/page-${name}-${k}.webp`);
        fs.writeFileSync(file, Buffer.from(v, 'base64'));
        console.log(file, Math.round(fs.statSync(file).size / 1024), 'KB');
      }
      const [x, y, t] = got.wick;
      console.log(`${name}: in art.ts, wick [${(x / 2 + 0.5).toFixed(4)}, ${(0.5 - y / 2).toFixed(4)}], flame ${(t / 2).toFixed(3)}`);
    }));
  } finally {
    await browser.close();
    process.kill(-server.pid);
  }
})().catch((e) => { console.log(e); process.exit(1); });
