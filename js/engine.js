export const VERSION = '0.3';

export const DEFAULT_MOVES = [
  { key: 'incline_db', name: 'Incline dumbbell press', joint: 'elbow', eq: 'db', reach: 'high', raw: ['incline', 'bench', 'ohp', 'pulldown', 'row', 'pushup'] },
  { key: 'chest_press', name: 'Machine chest press', joint: 'elbow', eq: 'stack', spread: 'small', raw: ['row', 'incline', 'bench', 'pushup', 'dip'] },
  { key: 'cable_fly', name: 'Cable chest fly', joint: 'shoulder', alt: 'elbow', eq: 'stack', spread: 'big', reach: 'low', raw: ['front', 'lateral', 'row', 'bench', 'incline', 'pushup'] },
  { key: 'db_lateral', name: 'Dumbbell lateral raise', joint: 'shoulder', eq: 'db', raw: ['lateral', 'front'] },
  { key: 'cable_crunch', name: 'Cable crunch', joint: 'hip', eq: 'stack', raw: ['crunch'] },
  { key: 'wide_pulldown', name: 'Wide-grip lat pulldown', joint: 'elbow', eq: 'stack', grip: 'wide', reach: 'high', raw: ['pulldown', 'ohp', 'pullup', 'triext', 'curl', 'row'] },
  { key: 'close_pulldown', name: 'Close-grip pulldown', joint: 'elbow', eq: 'stack', grip: 'close', reach: 'high', raw: ['pulldown', 'ohp', 'pullup', 'triext', 'curl', 'row'] },
  { key: 'cable_row', name: 'Seated cable row', joint: 'elbow', eq: 'stack', reach: 'low', raw: ['row', 'pushup', 'incline', 'curl', 'pushdown'] },
  { key: 'shoulder_press', name: 'Machine shoulder press', joint: 'elbow', eq: 'stack', raw: ['ohp', 'pulldown', 'pullup', 'triext', 'incline'] },
  { key: 'front_raise', name: 'Cable front raise', joint: 'shoulder', eq: 'stack', raw: ['front', 'lateral'] },
  { key: 'rear_delt', name: 'Rear delt fly', joint: 'shoulder', eq: 'db', raw: ['reardelt', 'lateral', 'front'] },
  { key: 'cable_curl', name: 'Cable curl', joint: 'elbow', eq: 'stack', start: 'straight', reach: 'low', raw: ['curl', 'pushdown'] },
  { key: 'db_curl', name: 'Dumbbell curl', joint: 'elbow', eq: 'db', start: 'straight', reach: 'low', raw: ['curl', 'pushdown'] },
  { key: 'pushdown', name: 'Triceps pushdown', joint: 'elbow', eq: 'stack', start: 'bent', reach: 'low', raw: ['pushdown', 'curl', 'dip'] },
  { key: 'oh_triext', name: 'Overhead cable triceps extension', joint: 'elbow', eq: 'stack', reach: 'high', raw: ['triext', 'ohp', 'pulldown'] },
  { key: 'leg_press', name: 'Leg press', joint: 'knee', eq: 'other', raw: ['legpress', 'squat', 'lunge', 'legext'] },
  { key: 'leg_ext', name: 'Leg extension', joint: 'knee', eq: 'stack', raw: ['legext', 'hamcurl', 'legpress'] },
  { key: 'ham_curl', name: 'Standing hamstring curl', joint: 'knee', eq: 'stack', raw: ['hamcurl', 'legext', 'lunge'] },
  { key: 'calf_press', name: 'Calf raise on leg press', joint: 'ankle', eq: 'other', raw: ['calf'] }
];

export const PLAN = [
  { key: 'chest', name: 'Chest', moves: [['incline_db', 3], ['chest_press', 3], ['cable_fly', 3], ['db_lateral', 3], ['cable_crunch', 3]] },
  { key: 'back', name: 'Back', moves: [['wide_pulldown', 3], ['close_pulldown', 3], ['cable_row', 3], ['cable_crunch', 3]] },
  { key: 'shoulders', name: 'Shoulders', moves: [['shoulder_press', 3], ['front_raise', 3], ['rear_delt', 3], ['db_lateral', 3]] },
  { key: 'arms', name: 'Arms', moves: [['cable_curl', 3], ['db_curl', 3], ['pushdown', 3], ['oh_triext', 3], ['cable_crunch', 3]] },
  { key: 'legs', name: 'Legs', moves: [['leg_press', 3], ['leg_ext', 3], ['ham_curl', 6], ['calf_press', 3], ['db_lateral', 3]] }
];

export function planDay(key) { return PLAN.find((d) => d.key === key) || null; }
export function nextDay(key) {
  const i = PLAN.findIndex((d) => d.key === key);
  return i < 0 ? null : PLAN[(i + 1) % PLAN.length].key;
}

