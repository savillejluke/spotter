import { StackReader, SnapReader, stackWeight, snapVector, snapClassify, STACK_W, STACK_H, SNAP_N } from '../js/zones.js';
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
function plateTex(r, M) { const ph = STACK_H / M; return (r % ph) < 1.5 ? 95 : 42; }
function stackFrame(M, k, d, light) {
  const g = new Uint8Array(STACK_W * STACK_H);
  const boundary = Math.round(k * STACK_H / M);
  for (let r = 0; r < STACK_H; r++) for (let x = 0; x < STACK_W; x++) {
    let v;
    if (r < boundary) v = r + d < boundary ? plateTex(r + d, M) : (x % 6 < 2 ? 150 : 110);
    else v = plateTex(r, M);
    g[r * STACK_W + x] = Math.max(0, Math.min(255, v * light + (rnd() - 0.5) * 8));
  }
  return g;
}
let ok = 0, bad = 0;
const fails = [];
for (const M of [10, 12, 15, 18, 20]) for (let k = 1; k < M; k++) {
  const rd = new StackReader();
  for (let i = 0; i < 60; i++) {
    const t = i * 0.2;
    const d = Math.round(34 * (0.5 - 0.5 * Math.cos(2 * Math.PI * t / 2.6)));
    rd.push(t, stackFrame(M, k, d, 1 + 0.03 * Math.sin(t)));
  }
  const w = rd.last == null ? null : stackWeight({ plates: M, first: 10, step: 10 }, rd.last);
  if (w === k * 10) ok++; else { bad++; fails.push(`M${M} k${k} -> f ${rd.last} w ${w}`); }
}
console.log('stack synthetic: correct', ok, 'wrong', bad, fails.slice(0, 12).join(' | '));
const still = new StackReader();
let any = false;
for (let i = 0; i < 60; i++) { const r = still.push(i * 0.2, stackFrame(12, 5, 0, 1 + 0.04 * Math.sin(i))); if (r.active) any = true; }
console.log('still stack gives a reading:', any, still.last);
const cal = { step: 5, first: 0, plates: 0, cal: [{ f: 0.25, w: 30 }, { f: 0.75, w: 90 }] };
console.log('two-point calibration at f=0.5 ->', stackWeight(cal, 0.5), '(expect 60)');

function standFrame(weight, light, occl) {
  const g = new Uint8Array(SNAP_N * SNAP_N);
  const left = weight === null ? 0 : Math.round((90 - weight) / 10);
  for (let y = 0; y < SNAP_N; y++) for (let x = 0; x < SNAP_N; x++) {
    let v = 70 + (y > 18 ? 25 : 0);
    const col = Math.floor(x / 3);
    if (weight === null) { if (y > 6 && y < 18) v = col % 2 ? 40 : 55; if (y > 10 && y < 14 && x > 8 && x < 16) v = 190; }
    else if (y > 6 && y < 18 && (col < left / 2 || col >= 8 - left / 2)) v = 38;
    if (occl && x > 4 && x < 18) v = 150 + 40 * Math.sin(y);
    g[y * SNAP_N + x] = Math.max(0, Math.min(255, v * light + (rnd() - 0.5) * 10));
  }
  return g;
}
const weights = [10, 20, 30, 40, 50, 60, 70, 80];
const ex = [{ w: null, v: snapVector(standFrame(null, 1)) }].concat(weights.map((w) => ({ w, v: snapVector(standFrame(w, 1)) })));
let sok = 0, sbad = 0, unk = 0;
for (const light of [0.7, 0.85, 1, 1.2]) for (const w of [null].concat(weights)) {
  const c = snapClassify(ex, snapVector(standFrame(w, light)));
  if (c.label === w) sok++; else if (c.label === undefined) unk++; else sbad++;
}
console.log('stand synthetic: correct', sok, 'unsure', unk, 'wrong', sbad);
const oc = snapClassify(ex, snapVector(standFrame(30, 1, true)));
console.log('stand blocked by a person ->', oc.label === undefined ? 'unsure (good)' : 'label ' + oc.label);
const sr = new SnapReader();
const seq = [];
let t = 0;
const feed = (w, n, occ) => { for (let i = 0; i < n; i++) { const r = sr.push(t, standFrame(w, 1, occ && i % 2 ? true : false), ex); if (r.changed) seq.push(r.label === null ? 'docked' : r.label); t += 0.2; } };
feed(null, 10); feed(30, 4, true); feed(30, 12); feed(null, 4, true); feed(null, 12); feed(50, 12);
console.log('stand sequence events:', seq.join(' > '), '(expect docked > 30 > docked > 50)');
