import fs from 'fs';
import { features } from '../js/engine.js';
const d = JSON.parse(fs.readFileSync(process.argv[2]));
const a = d.w / d.h;
const step = +(process.argv[3] || 3);
let i = 0;
for (const fr of d.frames) {
  if (i++ % step) continue;
  const p = fr.poses[0];
  if (!p) { console.log(fr.t.toFixed(1), 'none'); continue; }
  const f = features(p, a);
  const r = (x) => Math.round(x);
  console.log(fr.t.toFixed(1), 'n' + fr.poses.length, 'e', r(f.eL), r(f.eR), 've', f.veL.toFixed(1), f.veR.toFixed(1), 's', r(f.sL), r(f.sR), 'h', r(f.hL), r(f.hR), 'k', r(f.kL), r(f.kR), 'vk', f.vkL.toFixed(1), f.vkR.toFixed(1), 'tilt', r(f.tilt), 'wy', f.wyL.toFixed(2), f.wyR.toFixed(2), 'we', f.weL.toFixed(2), f.weR.toFixed(2));
}