export const RAW_JOINT = {
  squat: 'knee', lunge: 'knee', deadlift: 'hip', rdl: 'hip', legext: 'knee', legpress: 'knee', hamcurl: 'knee', crunch: 'hip', calf: 'ankle',
  bench: 'elbow', incline: 'elbow', pushup: 'elbow', ohp: 'elbow', pullup: 'elbow', pulldown: 'elbow', row: 'elbow', curl: 'elbow', pushdown: 'elbow', dip: 'elbow', triext: 'elbow',
  lateral: 'shoulder', front: 'shoulder', reardelt: 'shoulder'
};

export function onJoint(m, joint) { return !!m && (m.joint === joint || m.alt === joint); }

export function fits(m, joint, raw) {
  if (!onJoint(m, joint)) return false;
  return m.raw ? m.raw.includes(raw) : true;
}

export const WIDE_GRIP = 1.5;
export const BIG_SPREAD = 1;
export const HIGH_REACH = 0.25;

function shapeScore(m, o) {
  if (!m.raw) return 0.5;
  const i = m.raw.indexOf(o.raw);
  if (i < 0) return -3;
  let s = m.start ? (i === 0 ? 1.75 : 1.25) : (i === 0 ? 2 : 1);
  const d = o.dbg;
  if (m.grip === 'wide') s += d.wdMax >= WIDE_GRIP ? 1.5 : -1.5;
  if (m.grip === 'close') s += d.wdMax < WIDE_GRIP ? 1.5 : -1.5;
  if (m.spread === 'big') s += d.wdMax - d.wdMin >= BIG_SPREAD ? 2 : -2;
  if (m.spread === 'small') s += d.wdMax - d.wdMin >= BIG_SPREAD ? -2 : 0.5;
  if (m.reach === 'high') s += d.wyMax > HIGH_REACH ? 1.5 : -1.5;
  if (m.reach === 'low') s += d.wyMax > HIGH_REACH ? -1.5 : 1;
  if (m.start === 'bent') s += d.dir > 0 ? 0.4 : -0.4;
  if (m.start === 'straight') s += d.dir < 0 ? 0.4 : -0.4;
  return s;
}

export function scoreMoves(cands, cur, ctx) {
  const out = [];
  cands.forEach((m, idx) => {
    if (!onJoint(m, cur.joint)) return;
    let s = 0;
    for (const o of cur.obs) s += shapeScore(m, o);
    s /= cur.obs.length || 1;
    if (ctx) {
      if (ctx.src === 'stack') s += m.eq === 'stack' ? 2 : (m.eq === 'db' ? -2 : 0);
      if (ctx.src === 'snap') s += m.eq === 'db' ? 2 : (m.eq === 'stack' ? -1 : 0);
      if (ctx.next === m.key) s += 1.5;
      else if (ctx.done && ctx.target && ctx.target[m.key] && (ctx.done[m.key] || 0) >= ctx.target[m.key]) s -= 0.75;
    }
    out.push({ key: m.key, s: s - idx * 0.001 });
  });
  return out.sort((a, b) => b.s - a.s);
}

export function pickMove(cands, cur, ctx) {
  const r = scoreMoves(cands, cur, ctx);
  return r.length ? r[0].key : null;
}

export const DEFAULTS = { minReps: 2, restGap: 7, minRepDur: 0.45, maxRepDur: 12 };

const MIN_AMP = { elbow: 40, shoulder: 35, hip: 35, knee: 40, ankle: 18 };
const SIDES = [
  { s: 'L', sh: 11, el: 13, wr: 15, hp: 23, kn: 25, an: 27, ft: 31 },
  { s: 'R', sh: 12, el: 14, wr: 16, hp: 24, kn: 26, an: 28, ft: 32 }
];
const JOINT_CODE = { elbow: 'e', shoulder: 's', hip: 'h', knee: 'k', ankle: 'a' };

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm(a) { return Math.sqrt(dot(a, a)); }
function ang(a, b, c) {
  const u = sub(a, b);
  const v = sub(c, b);
  const d = dot(u, v) / ((norm(u) * norm(v)) || 1);
  return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
}
function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] || 0) + (b[2] || 0)) / 2]; }

export function poseBox(lm, aspect) {
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9, n = 0, vs = 0;
  for (let i = 0; i < lm.length; i++) {
    const p = lm[i];
    vs += p[3];
    if (p[3] < 0.3 && i > 10) continue;
    const x = p[0] * aspect;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (p[1] < y0) y0 = p[1];
    if (p[1] > y1) y1 = p[1];
    n++;
  }
  if (!n) return null;
  const size = Math.max(y1 - y0, x1 - x0, 0.02);
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size, vis: vs / lm.length };
}

function ang2(a, b, c) {
  const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1];
  const d = (ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1);
  return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
}

