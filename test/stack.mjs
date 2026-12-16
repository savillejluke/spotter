import { spawnSync } from 'child_process';
import { StackReader, stackWeight, STACK_W, STACK_H } from '../js/zones.js';
const [, , file, x, y, w, h, fps, dur] = process.argv;
const r = spawnSync('ffmpeg', ['-v', 'error', '-stream_loop', '3', '-t', dur || '99', '-i', file, '-vf', `fps=${fps || 5},crop=${w}:${h}:${x}:${y},scale=${STACK_W}:${STACK_H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
const data = r.stdout;
const n = STACK_W * STACK_H;
const reader = new StackReader();
const out = [];
for (let i = 0; (i + 1) * n <= data.length; i++) {
  const g = new Uint8Array(data.buffer, data.byteOffset + i * n, n);
  const res = reader.push(i / (fps || 5), Uint8Array.from(g));
  out.push(res.active ? (res.blocked ? 'X' : (res.f || 0).toFixed(2) + (res.stable ? '*' : '')) : '-');
}
console.log(out.join(' '));
console.log('last stable f', reader.last, 'weight with 12 plates of 10:', stackWeight({ plates: 12, first: 10, step: 10 }, reader.last || 0));
