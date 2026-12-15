import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
const [, , clipsDir, outDir, ...names] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const list = names.length ? names : fs.readdirSync(clipsDir).filter((f) => f.endsWith('.webm'));
for (const f of list) {
  const out = path.join(outDir, f.replace('.webm', '.json'));
  if (fs.existsSync(out)) continue;
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto('http://localhost:8765/test/extract.html?n=2&fps=15&src=/clips/' + f);
  await page.waitForFunction('window.ready === true');
  const r = await page.evaluate(() => window.run());
  fs.writeFileSync(out, JSON.stringify(r));
  console.log(f, r.frames.length, 'frames', r.ms.toFixed(0), 'ms/frame', 'poses', r.frames.filter((x) => x.poses.length).length);
  await page.close();
}
await browser.close();