export function features(pose, aspect) {
  const lm = pose.lm;
  const w = pose.w;
  const P = (i) => [lm[i][0] * aspect, lm[i][1], 0];
  const f = {};
  const mSh = mid(P(11), P(12));
  const mHp = mid(P(23), P(24));
  const torso = norm(sub(mSh, mHp));
  const shW = norm(sub(P(11), P(12)));
  f.scale = Math.max(torso, shW * 1.2, 0.02);
  const wSh = mid(w[11], w[12]);
  const tv = sub(wSh, mid(w[23], w[24]));
  const tl = norm(tv) || 1;
  const u = [tv[0] / tl, tv[1] / tl, tv[2] / tl];
  f.tilt = Math.acos(Math.max(-1, Math.min(1, -u[1]))) * 180 / Math.PI;
  f.hipX = mHp[0];
  f.hipY = mHp[1];
  f.shY = mSh[1];
  f.wd = norm(sub(w[15], w[16])) / (norm(sub(w[11], w[12])) || 1);
  for (const d of SIDES) {
    const s = d.s;
    f['e' + s] = ang(w[d.sh], w[d.el], w[d.wr]);
    f['s' + s] = ang(w[d.hp], w[d.sh], w[d.el]);
    f['h' + s] = ang(w[d.sh], w[d.hp], w[d.kn]);
    f['k' + s] = ang(w[d.hp], w[d.kn], w[d.an]);
    f['a' + s] = ang(w[d.kn], w[d.an], w[d.ft]);
    f['A' + s] = ang2(P(d.kn), P(d.an), P(d.ft));
    f['va' + s] = Math.min(lm[d.kn][3], lm[d.an][3], lm[d.ft][3]);
    f['E' + s] = ang2(P(d.sh), P(d.el), P(d.wr));
    f['S' + s] = ang2(P(d.hp), P(d.sh), P(d.el));
    f['H' + s] = ang2(P(d.sh), P(d.hp), P(d.kn));
    f['K' + s] = ang2(P(d.hp), P(d.kn), P(d.an));
    f['ve' + s] = Math.min(lm[d.sh][3], lm[d.el][3], lm[d.wr][3]);
    f['vs' + s] = Math.min(lm[d.hp][3], lm[d.sh][3], lm[d.el][3]);
    f['vh' + s] = Math.min(lm[d.sh][3], lm[d.hp][3], lm[d.kn][3]);
    f['vk' + s] = Math.min(lm[d.hp][3], lm[d.kn][3], lm[d.an][3]);
    f['wy' + s] = (mSh[1] - lm[d.wr][1]) / f.scale;
    f['wk' + s] = (lm[d.wr][1] - lm[d.kn][1]) / f.scale;
    f['we' + s] = (lm[d.el][1] - lm[d.wr][1]) / f.scale;
    const arm = sub(w[d.wr], wSh);
    const al = dot(arm, u);
    f['al' + s] = al / tl;
    f['ot' + s] = norm([arm[0] - al * u[0], arm[1] - al * u[1], arm[2] - al * u[2]]) / tl;
    const reach = sub(w[d.wr], w[d.sh]);
    f['lat' + s] = Math.abs(reach[0]);
    f['fwd' + s] = Math.abs(reach[2]);
  }
  return f;
}

export class RepCounter {
  constructor(minAmp, cfg) {
    this.minAmp = minAmp;
    this.cfg = cfg;
    this.anchor = null;
    this.dir = 0;
    this.out = false;
    this.far = 0;
    this.tOut = 0;
    this.lastRep = -1e9;
  }
  reset(v) {
    this.anchor = v;
    this.dir = 0;
    this.out = false;
  }
  update(t, v) {
    if (this.anchor === null) { this.anchor = v; return null; }
    const m = this.minAmp;
    if (!this.out) {
      if (this.dir !== 0 && t - this.lastRep > 9) this.dir = 0;
      const exc = v - this.anchor;
      if (this.dir !== 0) {
        if (exc * this.dir < 0) this.anchor = v;
        else if (exc * this.dir >= 0.5 * m) { this.out = true; this.far = v; this.tOut = t; }
      } else if (Math.abs(exc) >= 0.5 * m) {
        this.out = true;
        this.dir = exc > 0 ? 1 : -1;
        this.far = v;
        this.tOut = t;
      } else if (Math.abs(exc) < 0.2 * m) {
        this.anchor += exc * 0.08;
      }
      return null;
    }
    if ((v - this.far) * this.dir > 0) this.far = v;
    const amp = Math.abs(this.far - this.anchor);
    const back = Math.abs(v - this.anchor);
    if (amp >= m && back <= 0.35 * amp) {
      const rep = { t0: this.tOut, t1: t, amp, dir: this.dir, rest: this.anchor, far: this.far };
      this.out = false;
      this.anchor = v;
      if (rep.t1 - rep.t0 < this.cfg.minRepDur) return null;
      this.lastRep = t;
      return rep;
    }
    if (t - this.tOut > this.cfg.maxRepDur) {
      this.out = false;
      this.dir = 0;
      this.anchor = v;
      return null;
    }
    if (amp < m && back < 0.15 * m) this.out = false;
    return null;
  }
}

