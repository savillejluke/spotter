import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const room = 'pa' + Date.now();
const tail = '&broker=ws://localhost:1884&room=' + room;
const main = await (await b.newContext({ viewport: { width: 412, height: 915 } })).newPage();
const aux = await (await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true })).newPage();
for (const [n, x] of [['main', main], ['aux', aux]]) x.on('pageerror', (e) => console.log(n, 'ERR', e.message));
await aux.goto('http://localhost:8765/watch.html?aux=1&src=clips/plates.webm&loop=1&auto=1&fresh=1' + tail);
await aux.waitForFunction(() => document.getElementById('video').videoWidth > 0 && document.getElementById('video').currentTime > 0.3, null, { timeout: 30000 });
await aux.click('#btnZones');
await aux.click('text=Add a plate-loaded machine');
const box = await aux.evaluate(() => { const v = document.getElementById('video'); const r = document.getElementById('overlay').getBoundingClientRect(); const s = Math.min(r.width / v.videoWidth, r.height / v.videoHeight); const ox = r.left + (r.width - v.videoWidth * s) / 2; const oy = r.top + (r.height - v.videoHeight * s) / 2; return { x0: ox + 18 * s, y0: oy + 32 * s, x1: ox + 164 * s, y1: oy + 178 * s }; });
await aux.mouse.move(box.x0, box.y0);
await aux.mouse.down();
await aux.mouse.move((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, { steps: 4 });
await aux.mouse.move(box.x1, box.y1, { steps: 4 });
await aux.mouse.up();
await aux.waitForSelector('text=Weight zone', { timeout: 5000 });
const seek = (t) => aux.waitForFunction((t) => { const c = document.getElementById('video').currentTime; return c > t && c < t + 1; }, t, { timeout: 60000, polling: 100 });
for (const [t, w] of [[1.5, 0], [8, 180], [24, 360]]) {
  await seek(t);
  await aux.fill('.stepper input', String(w));
  await aux.dispatchEvent('.stepper input', 'change');
  await aux.click('text=The machine is loaded with this right now');
}
await aux.click('text=Done');
await main.goto('http://localhost:8765/watch.html?src=clips/g_squat_10.webm&loop=1&auto=1&delegate=CPU&fresh=1&nofaces=1&day=legs' + tail);
await main.waitForFunction(() => window.spotter && window.spotter.view().some((v) => v.l && v.l.live() && v.l.live().reps >= 3), null, { timeout: 90000 });
for (let i = 0; i < 14; i++) {
  await main.waitForTimeout(2000);
  const a = await aux.evaluate(() => { const z = window.spotter.session.d.zones[0]; return window.spotter.zstate.get(z.id).w; });
  const m = await main.evaluate(() => window.spotter.session.d.people.map((x) => x.weight + ':' + (x.weightSrc || '')).join(','));
  console.log('aux reads', a, '| main has', m);
}
console.log('main people:', JSON.stringify(await main.evaluate(() => window.spotter.session.d.people.map((x) => [x.name, x.weight, x.weightSrc]))));
await main.evaluate(() => document.getElementById('video').pause());
await main.waitForFunction(() => window.spotter.session.d.sets.length > 0, null, { timeout: 30000 });
console.log('main sets:', JSON.stringify(await main.evaluate(() => window.spotter.session.d.sets.map((x) => [window.spotter.session.moveName(x.move), x.weight, x.reps]))));
await b.close();
