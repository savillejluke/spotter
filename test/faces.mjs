import { chromium } from 'playwright';
import fs from 'fs';
const args = process.argv.slice(2);
const k = Number(args[0]); const up = Number(args[1]); const outDir = args[2]; const clips = args.slice(3);
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:8765/test/faces.html');
await p.waitForFunction('window.ok');
const all = {};
for (const c of clips) {
  const r = await p.evaluate(([c, k, up]) => window.run('/clips/' + c, k, up), [c, k, up]);
  all[c] = r.out;
  if (r.chipUrl && outDir) fs.writeFileSync(outDir + '/' + c.replace('.webm', '') + '.jpg', Buffer.from(r.chipUrl.split(',')[1], 'base64'));
  console.log(c, 'poses', r.seen, 'tried', r.tried, 'faces', r.out.length, 'io', r.out.map((o) => o.io).slice(0, 4).join(','), r.backend);
}
fs.writeFileSync(outDir + '/desc.json', JSON.stringify(all));
await b.close();