function stats(buf, t0, t1) {
  const win = [];
  for (let i = buf.length - 1; i >= 0; i--) {
    const f = buf[i];
    if (f.t < t0 - 0.05) break;
    if (f.t <= t1 + 0.05) win.push(f);
  }
  win.reverse();
  const col = (k) => win.map((f) => f[k]);
  const mean = (k) => { let s = 0; for (const f of win) s += f[k]; return win.length ? s / win.length : 0; };
  const mn = (k) => Math.min(...col(k));
  const mx = (k) => Math.max(...col(k));
  const range = (k) => (win.length ? mx(k) - mn(k) : 0);
  return { win, mean, mn, mx, range };
}

export function classify(buf, joint, side, rep) {
  const st = stats(buf, rep.t0, rep.t1);
  if (st.win.length < 4) return { move: null, dbg: { short: 1 } };
  const amp = (c) => {
    const C = c.toUpperCase();
    let m = 0;
    for (const s of ['L', 'R']) {
      if (st.mean('v' + c + s) < 0.45) continue;
      m = Math.max(m, st.range(c + s), st.range(C + s));
    }
    return m;
  };
  const aE = amp('e');
  const aS = amp('s');
  const aH = amp('h');
  const aK = amp('k');
  const aA = amp('a');
  const kMean = Math.min(st.mean('kL'), st.mean('kR'));
  const hMax = Math.max(st.mx('hL'), st.mx('hR'));
  const wdMin = st.mn('wd');
  const wdMax = st.mx('wd');
  const scale = st.mean('scale');
  const tilt = st.mean('tilt');
  const tiltMax = st.mx('tilt');
  const aTilt = st.range('tilt');
  const travel = st.range('hipX') / scale;
  const bodyAmp = st.range('shY') / scale;
  const S = side;
  const wyMean = st.mean('wy' + S);
  const sMean = st.mean('s' + S);
  const eMean = Math.max(st.mean('e' + S), st.mean('E' + S));
  const hMean = Math.max(st.mean('hL'), st.mean('hR'));
  const kneeAsym = Math.max(Math.abs(st.mean('kL') - st.mean('kR')), Math.abs(st.mean('KL') - st.mean('KR')));
  const wkMax = st.mx('wk' + S);
  const dAl = st.range('al' + S);
  const dOt = st.range('ot' + S);
  const alMax = st.mx('al' + S);
  const alMin = st.mn('al' + S);
  let weAtFlex = 0;
  let eMin = 999;
  let latFar = 0;
  let fwdFar = 0;
  let sMax = -1;
  for (const f of st.win) {
    const e = Math.min(f['e' + S], f['E' + S]);
    if (e < eMin) { eMin = e; weAtFlex = f['we' + S]; }
    if (f['s' + S] > sMax) { sMax = f['s' + S]; latFar = f['lat' + S]; fwdFar = f['fwd' + S]; }
  }
  const r2 = (x) => +x.toFixed(2);
  const dbg = { aE: Math.round(aE), aS: Math.round(aS), aH: Math.round(aH), aK: Math.round(aK), tilt: Math.round(tilt), aTilt: Math.round(aTilt), travel: r2(travel), body: r2(bodyAmp), dAl: r2(dAl), dOt: r2(dOt), alMin: r2(alMin), alMax: r2(alMax), wy: r2(wyMean), sMean: Math.round(sMean), hMean: Math.round(hMean), we: r2(weAtFlex), dir: rep.dir, wdMin: r2(wdMin), wdMax: r2(wdMax), hMax: Math.round(hMax), kMean: Math.round(kMean), wyMax: r2(st.mx('wy' + S)) };
  const out = (move) => ({ move, dbg });
  if (travel > 0.9) return out(null);
  if (aTilt > 70) return out(null);
  if (joint === 'ankle') {
    if (aA >= MIN_AMP.ankle && aK < 25 && aH < 25 && hMean < 140 && travel < 0.3 && bodyAmp < 0.12) return out('calf');
    return out(null);
  }
  if (joint === 'knee' || joint === 'hip') {
    if (aK < 40 && (aH >= 30 || aTilt >= 25) && wyMean > -0.5 && tilt < 80 && aE < MIN_AMP.elbow && st.range('wy' + S) < 0.45) return out('crunch');
    if (tilt > 60) return out(aK >= 45 && joint === 'knee' ? 'legpress' : null);
    if (aK >= 45 && aH >= 30) {
      if (wkMax > -0.15 && tiltMax > 40 && eMean > 140) return out('deadlift');
      if (hMax < 145) return out('legpress');
      return out(kneeAsym > 35 ? 'lunge' : 'squat');
    }
    if (aK >= 45 && aH < 30 && bodyAmp < 0.15) return out(hMean < 140 ? 'legext' : 'hamcurl');
    if (aH >= MIN_AMP.hip && aTilt >= 25 && aK < 45 && wyMean < -0.5) return out('rdl');
    return out(null);
  }
  if (joint === 'elbow') {
    if (aE < MIN_AMP.elbow) return out(null);
    if (dOt > dAl * 1.15) {
      if (tilt > 55) {
        if (wyMean > 0.1) return out('bench');
        return out(hMean > 140 ? 'pushup' : 'row');
      }
      if (tilt > 30) return out(wyMean > 0.1 ? 'incline' : 'row');
      return out('row');
    }
    if (tilt > 60) return out(wyMean > 0.1 ? 'bench' : (hMean > 140 ? 'pushup' : 'row'));
    if (alMax > 0.45) {
      if (alMin < -0.45) return out(null);
      if (sMean > 120 && aS < 35) return out('triext');
      if (bodyAmp > 0.4) return out('pullup');
      return out(rep.dir > 0 ? 'ohp' : 'pulldown');
    }
    if (bodyAmp > 0.3) return out('dip');
    return out(weAtFlex >= 0.16 ? 'curl' : 'pushdown');
  }
  if (joint === 'shoulder') {
    if (aS >= MIN_AMP.shoulder && aE < MIN_AMP.elbow && alMax < 0.45) {
      if (tilt >= 38) return out('reardelt');
      return out(latFar >= fwdFar ? 'lateral' : 'front');
    }
    return out(null);
  }
  return out(null);
}

