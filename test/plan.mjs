import fs from 'fs';
import path from 'path';
import { Tracker, Lifter, DEFAULTS, DEFAULT_MOVES, planDay, pickMove } from '../js/engine.js';
const MAP = [
  ['lat_pulldown', 'back', ['wide_pulldown', 'close_pulldown']],
  ['t_bar_row', 'back', ['cable_row']],
  ['tricep_pushdown', 'arms', ['pushdown']],
  ['barbell_biceps_curl', 'arms', ['cable_curl', 'db_curl']],
  ['hammer_curl', 'arms', ['cable_curl', 'db_curl']],
  ['shoulder_press', 'shoulders', ['shoulder_press']],
  ['lateral_raise', 'shoulders', ['db_lateral']],
  ['chest_fly_machine', 'chest', ['cable_fly']],
  ['incline_bench_press', 'chest', ['incline_db']],
  ['leg_extension', 'legs', ['leg_ext']],
  ['bench_press', 'chest', ['incline_db', 'chest_press']],
  ['dbp', 'chest', ['incline_db', 'chest_press']]
];
const verbose = process.argv.includes('-v');
const anyDay = process.argv.includes('--any');
const dirs = process.argv.slice(2).filter((a) => !a.startsWith('-'));
let right = 0, wrong = 0, none = 0;
const rows = [];
for (const dir of dirs) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const map = MAP.find((m) => f.includes(m[0]));
  if (!map) continue;
  const d = JSON.parse(fs.readFileSync(path.join(dir, f)));
  const aspect = d.w / d.h;
  const cands = anyDay ? null : planDay(map[1]).moves.map((m) => DEFAULT_MOVES.find((x) => x.key === m[0]));
  const tracker = new Tracker();
  const lifters = new Map();
  const sets = [];
  const take = (ev) => { for (const e of ev) if (e.type === 'set') sets.push(e); };
  for (const fr of d.frames) {
    const { active } = tracker.update(fr.t, fr.poses, aspect);
    for (const tr of active) {
      let l = lifters.get(tr.id);
      if (!l) { l = new Lifter({ ...DEFAULTS }, DEFAULT_MOVES); l.cands = cands; lifters.set(tr.id, l); l.obsLog = []; }
      const before = l.cur ? l.cur.obs.length : 0;
      take(l.update(fr.t, tr.pose, aspect));
      if (l.cur && l.cur.obs.length > before) l.obsLog.push({ ...l.cur.obs[l.cur.obs.length - 1], j: l.cur.joint });
    }
  }
  const logs = [];
  for (const l of lifters.values()) { const ev = []; l.close(ev); take(ev); logs.push(...l.obsLog); }
  const name = f.replace('.json', '').replace(/^[gh]_/, '');
  const bySet = sets.sort((a, b) => b.reps - a.reps)[0];
  const joints = {};
  for (const o of logs) { const j = o.j; (joints[j] = joints[j] || []).push(o); }
  const main = Object.values(joints).sort((a, b) => b.length - a.length)[0];
  const picked = bySet ? bySet.move : (main ? pickMove(cands || DEFAULT_MOVES, { joint: main[0].j, obs: main }, null) : null);
  const best = picked ? { move: picked, reps: bySet ? bySet.reps : main.length } : null;
  let verdict = 'no rep';
  if (best) { if (map[2].includes(best.move)) { verdict = 'ok'; right++; } else { verdict = 'WRONG'; wrong++; } } else none++;
  const avg = (k) => (logs.length ? (logs.reduce((a, o) => a + o.dbg[k], 0) / logs.length).toFixed(2) : '-');
  rows.push(name.padEnd(26) + verdict.padEnd(7) + (best ? (best.move + ' x' + best.reps).padEnd(22) : ''.padEnd(22)) + (verbose ? 'raw ' + [...new Set(logs.map((o) => o.raw))].join('/') + ' wdMin ' + avg('wdMin') + ' wdMax ' + avg('wdMax') + ' wyMax ' + avg('wyMax') + ' dir ' + avg('dir') : ''));
}
if (!anyDay) {
  const arms = planDay('arms').moves.map((m) => DEFAULT_MOVES.find((x) => x.key === m[0]));
  const o = (raw, dir) => ({ raw, dbg: { dir, wdMin: 0.6, wdMax: 0.9, wyMax: -0.6 } });
  const curlish = { joint: 'elbow', obs: [o('curl', -1), o('curl', -1), o('curl', -1)] };
  const target = { cable_curl: 3, db_curl: 3, pushdown: 3, oh_triext: 3, cable_crunch: 3 };
  const t = (label, got, want) => console.log((got === want ? 'ok    ' : 'WRONG ') + label + ' -> ' + got);
  t('curl shape, nothing else known', pickMove(arms, curlish, null), 'cable_curl');
  t('curl shape, dumbbells are out of the stand', pickMove(arms, curlish, { src: 'snap', next: 'cable_curl', done: {}, target }), 'db_curl');
  t('curl shape, weight stack is moving', pickMove(arms, curlish, { src: 'stack', next: 'db_curl', done: { cable_curl: 3 }, target }), 'cable_curl');
  t('curl shape, both curls already done, pushdown is next', pickMove(arms, curlish, { src: '', next: 'pushdown', done: { cable_curl: 3, db_curl: 3 }, target }), 'pushdown');
  t('pushdown shape with the stack moving, cable curl already done', pickMove(arms, { joint: 'elbow', obs: [o('pushdown', 1), o('pushdown', 1), o('pushdown', 1)] }, { src: 'stack', next: 'db_curl', done: { cable_curl: 3 }, target }), 'pushdown');
  t('pushdown shape while cable curl is next (plan order wins)', pickMove(arms, { joint: 'elbow', obs: [o('pushdown', 1), o('pushdown', 1), o('pushdown', 1)] }, { src: 'stack', next: 'cable_curl', done: {}, target }), 'cable_curl');
}
if (verbose || process.argv.includes('-l')) console.log(rows.join('\n'));
console.log((anyDay ? 'no day chosen: ' : 'day chosen: ') + 'right', right, 'wrong', wrong, 'no rep seen', none);
