import { chromium } from 'playwright';
const shotDir = process.argv[2];
const broker = 'ws://localhost:1884';
const b = '&broker=' + encodeURIComponent(broker);
const browser = await chromium.launch();
const ctxA = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 1 });
const ctxB = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
const watch = await ctxA.newPage();
const board = await ctxB.newPage();
for (const [n, p] of [['watch', watch], ['board', board]]) {
  p.on('pageerror', (e) => console.log(n, 'pageerror', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log(n, 'console', m.text()); });
}
await watch.goto('http://localhost:8765/watch.html?fresh=1&room=duo1&delegate=CPU&src=clips/duo.webm' + b);
await watch.evaluate(() => { const s = window.spotter.session; s.addPerson('Jake', 'shirtless, black shorts'); s.addPerson('Mike', 'black tank top'); s.d.cfg.numPoses = 3; s.save(); });
await watch.click('#btnStart');
await board.goto('http://localhost:8765/index.html?room=duo1' + b);
const t0 = Date.now();
let last = '';
let sent = false;
while (Date.now() - t0 < 42000) {
  await watch.waitForTimeout(1000);
  const s = await watch.evaluate(() => JSON.stringify({ view: window.spotter.view().map((v) => [v.p ? v.p.name : null, v.l && v.l.live() ? v.l.live().move + ' ' + v.l.live().reps : null]), sets: window.spotter.session.d.sets.map((x) => [window.spotter.session.person(x.pid).name, x.move, x.reps, x.weight]), people: window.spotter.session.d.people.map((p) => p.name + ':' + p.weight) }));
  if (s !== last) { console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', s); last = s; }
  if (!sent && Date.now() - t0 > 9000) {
    sent = true;
    await watch.screenshot({ path: shotDir + '/duo-watch.png' });
    await board.click('#btnMe');
    await board.click('.sheet .bubble:has-text("Jake")');
    await board.fill('.sheet .stepper input', '35');
    await board.dispatchEvent('.sheet .stepper input', 'change');
    await board.click('.sheet .btn:has-text("Set my weight")');
    await board.waitForTimeout(300);
    await board.screenshot({ path: shotDir + '/duo-board-sheet.png' });
    await board.click('.sheet .iconbtn');
  }
}
await board.screenshot({ path: shotDir + '/duo-board.png' });
await board.click('.bubble:has-text("Feed")');
await board.screenshot({ path: shotDir + '/duo-feed.png' });
console.log('board', await board.evaluate(() => JSON.stringify({ sets: window.board.state && window.board.state.sets.map((s) => s.slice(2, 5)), people: window.board.state && window.board.state.people.map((p) => p.name + ':' + p.weight), status: document.getElementById('status').textContent })));
const late = await ctxB.newPage();
await late.goto('http://localhost:8765/index.html?room=duo1' + b);
await late.waitForTimeout(2500);
console.log('late joiner', await late.evaluate(() => JSON.stringify({ sets: window.board.state && window.board.state.sets.length })));
await browser.close();