export class Lifter {
  constructor(cfg, moves) {
    this.cfg = cfg;
    this.moves = moves;
    this.buf = [];
    this.sm = null;
    this.lastT = null;
    this.counters = {};
    for (const j of Object.keys(MIN_AMP)) {
      for (const s of ['L', 'R']) {
        this.counters[JOINT_CODE[j] + s] = { joint: j, side: s, c: new RepCounter(MIN_AMP[j], cfg) };
        this.counters[JOINT_CODE[j].toUpperCase() + s] = { joint: j, side: s, c: new RepCounter(MIN_AMP[j], cfg) };
      }
    }
    this.lastAccepted = {};
    this.lastLeg = null;
    this.lead = {};
    this.cur = null;
    this.chal = null;
    this.lock = null;
    this.cands = null;
    this.ctx = null;
    this.debug = [];
  }
  pool() { return this.cands || this.moves; }
  jointOf(key) {
    const m = this.moves.find((x) => x.key === key);
    return m ? m.joint : null;
  }
  uses(key, joint) { return onJoint(this.moves.find((x) => x.key === key), joint); }
  update(t, pose, aspect) {
    const events = [];
    const raw = features(pose, aspect);
    raw.t = t;
    if (!this.sm || t - this.lastT > 1.5) {
      this.sm = raw;
      for (const k of Object.keys(this.counters)) this.counters[k].c.reset(raw[k]);
    } else {
      const a = 1 - Math.exp(-(t - this.lastT) / 0.1);
      const next = { t };
      for (const k of Object.keys(raw)) {
        if (k === 't') continue;
        next[k] = this.sm[k] + (raw[k] - this.sm[k]) * a;
      }
      this.sm = next;
    }
    this.lastT = t;
    const f = this.sm;
    this.buf.push(f);
    while (this.buf.length && t - this.buf[0].t > 16) this.buf.shift();
    for (const k of Object.keys(this.counters)) {
      const d = this.counters[k];
      if (f['v' + JOINT_CODE[d.joint] + d.side] < 0.4) continue;
      const rep = d.c.update(t, f[k]);
      if (rep) this.onRep(d.joint, d.side, rep, events, k);
    }
    this.tick(t, events);
    return events;
  }
  onRep(joint, side, rep, events, key) {
    const ld = this.lead[joint];
    if (ld && ld.key !== key && rep.t1 - ld.t <= Math.max(4, 2.2 * ld.period)) return;
    const la = this.lastAccepted[joint];
    if (la) {
      const ov = Math.min(la.t1, rep.t1) - Math.max(la.t0, rep.t0);
      const short = Math.min(la.t1 - la.t0, rep.t1 - rep.t0);
      if (ov > 0.5 * short) return;
    }
    const c = classify(this.buf, joint, side, rep);
    let move = c.move;
    if (this.lock) {
      if (!this.uses(this.lock, joint)) return;
      move = this.lock;
    } else if (!move || RAW_JOINT[move] !== joint || !this.pool().some((m) => fits(m, joint, move))) {
      this.debug.push({ t: rep.t1, joint, side, move, dbg: c.dbg, ok: false });
      return;
    }
    const obs = { raw: c.move, dbg: c.dbg };
    const isLeg = (j) => j === 'knee' || j === 'hip' || j === 'ankle';
    const leg = isLeg(joint);
    const legSet = this.cur && isLeg(this.cur.joint);
    if (!leg && legSet && this.lastLeg && rep.t0 < this.lastLeg.t1 + 1.2 && rep.t1 > this.lastLeg.t0) return;
    this.debug.push({ t: rep.t1, joint, side, move, dbg: c.dbg, ok: true });
    if (this.debug.length > 60) this.debug.shift();
    this.lastAccepted[joint] = rep;
    if (ld && ld.key === key) {
      const gap = rep.t1 - ld.t;
      ld.period = ld.period ? ld.period * 0.6 + gap * 0.4 : gap;
      ld.t = rep.t1;
    } else {
      this.lead[joint] = { key, t: rep.t1, period: 0 };
    }
    if (leg) {
      this.lastLeg = rep;
      if (this.chal && !isLeg(this.chal.joint)) {
        this.chal.reps = this.chal.reps.filter((x) => x < rep.t0);
        if (!this.chal.reps.length) this.chal = null;
      }
    }
    if (this.cur && this.cur.joint !== joint) {
      if (!this.chal || this.chal.joint !== joint || rep.t1 - this.chal.last > 8) this.chal = { joint, votes: {}, obs: [], reps: [], t0: rep.t0, last: rep.t1 };
      this.chal.reps.push(rep.t1);
      this.chal.obs.push(obs);
      this.chal.votes[move] = (this.chal.votes[move] || 0) + 1;
      this.chal.last = rep.t1;
      if (this.chal.reps.length < 2) return;
      const ch = this.chal;
      if (leg) this.cur.reps = this.cur.reps.filter((x) => x < ch.t0);
      this.close(events);
      this.cur = ch;
      this.chal = null;
      events.push({ type: 'rep', move: this.curMove(), reps: this.cur.reps.length });
      return;
    }
    if (!this.cur) { this.cur = { joint, votes: {}, obs: [], reps: [], t0: rep.t0, last: rep.t1 }; this.chal = null; }
    this.cur.reps.push(rep.t1);
    this.cur.obs.push(obs);
    this.cur.votes[move] = (this.cur.votes[move] || 0) + 1;
    this.cur.last = rep.t1;
    events.push({ type: 'rep', move: this.curMove(), reps: this.cur.reps.length });
  }
  curMove() {
    if (!this.cur) return null;
    if (this.lock && this.uses(this.lock, this.cur.joint)) return this.lock;
    if (this.cur.obs.length) {
      const picked = pickMove(this.pool(), this.cur, this.ctx ? this.ctx(this.cur) : null);
      if (picked) return picked;
    }
    let best = null;
    let n = -1;
    for (const k of Object.keys(this.cur.votes)) {
      if (this.cur.votes[k] > n) { n = this.cur.votes[k]; best = k; }
    }
    return best;
  }
  live() {
    if (!this.cur || this.cur.reps.length < 1) return null;
    return { move: this.curMove(), reps: this.cur.reps.length, t0: this.cur.t0, last: this.cur.last };
  }
  tick(t, events) {
    if (this.cur && t - this.cur.last > this.cfg.restGap) this.close(events);
  }
  close(events) {
    const c = this.cur;
    if (!c) return;
    const move = this.curMove();
    this.cur = null;
    if (c.reps.length >= this.cfg.minReps) events.push({ type: 'set', move, reps: c.reps.length, t0: c.t0, t1: c.last });
    else events.push({ type: 'drop' });
  }
  gone(events) {
    this.close(events);
    this.sm = null;
  }
}

