import fs from 'fs';
import path from 'path';
import { Tracker, Lifter, DEFAULTS, DEFAULT_MOVES } from '../js/engine.js';
const dir = process.argv[2];
const only = process.argv[3];
const full = process.argv.includes('-f');
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && (!only || x.includes(only))).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f)));
  const aspect = d.w / d.h;
  const tracker = new Tracker();
  const lifters = new Map();
  const seen = new Map();
  for (const fr of d.frames) {
    const { active } = tracker.update(fr.t, fr.poses, aspect);
    for (const tr of active) {
      let l = lifters.get(tr.id);
      if (!l) { l = new Lifter({ ...DEFAULTS }, DEFAULT_MOVES); lifters.set(tr.id, l); }
      l.update(fr.t, tr.pose, aspect);
      seen.set(tr.id, (seen.get(tr.id) || 0) + 1);
    }
  }
  const parts = [];
  for (const [id, l] of lifters) {
    const ok = {};
    const no = {};
    for (const x of l.debug) { const k = x.joint[0] + ':' + x.move; if (x.ok) ok[k] = (ok[k] || 0) + 1; else no[k] = (no[k] || 0) + 1; }
    parts.push('#' + id + '(' + seen.get(id) + 'f) OK ' + JSON.stringify(ok) + ' no ' + JSON.stringify(no));
    if (full) for (const x of l.debug) parts.push('\n     ' + x.t.toFixed(1) + ' ' + x.joint + x.side + (x.ok ? ' OK ' : ' no ') + x.move + ' ' + JSON.stringify(x.dbg));
  }
  console.log(f.replace('.json', '').replace('g_', '').padEnd(24), d.frames.length + 'f', parts.join(' | '));
}
