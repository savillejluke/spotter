export const STACK_W = 16;
export const STACK_H = 192;
export const SNAP_N = 24;

export class StackReader {
  constructor() {
    this.buf = [];
    this.hist = [];
    this.last = null;
    this.lock = null;
    this.lockK = null;
    this.votes = {};
    this.idle = null;
  }
  push(t, g) {
    const r = this.read(t, g);
    if (!r.active) {
      if (this.idle === null) this.idle = t;
      if (t - this.idle > 3) { this.lock = null; this.lockK = null; this.votes = {}; }
      return r;
    }
    this.idle = null;
    if (r.stable) {
      const k = Math.round(r.f * 50);
      const v = this.votes[k] || (this.votes[k] = { n: 0, f: {} });
      v.n++;
      v.f[r.f] = (v.f[r.f] || 0) + 1;
      let top = k;
      for (const j of Object.keys(this.votes)) if (this.votes[j].n > this.votes[top].n) top = Number(j);
      if (this.lockK === null) this.lockK = k;
      else if (top !== this.lockK && this.votes[top].n >= this.votes[this.lockK].n + 5) this.lockK = top;
      const fs = this.votes[this.lockK].f;
      this.lock = Number(Object.keys(fs).sort((a, b) => fs[b] - fs[a])[0]);
      this.last = this.lock;
      return { active: true, f: this.lock, stable: true };
    }
    return r;
  }
  read(t, g) {
    if (this.buf.length) {
      const p = this.buf[this.buf.length - 1].g;
      let jump = 0;
      for (let i = 0; i < p.length; i++) if (Math.abs(p[i] - g[i]) > 22) jump++;
      if (jump > p.length * 0.5) { this.buf = []; this.hist = []; }
    }
    this.buf.push({ t, g });
    while (this.buf.length && t - this.buf[0].t > 7) this.buf.shift();
    if (this.buf.length < 6) return { active: false };
    const n = STACK_W * STACK_H;
    const mn = new Uint8Array(n).fill(255);
    const mx = new Uint8Array(n);
    for (const b of this.buf) {
      const a = b.g;
      for (let i = 0; i < n; i++) {
        const v = a[i];
        if (v < mn[i]) mn[i] = v;
        if (v > mx[i]) mx[i] = v;
      }
    }
    const moving = new Uint8Array(STACK_H);
    let count = 0;
    for (let r = 0; r < STACK_H; r++) {
      let c = 0;
      for (let x = 0; x < STACK_W; x++) if (mx[r * STACK_W + x] - mn[r * STACK_W + x] > 22) c++;
      if (c >= STACK_W * 0.35) { moving[r] = 1; count++; }
    }
    if (count < 5) { this.hist = []; return { active: false }; }
    if (count > STACK_H * 0.92) { this.hist = []; return { active: true, blocked: true }; }
    let start = -1;
    for (let r = 0; r < STACK_H * 0.25; r++) {
      if (moving[r] && moving[r + 1] && moving[r + 2]) { start = r; break; }
    }
    if (start < 0) { this.hist = []; return { active: false }; }
    let boundary = start;
    let gap = 0;
    for (let r = start; r < STACK_H; r++) {
      if (moving[r]) { boundary = r; gap = 0; } else if (++gap >= 6) break;
    }
    if (boundary - start < 4) { this.hist = []; return { active: false }; }
    const f = (boundary + 1) / STACK_H;
    if (f > 0.93) { this.hist = []; return { active: true, blocked: true }; }
    this.hist.push(f);
    if (this.hist.length > 7) this.hist.shift();
    if (this.hist.length < 5) return { active: true, f };
    const s = this.hist.slice().sort((a, b) => a - b);
    const stable = s[s.length - 1] - s[0] < 0.05;
    const med = s[s.length >> 1];
    return { active: true, f: med, stable };
  }
}

export function stackWeight(zone, f) {
  const step = zone.step > 0 ? zone.step : 5;
  const cal = (zone.cal || []).filter((c) => c && c.f > 0);
  let w;
  if (cal.length >= 2) {
    let sf = 0, sw = 0, sff = 0, sfw = 0;
    for (const c of cal) { sf += c.f; sw += c.w; sff += c.f * c.f; sfw += c.f * c.w; }
    const n = cal.length;
    const den = n * sff - sf * sf;
    if (Math.abs(den) < 1e-9) return null;
    const a = (n * sfw - sf * sw) / den;
    const b = (sw - a * sf) / n;
    w = a * f + b;
  } else if (cal.length === 1 && zone.plates > 0) {
    w = cal[0].w + (f - cal[0].f) * zone.plates * step;
  } else if (zone.plates > 0) {
    const k = Math.max(1, Math.min(zone.plates, Math.round(f * zone.plates)));
    w = (zone.first > 0 ? zone.first : step) + (k - 1) * step;
  } else {
    return null;
  }
  const base = zone.first > 0 ? zone.first : 0;
  const snapped = base + Math.round((w - base) / step) * step;
  return snapped > 0 ? Math.round(snapped * 100) / 100 : null;
}

export function snapVector(g) {
  const n = g.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += g[i];
  m /= n;
  let ss = 0;
  const v = new Array(n);
  for (let i = 0; i < n; i++) { v[i] = g[i] - m; ss += v[i] * v[i]; }
  const k = 1 / (Math.sqrt(ss) || 1);
  for (let i = 0; i < n; i++) v[i] = Math.round(v[i] * k * 1000) / 1000;
  return v;
}

function dotv(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function snapClassify(examples, v) {
  const best = {};
  for (const e of examples) {
    const key = e.w === null || e.w === undefined ? 'home' : String(e.w);
    const d = dotv(e.v, v);
    if (best[key] === undefined || d > best[key]) best[key] = d;
  }
  const rank = Object.keys(best).map((k) => ({ k, d: best[k] })).sort((a, b) => b.d - a.d);
  if (!rank.length) return { label: undefined, score: 0 };
  const margin = rank.length > 1 ? rank[0].d - rank[1].d : 1;
  if (rank[0].d < 0.8 || margin < 0.03) return { label: undefined, score: rank[0].d, margin };
  return { label: rank[0].k === 'home' ? null : Number(rank[0].k), score: rank[0].d, margin };
}

export class SnapReader {
  constructor() {
    this.prev = null;
    this.stillSince = null;
    this.state = undefined;
    this.vec = null;
  }
  push(t, g, examples) {
    const v = snapVector(g);
    const same = this.prev ? dotv(this.prev, v) : 0;
    this.prev = v;
    if (same < 0.97) { this.stillSince = null; return { still: false, label: this.state, changed: false }; }
    if (this.stillSince === null) this.stillSince = t;
    if (t - this.stillSince < 0.8) return { still: false, label: this.state, changed: false };
    this.vec = v;
    const c = snapClassify(examples, v);
    if (c.label === undefined) return { still: true, label: this.state, changed: false, unknown: true, score: c.score };
    const changed = c.label !== this.state;
    this.state = c.label;
    return { still: true, label: c.label, changed, score: c.score };
  }
}
