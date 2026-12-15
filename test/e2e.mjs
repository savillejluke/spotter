import { chromium } from 'playwright';
const [, , src, shotDir, broker] = process.argv;
const b = broker ? '&broker=' + encodeURIComponent(broker) : '';
const browser = await chromium.launch();
const ctxA = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
const ctxB = broker ? await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 }) : ctxA;
const watch = await ctxA.newPage();
const board = await ctxB.newPage();
for (const [n, p] of [['watch', watch], ['board', board]]) {
  p.on('pageerror', (e) => console.log(n, 'pageerror', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log(n, 'console', m.text()); });
}
await watch.goto('http://localhost:8765/watch.html?fresh=1&room=test1234&delegate=CPU&auto=1&loop=1&src=' + encodeURIComponent(src) + b);
await board.goto('http://localhost:8765/index.html?room=test1234' + b);
await watch.waitForFunction('window.spotter', null, { timeout: 60000 });
const t0 = Date.now();
let last = '';
while (Date.now() - t0 < +(process.env.SECS || 30) * 1000) {
  await watch.waitForTimeout(1000);
  const s = await watch.evaluate(() => JSON.stringify({ view: window.spotter.view().map((v) => [v.p ? v.p.name : null, v.l && v.l.live()]), sets: window.spotter.session.d.sets.map((x) => [x.move, x.reps]), st: document.getElementById('status').textContent }));
  if (s !== last) { console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', s); last = s; }
}
await watch.screenshot({ path: shotDir + '/watch.png' });
await board.screenshot({ path: shotDir + '/board.png' });
console.log('board state', await board.evaluate(() => JSON.stringify({ sets: window.board.state && window.board.state.sets.length, people: window.board.state && window.board.state.people.map((p) => p.name), live: window.board.live && window.board.live.live, status: document.getElementById('status').textContent })));
await browser.close();
