import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 412, height: 915 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:8765/watch.html?src=clips/g_tricep_pushdown_39.webm&loop=1&auto=1&delegate=CPU&fresh=1&nofaces=1&room=zt' + Date.now());
await p.waitForFunction('window.spotter && window.spotter.view().length > 0', null, { timeout: 60000 });
await p.evaluate(() => {
  const s = window.spotter.session;
  s.d.zones.push({ id: 'z1', kind: 'stack', name: 'Stack', x: 905 / 1280, y: 440 / 720, w: 121 / 1280, h: 280 / 720, plates: 12, first: 10, step: 10, cal: [], ex: [] });
  s.save();
});
for (let i = 0; i < 8; i++) {
  await p.waitForTimeout(4000);
  const r = await p.evaluate(() => {
    const s = window.spotter.session;
    const st = window.spotter.zstate.get('z1');
    return { people: s.d.people.map((x) => [x.name, x.weight, x.weightSrc]), sets: s.d.sets.map((x) => [x.move, x.weight, x.reps]), zw: st ? st.w : null, f: st && st.reader.last, status: document.getElementById('status').textContent, live: window.spotter.view().map((v) => v.l && v.l.live()) };
  });
  console.log(JSON.stringify(r));
}
await p.screenshot({ path: process.argv[2] || 'zone.png' });
await p.click('#btnZones');
await p.waitForTimeout(400);
await p.screenshot({ path: (process.argv[2] || 'zone.png').replace('.png', '-sheet.png') });
await p.click('text=Stack · stack');
await p.waitForTimeout(900);
await p.screenshot({ path: (process.argv[2] || 'zone.png').replace('.png', '-zone.png') });
await b.close();
