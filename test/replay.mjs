import fs from 'fs';
import path from 'path';
import { Tracker, Lifter, DEFAULTS, DEFAULT_MOVES } from '../js/engine.js';

const dir = process.argv[2];
const only = process.argv[3];
const verbose = process.argv.includes('-v');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && (!only || only === '-v' || f.includes(only))).sort();
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f)));
  const aspect = d.w / d.h;
  const tracker = new Tracker();
  const lifters = new Map();
  const sets = [];
  const dbg = [];
  let tEnd = 0;
  for (const fr of d.frames) {
    tEnd = fr.t;
    const { active, lost } = tracker.update(fr.t, fr.poses, aspect);
    for (const tr of lost) {
      const l = lifters.get(tr.id);
      if (l) { const ev = []; l.gone(ev); for (const e of ev) if (e.type === 'set') sets.push({ id: tr.id, ...e }); }
    }
    for (const tr of active) {
      let l = lifters.get(tr.id);
      if (!l) { l = new Lifter({ ...DEFAULTS }, DEFAULT_MOVES); lifters.set(tr.id, l); }
      const ev = l.update(fr.t, tr.pose, aspect);
      for (const e of ev) if (e.type === 'set') sets.push({ id: tr.id, ...e });
    }
  }
  for (const [id, l] of lifters) {
    const ev = [];
    l.close(ev);
    for (const e of ev) if (e.type === 'set') sets.push({ id, ...e });
    if (verbose) for (const x of l.debug) dbg.push({ id, ...x });
  }
  console.log(f.replace('.json', '').padEnd(16), tEnd.toFixed(0).padStart(4) + 's', sets.map((s) => `#${s.id} ${s.move}x${s.reps}`).join(', ') || '-');
  if (verbose) for (const x of dbg) console.log('   ', x.t.toFixed(1), x.joint + x.side, x.ok ? 'OK ' : 'no ', x.move, JSON.stringify(x.dbg));
}
