import fs from 'fs';
const all = JSON.parse(fs.readFileSync(process.argv[2]));
const dist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));
const clips = Object.keys(all).filter((c) => all[c].length >= 4);
const short = (c) => c.replace('g_', '').replace('.webm', '');
const within = [];
for (const c of clips) { const d = all[c].map((o) => o.d); for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) within.push(dist(d[i], d[j])); }
within.sort((a, b) => a - b);
const pct = (a, p) => a[Math.floor((a.length - 1) * p)].toFixed(2);
console.log('clips with 4+ faces:', clips.length, '| same clip pairs', within.length, 'median', pct(within, 0.5), 'p90', pct(within, 0.9), 'p99', pct(within, 0.99), 'max', pct(within, 1));
const mean = (c1, c2) => { let s = 0, n = 0, mn = 9; for (const a of all[c1]) for (const b of all[c2]) { const d = dist(a.d, b.d); s += d; n++; if (d < mn) mn = d; } return [s / n, mn]; };
console.log('cross-clip mean distance (min in brackets):');
for (let i = 0; i < clips.length; i++) {
  const row = [];
  for (let j = 0; j < clips.length; j++) if (i !== j) { const [m, mn] = mean(clips[i], clips[j]); if (m < 0.62) row.push(short(clips[j]) + ' ' + m.toFixed(2) + '[' + mn.toFixed(2) + ']'); }
  console.log(' ', short(clips[i]), 'io', all[clips[i]][0].io, 'n', all[clips[i]].length, '| close to:', row.join(', ') || 'nobody');
}
