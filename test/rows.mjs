import { spawnSync } from 'child_process';
const [, , file, x, y, w, h] = process.argv;
const W = 16, H = 192, fps = 5;
const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=${fps},crop=${w}:${h}:${x}:${y},scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
const d = r.stdout, n = W * H, frames = [];
for (let i = 0; (i + 1) * n <= d.length; i++) frames.push(d.subarray(i * n, (i + 1) * n));
for (let s = 0; s + 10 <= frames.length; s += 5) {
  let line = '';
  for (let rr = 0; rr < H; rr += 4) {
    let c = 0;
    for (let k = rr; k < rr + 4; k++) for (let xx = 0; xx < W; xx++) {
      let mn = 255, mx = 0;
      for (let f = s; f < s + 10; f++) { const v = frames[f][k * W + xx]; if (v < mn) mn = v; if (v > mx) mx = v; }
      if (mx - mn > 22) c++;
    }
    line += c >= 4 * W * 0.35 ? '#' : (c > 4 ? '+' : '.');
  }
  console.log((s / fps).toFixed(1).padStart(4), line);
}
