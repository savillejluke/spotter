import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 412, height: 915 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
const room = 'fc' + Date.now();
const open = async (clip, fresh) => {
  await p.goto('http://localhost:8765/watch.html?src=clips/' + clip + '&loop=1&auto=1&delegate=CPU&room=' + room + (fresh ? '&fresh=1' : ''));
  await p.waitForFunction('window.spotter && window.spotter.view().some((v) => v.p)', null, { timeout: 60000 });
};
const snap = () => p.evaluate(() => ({ mode: window.spotter.faceMode(), view: window.spotter.view().map((v) => v.p && v.p.name), people: window.spotter.session.d.people.map((x) => [x.name, x.anon ? 'anon' : 'named', (x.faces || []).length, x.sig ? 'sig' : 'nosig']) }));
const nextDay = () => p.evaluate(() => { const s = window.spotter.session; s.d.sigDay = 'yesterday'; s.save(); });

await open('g_shoulder_press_10.webm', true);
await p.click('.chip');
await p.fill('.sheet input', 'Jake');
await p.dispatchEvent('.sheet input', 'change');
await p.waitForTimeout(9000);
console.log('day 1, named once:', JSON.stringify(await snap()));
await p.screenshot({ path: process.argv[2] });
await nextDay();

await open('g_shoulder_press_12.webm', false);
for (let i = 0; i < 5; i++) { await p.waitForTimeout(3000); console.log('day 2, same guy, other clip:', JSON.stringify(await snap())); }
await nextDay();

await open('g_barbell_biceps_curl_42.webm', false);
for (let i = 0; i < 4; i++) { await p.waitForTimeout(3000); console.log('day 3, different guy:', JSON.stringify(await snap())); }

await p.evaluate(() => { const s = window.spotter.session; const j = s.d.people.find((x) => x.name === 'Jake'); j.sig = { shirt: [200, 200, 200], legs: null }; for (const x of s.d.people) if (x !== j) x.sig = null; s.d.people = s.d.people.filter((x) => x === j); s.save(); });
await p.goto('http://localhost:8765/watch.html?src=clips/g_lateral_raise_11.webm&loop=1&auto=1&delegate=CPU&room=' + room);
await p.waitForFunction('window.spotter && window.spotter.view().some((v) => v.p)', null, { timeout: 60000 });
for (let i = 0; i < 5; i++) { await p.waitForTimeout(3000); console.log('same clothes as Jake, different face:', JSON.stringify(await snap())); }
await b.close();