export class Tracker {
  constructor() {
    this.tracks = [];
    this.next = 1;
  }
  update(t, poses, aspect) {
    const dets = [];
    for (const p of poses) {
      const b = poseBox(p.lm, aspect);
      if (!b || b.vis < 0.35) continue;
      dets.push({ pose: p, box: b });
    }
    dets.sort((a, b) => b.box.vis - a.box.vis);
    const keep = [];
    for (const d of dets) {
      let dup = false;
      for (const k of keep) {
        const dist = Math.hypot(d.box.cx - k.box.cx, d.box.cy - k.box.cy);
        if (dist < 0.25 * Math.max(d.box.size, k.box.size)) { dup = true; break; }
      }
      if (!dup) keep.push(d);
    }
    const pairs = [];
    for (let i = 0; i < keep.length; i++) {
      for (const tr of this.tracks) {
        const d = keep[i].box;
        const dist = Math.hypot(d.cx - tr.box.cx, d.cy - tr.box.cy) / Math.max(d.size, tr.box.size);
        if (dist < 0.7) pairs.push({ i, tr, dist });
      }
    }
    pairs.sort((a, b) => a.dist - b.dist);
    const usedD = new Set();
    const usedT = new Set();
    const out = [];
    for (const p of pairs) {
      if (usedD.has(p.i) || usedT.has(p.tr.id)) continue;
      usedD.add(p.i);
      usedT.add(p.tr.id);
      p.tr.box = keep[p.i].box;
      p.tr.pose = keep[p.i].pose;
      p.tr.seen = t;
      p.tr.hits++;
      out.push(p.tr);
    }
    for (let i = 0; i < keep.length; i++) {
      if (usedD.has(i)) continue;
      const tr = { id: this.next++, box: keep[i].box, pose: keep[i].pose, seen: t, born: t, hits: 1 };
      this.tracks.push(tr);
      out.push(tr);
    }
    const lost = [];
    this.tracks = this.tracks.filter((tr) => {
      if (t - tr.seen > 1.2) { lost.push(tr); return false; }
      return true;
    });
    return { active: out.filter((tr) => tr.hits >= 3), lost };
  }
}

