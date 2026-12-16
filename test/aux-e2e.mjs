import { chromium } from 'playwright';
const broker = '&broker=' + encodeURIComponent('ws://localhost:1884');
const room = 'aux' + Date.now();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const main = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage();
const aux = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage();
for (const [n, p] of [['main', main], ['aux', aux]]) p.on('pageerror', (e) => console.log(n, 'pageerror', e.message));
await main.goto('http://localhost:8765/watch.html?fresh=1&auto=1&loop=1&nofaces=1&delegate=CPU&src=clips/g_shoulder_press_10.webm&room=' + room + broker);
await aux.goto('http://localhost:8765/watch.html?aux=1&fresh=1&auto=1&loop=1&src=clips/g_tricep_pushdown_39.webm&room=' + room + broker);
await aux.waitForFunction('window.spotter && document.getElementById("start").style.display === "none"', null, { timeout: 30000 });
await aux.evaluate(() => { const s = window.spotter.session; s.d.zones.push({ id: 'z1', kind: 'stack', name: 'Cable stack', x: 905 / 1280, y: 440 / 720, w: 121 / 1280, h: 280 / 720, plates: 0, first: 0, step: 5, cal: [{ f: 0.25, w: 30 }, { f: 0.625, w: 75 }], ex: [] }); s.save(); });
for (let i = 0; i < 9; i++) {
  await main.waitForTimeout(3000);
  const m = await main.evaluate(() => ({ people: window.spotter.session.d.people.map((p) => [p.name, p.weight, p.weightSrc]), live: window.spotter.view().map((v) => v.l && v.l.live() && v.l.live().reps), pending: window.spotter.pending.length }));
  const a = await aux.evaluate(() => { const st = window.spotter.zstate.get('z1'); return { w: st && st.w, status: document.getElementById('status').textContent }; });
  console.log(JSON.stringify({ m, a }));
}
await aux.screenshot({ path: process.argv[2] });
await browser.close();