export function rgbToLab(r, g, b) {
  const f = (u) => { u /= 255; return u > 0.04045 ? Math.pow((u + 0.055) / 1.055, 2.4) : u / 12.92; };
  const R = f(r), G = f(g), B = f(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const g3 = (u) => (u > 0.008856 ? Math.cbrt(u) : 7.787 * u + 16 / 116);
  const fx = g3(x), fy = g3(y), fz = g3(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function colorName(r, g, b) {
  const mx = Math.max(r, g, b) / 255;
  const mn = Math.min(r, g, b) / 255;
  const v = mx;
  const s = mx === 0 ? 0 : (mx - mn) / mx;
  if (v < 0.2) return 'black';
  if (s < 0.18) return v > 0.75 ? 'white' : (v < 0.33 ? 'black' : 'grey');
  let h = 0;
  const d = (mx - mn) * 255;
  if (mx * 255 === r) h = ((g - b) / d) % 6;
  else if (mx * 255 === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 15 || h >= 345) return 'red';
  if (h < 40) return v < 0.55 ? 'brown' : 'orange';
  if (h < 70) return 'yellow';
  if (h < 165) return 'green';
  if (h < 255) return v < 0.38 ? 'navy' : 'blue';
  if (h < 290) return 'purple';
  return 'pink';
}

const COLOR_WORDS = {
  black: ['black'], white: ['white'], grey: ['grey', 'black', 'white'], gray: ['grey', 'black', 'white'],
  navy: ['navy', 'blue', 'black'], blue: ['blue', 'navy'], red: ['red'], maroon: ['red', 'brown'],
  green: ['green'], olive: ['green', 'yellow', 'brown'], yellow: ['yellow'], orange: ['orange'],
  purple: ['purple'], pink: ['pink'], brown: ['brown', 'orange'], tan: ['orange', 'yellow', 'brown', 'white'],
  beige: ['orange', 'yellow', 'white'], shirtless: ['orange', 'brown', 'pink', 'red']
};
const TOPS = ['shirt', 'top', 'tee', 'tank', 'hoodie', 'sleeve', 'sleeves', 'jacket', 'sweater', 'sweatshirt', 'stringer', 'cutoff', 'jersey', 'bra'];
const LEGS = ['shorts', 'pants', 'leggings', 'joggers', 'sweats', 'sweatpants', 'tights', 'jeans', 'bottoms'];

export function parseDesc(desc) {
  const words = String(desc || '').toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(Boolean);
  const out = { shirt: null, legs: null };
  if (words.includes('shirtless') || String(desc || '').toLowerCase().includes('no shirt')) out.shirt = COLOR_WORDS.shirtless;
  let pending = null;
  for (const w of words) {
    if (COLOR_WORDS[w] && w !== 'shirtless') { pending = w; continue; }
    if (pending && TOPS.includes(w)) { if (!out.shirt) out.shirt = COLOR_WORDS[pending]; pending = null; continue; }
    if (pending && LEGS.includes(w)) { if (!out.legs) out.legs = COLOR_WORDS[pending]; pending = null; continue; }
  }
  if (pending && !out.shirt) out.shirt = COLOR_WORDS[pending];
  return out;
}

export function sampleSignature(px, pw, ph, lm) {
  const pick = (pts) => {
    const rs = [], gs = [], bs = [];
    for (const p of pts) {
      const x = Math.round(p[0] * pw);
      const y = Math.round(p[1] * ph);
      if (x < 0 || y < 0 || x >= pw || y >= ph) continue;
      const i = (y * pw + x) * 4;
      rs.push(px[i]); gs.push(px[i + 1]); bs.push(px[i + 2]);
    }
    if (rs.length < 4) return null;
    const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
    return [med(rs), med(gs), med(bs)];
  };
  const L = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const torso = [];
  for (const u of [0.25, 0.4, 0.55, 0.7]) {
    const a = L(lm[11], lm[23], u);
    const b = L(lm[12], lm[24], u);
    for (const v of [0.25, 0.4, 0.5, 0.6, 0.75]) torso.push(L(a, b, v));
  }
  const legs = [];
  for (const u of [0.12, 0.22, 0.32, 0.42]) { legs.push(L(lm[23], lm[25], u)); legs.push(L(lm[24], lm[26], u)); }
  const vis = Math.min(lm[11][3], lm[12][3], lm[23][3], lm[24][3]);
  if (vis < 0.5) return null;
  const shirt = pick(torso);
  if (!shirt) return null;
  const leg = Math.min(lm[25][3], lm[26][3]) >= 0.4 ? pick(legs) : null;
  return { shirt, legs: leg };
}

function dE(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

export class Identity {
  constructor(people) {
    this.people = people;
    this.bind = new Map();
    this.sig = new Map();
    this.ghosts = [];
    this.merges = [];
    this.deny = new Map();
    this.anonN = people.filter((p) => p.anon).length;
  }
  newId() { return 'p' + Math.random().toString(36).slice(2, 8); }
  person(id) { return this.people.find((p) => p.id === id) || null; }
  boundIds() { return new Set(this.bind.values()); }
  taken(trackId) {
    const s = this.boundIds();
    const d = this.deny.get(trackId);
    if (d) for (const x of d) s.add(x);
    return s;
  }
  ban(trackId, pid) {
    if (!this.deny.has(trackId)) this.deny.set(trackId, new Set());
    this.deny.get(trackId).add(pid);
    if (this.bind.get(trackId) === pid) this.bind.delete(trackId);
    this.ghosts = this.ghosts.filter((g) => g.pid !== pid);
  }
  addSample(trackId, s) {
    let g = this.sig.get(trackId);
    if (!g) { g = { shirt: s.shirt.slice(), legs: s.legs ? s.legs.slice() : null, n: 0 }; this.sig.set(trackId, g); }
    const a = g.n < 10 ? 1 / (g.n + 1) : 0.08;
    for (let i = 0; i < 3; i++) g.shirt[i] += (s.shirt[i] - g.shirt[i]) * a;
    if (s.legs) {
      if (!g.legs) g.legs = s.legs.slice();
      else for (let i = 0; i < 3; i++) g.legs[i] += (s.legs[i] - g.legs[i]) * a;
    }
    g.n++;
    const pid = this.bind.get(trackId);
    if (pid && g.n >= 5) {
      const p = this.person(pid);
      if (p) p.sig = { shirt: g.shirt.map(Math.round), legs: g.legs ? g.legs.map(Math.round) : null };
    }
  }
  score(person, g) {
    if (person.sig && person.sig.shirt) {
      let d = dE(rgbToLab(...person.sig.shirt), rgbToLab(...g.shirt));
      if (person.sig.legs && g.legs) d += 0.5 * dE(rgbToLab(...person.sig.legs), rgbToLab(...g.legs));
      return d;
    }
    const want = parseDesc(person.desc);
    if (!want.shirt && !want.legs) return 999;
    if (want.shirt && !want.shirt.includes(colorName(...g.shirt))) return 999;
    if (want.legs && g.legs && !want.legs.includes(colorName(...g.legs))) return 999;
    return want.legs && g.legs ? 10 : 16;
  }
  match(sg, bound, rosterOnly) {
    const cands = this.people.filter((p) => !bound.has(p.id) && !(rosterOnly && p.anon)).map((p) => ({ p, d: this.score(p, sg) })).sort((a, b) => a.d - b.d);
    if (cands.length && cands[0].d < 30 && (cands.length === 1 || cands[1].d - cands[0].d > 7)) return cands[0].p;
    return null;
  }
  resolve(t, track) {
    if (this.bind.has(track.id)) {
      const cur = this.person(this.bind.get(track.id));
      const g = this.sig.get(track.id);
      if (cur && cur.anon && g && g.n >= 5 && g.n % 5 === 0 && g.checked !== g.n) {
        g.checked = g.n;
        const better = this.match(g, this.taken(track.id), true);
        if (better) {
          this.merges.push({ from: cur.id, to: better.id });
          this.bind.set(track.id, better.id);
          return better;
        }
      }
      return cur;
    }
    const bound = this.taken(track.id);
    this.ghosts = this.ghosts.filter((g) => t - g.t < 2.5);
    for (const g of this.ghosts) {
      if (bound.has(g.pid) || !this.person(g.pid)) continue;
      const dist = Math.hypot(g.box.cx - track.box.cx, g.box.cy - track.box.cy) / Math.max(g.box.size, track.box.size);
      if (dist < 0.8) {
        this.bind.set(track.id, g.pid);
        this.ghosts = this.ghosts.filter((x) => x !== g);
        return this.person(g.pid);
      }
    }
    const sg = this.sig.get(track.id);
    if ((!sg || sg.n < 5) && t - track.born < 4) return null;
    if (sg && sg.n >= 5) {
      const hit = this.match(sg, bound, false);
      if (hit) {
        this.bind.set(track.id, hit.id);
        return hit;
      }
    }
    this.anonN++;
    const p = { id: this.newId(), name: 'Lifter ' + this.anonN, desc: '', anon: true, sig: null, faces: [], weight: null, weightT: 0, byMove: {}, lock: null };
    this.people.push(p);
    this.bind.set(track.id, p.id);
    return p;
  }
  lost(t, track) {
    const pid = this.bind.get(track.id);
    if (pid) this.ghosts.push({ t, pid, box: track.box });
    this.bind.delete(track.id);
    this.sig.delete(track.id);
    this.deny.delete(track.id);
  }
  assign(trackId, personId) {
    const old = this.bind.get(trackId);
    if (old === personId) return null;
    for (const [tid, pid] of this.bind) {
      if (pid === personId && tid !== trackId) this.bind.delete(tid);
    }
    this.bind.set(trackId, personId);
    const g = this.sig.get(trackId);
    const p = this.person(personId);
    if (p && g && g.n >= 3) p.sig = { shirt: g.shirt.map(Math.round), legs: g.legs ? g.legs.map(Math.round) : null };
    return old || null;
  }
}
