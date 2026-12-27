import { loadPose } from './pose.js';
import { Tracker, Lifter, Identity, sampleSignature, VERSION, PLAN, planDay } from './engine.js';
import { Session, loadData, freshData } from './session.js';
import { Sync } from './sync.js';
import { h, icon, sheet, toast, bubbles, fmtWeight, weightStepper, fmtTime, PALETTE } from './ui.js';
import { StackReader, SnapReader, stackWeight, snapVector, snapClassify, STACK_W, STACK_H, SNAP_N } from './zones.js';
import { loadFaces, facesReady, faceGeom, describe, faceMatch, faceDist, enroll } from './faces.js';

const q = new URLSearchParams(location.search);
const AUX = !!q.get('aux');
const SKEY = AUX ? 'spotter.aux.v1' : 'spotter.session.v1';
const $ = (id) => document.getElementById(id);
const video = $('video');
const overlay = $('overlay');
const ctx = overlay.getContext('2d');
const sampler = document.createElement('canvas');
const sctx = sampler.getContext('2d', { willReadFrequently: true });

let storage = null;
try { storage = window.localStorage; storage.getItem('x'); } catch (e) { storage = null; }
if (q.get('fresh') && storage) storage.removeItem(SKEY);
const session = new Session(storage ? loadData(storage, SKEY) : freshData(), storage, SKEY);
if (q.get('room')) session.d.room = q.get('room');
const today = new Date().toDateString();
if (session.d.sigDay !== today) {
  session.d.sigDay = today;
  for (const p of session.d.people) p.sig = null;
}
session.rollDay(Date.now());
session.save();

const tracker = new Tracker();
const identity = new Identity(session.d.people);
const lifters = new Map();
let pose = null;
let running = false;
let frameN = 0;
let lastFrameMs = 0;
let camTrack = null;
let camT0 = 0;
let fps = 0;
let view = [];
let liveDirty = true;
let lastLive = 0;
let netUp = 0;
const colorOf = new Map();

$('ver').textContent = 'v' + VERSION;
$('ver2').textContent = 'v' + VERSION;
$('btnLog').appendChild(icon('list'));
$('btnShare').appendChild(icon('share'));
$('btnSetup').appendChild(icon('gear'));
$('btnZones').appendChild(icon('weight'));
if (AUX) {
  $('btnLog').style.display = 'none';
  $('btnShare').style.display = 'none';
  $('btnSetup').style.display = 'none';
  $('btnPeople').style.display = 'none';
  $('btnShare2').style.display = 'none';
  $('intro').textContent = 'Second camera. Point it at the weight stack or the dumbbell stand. It only reads the weight and sends the number to the main camera. No video is saved or sent.';
}

const sync = new Sync({
  room: session.d.room,
  role: AUX ? 'board' : 'watch',
  brokers: q.get('broker') ? [q.get('broker')] : null,
  on: {
    cmd: (c) => {
      if (c && c.op === 'reading') {
        if (c.id && session.seen.has(c.id)) return;
        if (c.id) session.seen.add(c.id);
        const w = Number(c.w);
        if (c.kind === 'plates') { if (w >= 0 && w < 2000) remotePlates = { w, t: Date.now() }; return; }
        if (w > 0 && w < 2000) assignReading({ kind: c.kind === 'snap' ? 'snap' : 'stack', w, box: null, zid: null, name: String(c.name || '').slice(0, 40) }, performance.now() / 1000);
        return;
      }
    },
    hello: () => { session.dirty = true; liveDirty = true; lastLive = 0; },
    status: (s) => { netUp = s.up; setStatus(); }
  }
});
sync.connect();

function setStatus() {
  $('dot').className = 'dot' + (netUp > 0 ? ' on' : '');
  $('status').textContent = running ? Math.round(fps) + ' fps' : (netUp > 0 ? 'Online' : 'Offline');
}

function boardUrl() {
  const u = new URL('./', location.href);
  u.search = '?room=' + session.d.room;
  return u.href;
}

function colorFor(pid) {
  if (!colorOf.has(pid)) colorOf.set(pid, colorOf.size);
  const i = colorOf.get(pid);
  return { c: PALETTE[i % PALETTE.length], dash: i >= PALETTE.length };
}

const candCache = new Map();
function candsFor(p) {
  const day = planDay(session.dayFor(p));
  if (!day) return null;
  const key = day.key + ':' + session.d.moves.length;
  if (!candCache.has(key)) {
    const keys = day.moves.map((m) => m[0]);
    candCache.set(key, keys.map((k) => session.d.moves.find((m) => m.key === k)).filter(Boolean).concat(session.d.moves.filter((m) => m.custom)));
  }
  return candCache.get(key);
}

function ctxFor(p, cur) {
  const now = Date.now();
  const pr = session.progress(p, now);
  const wall0 = now - (performance.now() / 1000 - cur.t0) * 1000;
  let src = '';
  if (p.weightSrc === 'stack' && p.weightT >= wall0 - 4000) src = 'stack';
  else if (p.weightSrc === 'snap' && now - p.weightT < 1800000) src = 'snap';
  return { src, next: pr.next, done: pr.done, target: pr.target };
}

function lifterFor(p) {
  let l = lifters.get(p.id);
  if (!l) { l = new Lifter(session.d.cfg, session.d.moves); l.ctx = (cur) => { const who = session.person(l.pid); return who ? ctxFor(who, cur) : null; }; lifters.set(p.id, l); }
  l.pid = p.id;
  l.cands = candsFor(p);
  return l;
}

function platesFor(p) {
  const tr = view.find((v) => v.p === p);
  let best = null;
  for (const z of session.d.zones) {
    if (z.kind !== 'plates') continue;
    const st = zstate.get(z.id);
    if (!st || typeof st.w !== 'number') continue;
    const d = tr ? Math.hypot(tr.tr.box.cx - (z.x + z.w / 2), tr.tr.box.cy - (z.y + z.h / 2)) : 0;
    if (!best || d < best.d) best = { w: st.w, d };
  }
  if (best) return best.w;
  if (remotePlates && Date.now() - remotePlates.t < 7200000) return remotePlates.w;
  return null;
}

function handle(p, evs, t) {
  for (const e of evs) {
    if (e.type === 'rep' || e.type === 'drop') liveDirty = true;
    if (e.type === 'rep') {
      const m = session.d.moves.find((x) => x.key === e.move);
      const pw = m && m.eq === 'plates' ? platesFor(p) : null;
      if (pw != null) {
        if (!(p.weight === pw && p.weightSrc === 'plates' && Date.now() - p.weightT < 20000)) applyWeight(p, pw, { kind: 'plates' });
      } else claimPending(p, t);
    }
    if (e.type === 'set') {
      const now = Date.now();
      const set = session.logSet(p, e, now - (t - e.t1) * 1000, now - (t - e.t0) * 1000);
      liveDirty = true;
      toast(p.name + ' · ' + session.moveName(set.move) + ' · ' + (set.weight != null ? fmtWeight(set.weight, session.d.unit) + ' × ' : '') + set.reps + ' reps');
    }
  }
}

function prune(pid) {
  const p = session.person(pid);
  if (!p || !p.anon) return;
  if (session.d.sets.some((s) => s.pid === pid)) return;
  if (p.weight != null || identity.boundIds().has(pid)) return;
  const l = lifters.get(pid);
  if (l && l.cur) return;
  session.d.people.splice(session.d.people.indexOf(p), 1);
  lifters.delete(pid);
}

const zcan = document.createElement('canvas');
const zctx = zcan.getContext('2d', { willReadFrequently: true });
const zstate = new Map();
const pending = [];
let remotePlates = null;
let lastZoneT = 0;
let drawing = null;

function zoneGray(z, w, h) {
  if (zcan.width !== w || zcan.height !== h) { zcan.width = w; zcan.height = h; }
  const W = video.videoWidth;
  const H = video.videoHeight;
  zctx.drawImage(video, z.x * W, z.y * H, z.w * W, z.h * H, 0, 0, w, h);
  const px = zctx.getImageData(0, 0, w, h).data;
  const g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
  return g;
}

function zoneState(z) {
  let st = zstate.get(z.id);
  if (!st) {
    st = { reader: z.kind === 'stack' ? new StackReader() : new SnapReader(), w: undefined, sentT: -99, res: null, near: null };
    zstate.set(z.id, st);
  }
  return st;
}

function wristDist(v, z, aspect) {
  const cx = (z.x + z.w / 2) * aspect;
  const cy = z.y + z.h / 2;
  let best = 9;
  for (const i of [15, 16]) {
    const p = v.tr.pose.lm[i];
    if (p[3] < 0.3) continue;
    best = Math.min(best, Math.hypot(p[0] * aspect - cx, p[1] - cy));
  }
  if (best === 9) best = Math.hypot(v.tr.box.cx - cx, v.tr.box.cy - cy) + 0.2;
  return best;
}

function applyWeight(p, w, rd) {
  const fresh = p.weight === w && Date.now() - p.weightT < 600000;
  act({ op: 'weight', pid: p.id, v: w, src: rd.kind });
  if (rd.kind === 'snap' && rd.zid && zstate.get(rd.zid)) zstate.get(rd.zid).holder = p.id;
  if (!fresh) toast(p.name + ' · ' + fmtWeight(w, session.d.unit) + (rd.kind === 'stack' ? ' on the stack' : rd.kind === 'plates' ? ' on the plates' : ' from the stand'));
}

function assignReading(rd, t) {
  const people = view.filter((v) => v.p);
  const aspect = video.videoWidth / Math.max(1, video.videoHeight);
  let pick = null;
  if (rd.kind === 'stack') {
    const liveOnes = people.filter((v) => { const lv = v.l.live(); return lv && t - lv.last < 6; });
    if (liveOnes.length === 1) pick = liveOnes[0];
    else if (liveOnes.length > 1) {
      if (rd.box) pick = liveOnes.slice().sort((a, b) => wristDist(a, rd.box, aspect) - wristDist(b, rd.box, aspect))[0];
      else pick = liveOnes.slice().sort((a, b) => b.l.live().last - a.l.live().last)[0];
    } else if (people.length === 1) pick = people[0];
  } else {
    const st = rd.zid ? zstate.get(rd.zid) : null;
    if (st && st.near && t - st.near.t < 8 && session.person(st.near.pid)) { applyWeight(session.person(st.near.pid), rd.w, rd); return; }
    if (people.length === 1) pick = people[0];
  }
  if (pick) { applyWeight(pick.p, rd.w, rd); return; }
  pending.push({ kind: rd.kind, w: rd.w, t });
  while (pending.length > 4) pending.shift();
}

function claimPending(p, t) {
  for (let i = 0; i < pending.length; i++) {
    const rd = pending[i];
    if (t - rd.t > (rd.kind === 'stack' ? 30 : 180)) { pending.splice(i, 1); i--; continue; }
    pending.splice(i, 1);
    applyWeight(p, rd.w, rd);
    return;
  }
}

function emitReading(z, w, t) {
  if (AUX) sync.sendCmd({ op: 'reading', kind: z.kind, w, name: z.name });
  else assignReading({ kind: z.kind, w, box: z, zid: z.id }, t);
}

function readZones(t) {
  if (t - lastZoneT < 0.19 || !video.videoWidth || drawing) return;
  lastZoneT = t;
  const aspect = video.videoWidth / video.videoHeight;
  for (const z of session.d.zones) {
    const st = zoneState(z);
    if (z.kind === 'stack') {
      const res = st.reader.push(t, zoneGray(z, STACK_W, STACK_H));
      st.res = res;
      if (res.active && res.stable) {
        const w = stackWeight(z, res.f);
        if (w != null && (w !== st.w || t - st.sentT > 15)) { st.w = w; st.sentT = t; emitReading(z, w, t); }
      }
    } else if (z.kind === 'plates') {
      const res = st.reader.push(t, zoneGray(z, SNAP_N, SNAP_N), z.ex || []);
      st.res = res;
      if (res.changed) st.w = res.label;
      if (AUX && typeof st.w === 'number' && (res.changed || t - st.sentT > 10)) { st.sentT = t; emitReading(z, st.w, t); }
    } else {
      const reach = Math.max(z.w * aspect, z.h) * 0.9 + 0.06;
      for (const v of view) {
        if (v.p && wristDist(v, z, aspect) < reach) st.near = { pid: v.p.id, t };
      }
      const res = st.reader.push(t, zoneGray(z, SNAP_N, SNAP_N), z.ex || []);
      st.res = res;
      if (res.changed) {
        st.w = res.label;
        if (res.label === null && st.holder) {
          const hp = session.person(st.holder);
          if (hp && hp.weightSrc === 'snap') hp.weightSrc = '';
          st.holder = null;
        }
        if (res.label !== null && res.label !== undefined) { st.sentT = t; emitReading(z, res.label, t); }
      }
    }
  }
}

const faceState = new Map();
let faceBusy = false;
let faceMode = '';

function faceFor(trackId) {
  let fs = faceState.get(trackId);
  if (!fs) { fs = { votes: {}, last: -9, ok: false, miss: 0, buf: [], confirmed: null }; faceState.set(trackId, fs); }
  return fs;
}

function rebind(trackId, toPid) {
  const fromPid = identity.assign(trackId, toPid);
  if (fromPid && fromPid !== toPid) {
    const lf = lifters.get(fromPid);
    if (lf) {
      if (lf.cur || !lifters.has(toPid)) lifters.set(toPid, lf);
      lifters.delete(fromPid);
    }
    const from = session.person(fromPid);
    if (from && from.anon) session.merge(fromPid, toPid);
  }
  session.save();
  liveDirty = true;
  chipKey = '';
  return fromPid;
}

function confirmFace(trackId, pid) {
  const fs = faceFor(trackId);
  fs.confirmed = pid;
  fs.ok = true;
  fs.miss = 0;
  const p = session.person(pid);
  if (!p) return;
  let first = true;
  for (const d of fs.buf) { enroll(p, d, first); first = false; }
  fs.buf = [];
  session.save();
}

function onFace(trackId, d) {
  const fs = faceState.get(trackId);
  if (!fs) return;
  const pid = identity.bind.get(trackId);
  const cur = pid ? session.person(pid) : null;
  const m = faceMatch(session.d.people, d);
  if (m.known) {
    if (cur && cur.id === m.p.id) {
      fs.ok = true;
      fs.miss = 0;
      if (enroll(cur, d, false)) session.save();
      return;
    }
    fs.votes[m.p.id] = (fs.votes[m.p.id] || 0) + 1;
    if (fs.votes[m.p.id] >= 2 || m.d < 0.4) {
      rebind(trackId, m.p.id);
      fs.ok = true;
      fs.miss = 0;
      fs.votes = {};
      toast('Recognized ' + m.p.name);
    }
    return;
  }
  if (!cur) { fs.buf.push(d); if (fs.buf.length > 6) fs.buf.shift(); return; }
  if (cur.faces && cur.faces.length) {
    const near = Math.min(...cur.faces.map((f) => faceDist(f, d)));
    if (near > 0.62 && fs.confirmed !== cur.id) {
      fs.miss++;
      if (fs.miss >= 3) {
        identity.ban(trackId, cur.id);
        fs.miss = 0;
        fs.ok = false;
        fs.buf = [d];
        liveDirty = true;
        chipKey = '';
      }
    }
    return;
  }
  fs.buf.push(d);
  if (fs.buf.length > 6) fs.buf.shift();
  if (fs.confirmed === cur.id) { confirmFace(trackId, cur.id); return; }
  if (fs.buf.length >= 3) {
    const b = fs.buf.slice(-3);
    if (faceDist(b[0], b[1]) < 0.5 && faceDist(b[1], b[2]) < 0.5 && faceDist(b[0], b[2]) < 0.5) {
      let first = true;
      for (const x of b) { enroll(cur, x, first); first = false; }
      fs.buf = [];
      fs.ok = true;
      session.save();
    }
  }
}

let faceRest = 0;
function faceTick(t) {
  if (!facesReady() || faceBusy || t < faceRest) return;
  let pick = null;
  for (const v of view) {
    const fs = faceFor(v.tr.id);
    const wait = fs.ok ? 5 : 0.5;
    if (t - fs.last < wait) continue;
    if (!pick || fs.last < pick.fs.last) pick = { v, fs };
  }
  if (!pick) return;
  pick.fs.last = t;
  const g = faceGeom(pick.v.tr.pose.lm, video.videoWidth, video.videoHeight);
  if (!g) return;
  faceBusy = true;
  const id = pick.v.tr.id;
  const began = performance.now();
  const done = () => { faceBusy = false; faceRest = performance.now() / 1000 + Math.max(0.3, (performance.now() - began) / 1000 * 3); };
  describe(video, g).then((d) => { done(); if (d) onFace(id, d); }, done);
}

function process(nowMs) {
  const t = nowMs / 1000;
  if (AUX) { readZones(t); frameN++; return; }
  const res = pose.detectForVideo(video, nowMs);
  const poses = res.landmarks.map((lm, k) => ({
    lm: lm.map((p) => [p.x, p.y, p.z, p.visibility || 0]),
    w: res.worldLandmarks[k].map((p) => [p.x, p.y, p.z])
  }));
  const aspect = video.videoWidth / video.videoHeight;
  const nPeople = session.d.people.length;
  const r = tracker.update(t, poses, aspect);
  for (const tr of r.lost) {
    const pid = identity.bind.get(tr.id);
    identity.lost(t, tr);
    faceState.delete(tr.id);
    if (pid) prune(pid);
  }
  if (frameN % 4 === 0 && r.active.length) {
    const sw = 256;
    const sh = Math.max(8, Math.round(sw / aspect));
    if (sampler.width !== sw || sampler.height !== sh) { sampler.width = sw; sampler.height = sh; }
    sctx.drawImage(video, 0, 0, sw, sh);
    const px = sctx.getImageData(0, 0, sw, sh).data;
    for (const tr of r.active) {
      const s = sampleSignature(px, sw, sh, tr.pose.lm);
      if (s) identity.addSample(tr.id, s);
    }
  }
  const next = [];
  const visible = new Set();
  for (const tr of r.active) {
    const p = identity.resolve(t, tr);
    if (!p) { next.push({ tr, p: null, l: null }); continue; }
    while (identity.merges.length) {
      const m = identity.merges.shift();
      const lf = lifters.get(m.from);
      if (lf) { lifters.set(m.to, lf); lifters.delete(m.from); }
      session.merge(m.from, m.to);
      liveDirty = true;
    }
    visible.add(p.id);
    const l = lifterFor(p);
    handle(p, l.update(t, tr.pose, aspect), t);
    next.push({ tr, p, l });
  }
  for (const [pid, l] of lifters) {
    if (visible.has(pid)) continue;
    const p = session.person(pid);
    if (!p) { lifters.delete(pid); continue; }
    const evs = [];
    l.tick(t, evs);
    handle(p, evs, t);
  }
  if (session.d.people.length !== nPeople) { session.save(); liveDirty = true; }
  if (next.length !== view.length) liveDirty = true;
  view = next;
  readZones(t);
  faceTick(t);
  frameN++;
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

function draw() {
  if (!video.videoWidth) return;
  const fit = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight));
  const W = Math.round(video.videoWidth * fit);
  const H = Math.round(video.videoHeight * fit);
  if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
  ctx.clearRect(0, 0, W, H);
  const k = Math.max(W, H) / 640;
  ctx.font = '600 ' + Math.round(13 * k) + 'px system-ui, sans-serif';
  for (const z of session.d.zones.concat(drawing && drawing.rect ? [{ ...drawing.rect, id: '', name: '', kind: drawing.kind }] : [])) {
    ctx.strokeStyle = '#C5613F';
    ctx.lineWidth = 2 * k;
    ctx.setLineDash([8 * k, 5 * k]);
    ctx.strokeRect(z.x * W, z.y * H, z.w * W, z.h * H);
    ctx.setLineDash([]);
    const st = zstate.get(z.id);
    let label = z.name;
    if (st && st.w !== undefined && st.w !== null) label += '  ' + fmtWeight(st.w, session.d.unit);
    else if (st && st.w === null && z.kind === 'snap') label += '  docked';
    if (st && st.res && st.res.active && z.kind === 'stack') {
      ctx.fillStyle = '#C5613F';
      if (st.res.f) ctx.fillRect(z.x * W, (z.y + z.h * st.res.f) * H - k, z.w * W, 2 * k);
    }
    if (label) {
      const tw = ctx.measureText(label).width;
      const lx = Math.max(2, Math.min(W - tw - 12 * k, z.x * W));
      const ly = Math.max(22 * k, z.y * H - 6 * k);
      ctx.fillStyle = '#151515E0';
      ctx.beginPath();
      ctx.roundRect(lx, ly - 17 * k, tw + 12 * k, 22 * k, 11 * k);
      ctx.fill();
      ctx.fillStyle = '#F5F4F0';
      ctx.fillText(label, lx + 6 * k, ly - 1 * k);
    }
  }
  for (const v of view) {
    const lm = v.tr.pose.lm;
    const col = v.p ? colorFor(v.p.id) : { c: '#A4A39E', dash: true };
    ctx.strokeStyle = col.c;
    ctx.fillStyle = col.c;
    ctx.lineWidth = 3 * k;
    ctx.lineCap = 'round';
    ctx.setLineDash(col.dash ? [6 * k, 6 * k] : []);
    ctx.beginPath();
    for (const [a, b] of BONES) {
      if (lm[a][3] < 0.4 || lm[b][3] < 0.4) continue;
      ctx.moveTo(lm[a][0] * W, lm[a][1] * H);
      ctx.lineTo(lm[b][0] * W, lm[b][1] * H);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (!v.p) continue;
    const live = v.l.live();
    let label = v.p.name;
    if (live && live.reps >= 1) label += '  ' + session.moveName(live.move) + ' ' + live.reps;
    ctx.font = '600 ' + Math.round(15 * k) + 'px system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    const x = Math.max(4, Math.min(W - tw - 16 * k, lm[0][0] * W - tw / 2 - 8 * k));
    const y = Math.max(26 * k, lm[0][1] * H - 30 * k);
    ctx.fillStyle = '#151515E0';
    ctx.beginPath();
    ctx.roundRect(x, y - 19 * k, tw + 16 * k, 26 * k, 13 * k);
    ctx.fill();
    ctx.fillStyle = col.c;
    ctx.fillText(label, x + 8 * k, y - 1 * k);
  }
}

let chipKey = '';
function drawChips() {
  const rows = view.filter((v) => v.p).map((v) => {
    const live = v.l.live();
    const move = live ? live.move : null;
    const cw = session.currentWeight(v.p, move);
    const pr = session.progress(v.p, Date.now());
    const next = !pr.day ? 'Waiting' : (pr.next ? 'Next: ' + session.moveName(pr.next) + ' ' + (pr.done[pr.next] || 0) + '/' + pr.target[pr.next] : planDay(pr.day).name + ' done');
    return { p: v.p, tr: v.tr, live, w: cw.w, next };
  });
  const key = JSON.stringify(rows.map((r) => [r.p.id, r.p.name, r.live ? r.live.move : '', r.live ? r.live.reps : 0, r.w, r.next]));
  if (key === chipKey) return;
  chipKey = key;
  $('chips').replaceChildren(...rows.map((r) => h('button', { class: 'chip', onclick: () => personSheet(r.p.id, r.tr.id) },
    h('div', { class: 'who' }, h('span', { class: 'swatch', style: 'background:' + colorFor(r.p.id).c }), r.p.name),
    h('div', { class: 'what' }, r.live ? session.moveName(r.live.move) : r.next),
    h('div', { class: 'reps num' }, r.live ? String(r.live.reps) : '–'),
    h('div', { class: 'what' }, fmtWeight(r.w, session.d.unit)))));
}

function publish(force) {
  const now = Date.now();
  if (session.dirty) {
    sync.publishState(session.statePayload(now));
    session.dirty = false;
  }
  if ((liveDirty && now - lastLive > 600) || now - lastLive > 5000 || force) {
    const live = view.filter((v) => v.p).map((v) => {
      const lv = v.l.live();
      const cw = session.currentWeight(v.p, lv ? lv.move : null);
      return { pid: v.p.id, move: lv ? lv.move : null, reps: lv ? lv.reps : 0, w: cw.w };
    });
    sync.publishLive({ epoch: session.d.epoch, ts: now, on: running, live });
    lastLive = now;
    liveDirty = false;
  }
}
setInterval(() => publish(false), 300);
setInterval(() => {
  if (!running) return;
  const nowMs = performance.now();
  if (nowMs - lastFrameMs < 1500) return;
  const t = nowMs / 1000;
  for (const [pid, l] of lifters) {
    const p = session.person(pid);
    if (!p) continue;
    const evs = [];
    l.tick(t, evs);
    handle(p, evs, t);
  }
  if (view.length) { view = []; liveDirty = true; drawChips(); draw(); }
}, 1000);
window.spotter = { session, view: () => view, lifters, identity, sync, zstate, faceState, pending, faceMode: () => faceMode };

function loop(nowMs) {
  if (!running) return;
  const gap = 1000 / session.d.cfg.maxFps;
  if (nowMs - lastFrameMs >= gap - 4 && video.readyState >= 2 && !video.paused) {
    const dt = nowMs - lastFrameMs;
    lastFrameMs = nowMs;
    if (dt < 2000) fps = fps ? fps * 0.9 + (1000 / dt) * 0.1 : 1000 / dt;
    try { process(nowMs); } catch (e) { $('status').textContent = String(e.message || e).slice(0, 60); }
    draw();
    drawChips();
    if (frameN % 15 === 0) { setStatus(); easeCamera(nowMs); }
  }
  schedule();
}
function easeCamera(nowMs) {
  if (!camTrack || session.d.cfg.res === 'std' || nowMs - camT0 < 20000 || !(fps > 0) || fps >= 8) return;
  session.d.cfg.res = 'std';
  session.save();
  camTrack.applyConstraints({ width: { ideal: 1920 }, height: { ideal: 1080 } }).then(() => toast('Camera dropped to 1080p to keep up'), () => toast('Camera is slow. Reload the page to use 1080p'));
}
function schedule() {
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback((now) => loop(now));
  else requestAnimationFrame(loop);
}

async function start() {
  const msg = $('startMsg');
  $('btnStart').disabled = true;
  try {
    msg.textContent = 'Opening camera';
    if (q.get('src')) {
      video.src = q.get('src');
      video.loop = !!q.get('loop');
    } else {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: session.d.cfg.facing }, width: { ideal: session.d.cfg.res === 'std' ? 1920 : 3840 }, height: { ideal: session.d.cfg.res === 'std' ? 1080 : 2160 }, frameRate: { ideal: 30 } } });
      video.srcObject = stream;
      camTrack = stream.getVideoTracks()[0] || null;
      camT0 = performance.now();
    }
    if (!AUX) {
      msg.textContent = 'Loading the pose model';
      const loaded = await loadPose({ model: session.d.cfg.model, numPoses: session.d.cfg.numPoses, delegate: q.get('delegate') || 'GPU' });
      pose = loaded.pose;
      if (!q.get('nofaces')) loadFaces().then((b) => { faceMode = b; }, () => { faceMode = 'off'; });
    }
    await video.play();
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { msg.textContent = ''; }
    running = true;
    $('start').style.display = 'none';
    schedule();
  } catch (e) {
    $('btnStart').disabled = false;
    msg.textContent = 'Could not start: ' + (e && e.message ? e.message : e);
  }
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && running) {
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { fps = 0; }
  }
});

function toNorm(e) {
  const W = video.videoWidth;
  const H = video.videoHeight;
  const r = overlay.getBoundingClientRect();
  const s = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * s) / 2;
  const oy = (r.height - H * s) / 2;
  return [Math.max(0, Math.min(1, (e.clientX - r.left - ox) / (W * s))), Math.max(0, Math.min(1, (e.clientY - r.top - oy) / (H * s)))];
}

function startDraw(kind, zid) {
  if (!video.videoWidth) { toast('Start the camera first'); return; }
  if (openSheet) openSheet.close();
  drawing = { kind, zid: zid || null, a: null, rect: null };
  overlay.style.touchAction = 'none';
  $('hint').textContent = kind === 'stack' ? 'Drag a box around the whole weight stack, top plate to bottom plate' : kind === 'plates' ? 'Drag a box around the plates on the machine' : 'Drag a box around the dumbbell stand';
  $('hint').style.display = 'block';
}
overlay.addEventListener('pointerdown', (e) => {
  if (!drawing) return;
  e.preventDefault();
  overlay.setPointerCapture(e.pointerId);
  drawing.a = toNorm(e);
  drawing.rect = null;
});
overlay.addEventListener('pointermove', (e) => {
  if (!drawing || !drawing.a) return;
  const b = toNorm(e);
  drawing.rect = { x: Math.min(drawing.a[0], b[0]), y: Math.min(drawing.a[1], b[1]), w: Math.abs(b[0] - drawing.a[0]), h: Math.abs(b[1] - drawing.a[1]) };
  if (!running || video.paused) draw();
});
overlay.addEventListener('pointerup', () => {
  if (!drawing || !drawing.a) return;
  const d = drawing;
  d.a = null;
  if (!d.rect || d.rect.w < 0.015 || d.rect.h < 0.03) { d.rect = null; return; }
  drawing = null;
  overlay.style.touchAction = '';
  $('hint').style.display = 'none';
  let z = d.zid ? session.d.zones.find((x) => x.id === d.zid) : null;
  if (z) Object.assign(z, d.rect);
  else {
    z = { id: 'z' + Math.random().toString(36).slice(2, 8), kind: d.kind, name: d.kind === 'stack' ? 'Stack' : d.kind === 'plates' ? 'Leg press' : 'Dumbbells', ...d.rect, plates: 0, first: 0, step: 10, cal: [], ex: [] };
    session.d.zones.push(z);
  }
  zstate.delete(z.id);
  session.save();
  setTimeout(() => zoneSheet(z.id), 350);
});

overlay.addEventListener('click', (e) => {
  const W = video.videoWidth;
  const H = video.videoHeight;
  if (!W || drawing || Date.now() - sheetClosedAt < 400) return;
  const [nx, ny] = toNorm(e);
  const aspect = W / H;
  for (const z of session.d.zones) {
    if (nx >= z.x && nx <= z.x + z.w && ny >= z.y && ny <= z.y + z.h) { zoneSheet(z.id); return; }
  }
  let best = null;
  for (const v of view) {
    const b = v.tr.box;
    if (nx * aspect >= b.x0 - 0.03 && nx * aspect <= b.x1 + 0.03 && ny >= b.y0 - 0.03 && ny <= b.y1 + 0.03) {
      if (!best || b.size < best.tr.box.size) best = v;
    }
  }
  if (best && best.p) personSheet(best.p.id, best.tr.id);
});

let openSheet = null;
let sheetClosedAt = 0;
function refreshOpen() {
  chipKey = '';
  if (openSheet) openSheet.redraw();
}
function open(title, build) {
  if (openSheet) openSheet.close();
  const s = sheet(title, build);
  s.onclose = () => { if (openSheet === s) openSheet = null; sheetClosedAt = Date.now(); };
  openSheet = s;
  return s;
}
function act(cmd) {
  session.apply(cmd, Date.now());
  liveDirty = true;
  chipKey = '';
}

function personSheet(pid, trackId) {
  open('Lifter', (body, api) => {
    const p = session.person(pid);
    if (!p) { api.close(); return; }
    const name = h('input', { value: p.anon ? '' : p.name, placeholder: p.name, maxlength: 40 });
    name.addEventListener('change', () => { if (name.value.trim()) { act({ op: 'person', pid, name: name.value }); if (identity.bind.get(trackId) === pid) confirmFace(trackId, pid); api.redraw(); } });
    body.append(h('div', { class: 'label' }, 'Name'), name);
    const nf = p.faces ? p.faces.length : 0;
    body.append(h('div', { class: 'row', style: 'margin-top:8px' },
      h('div', { class: 'grow sub' }, nf ? 'Face remembered on this phone (' + nf + ' looks). Recognized automatically from now on.' : (facesReady() ? 'Face not learned yet. Name them while they face the camera.' : 'Face memory is loading or off.')),
      nf ? h('button', { class: 'bubble', onclick: () => { act({ op: 'person', pid, forgetFace: true }); const fs = faceState.get(trackId); if (fs) { fs.ok = false; fs.buf = []; fs.confirmed = null; } api.redraw(); } }, 'Forget') : null));
    const others = session.d.people.filter((x) => x.id !== pid && !x.anon);
    if (others.length) {
      body.append(h('div', { class: 'label' }, 'This is actually'),
        bubbles(others.map((x) => ({ value: x.id, label: x.name })), null, (to) => {
          rebind(trackId, to);
          confirmFace(trackId, to);
          api.close();
          toast('Marked as ' + session.person(to).name);
        }));
    }
    body.append(h('div', { class: 'label' }, 'Workout today'), dayBubbles(session.dayFor(p), (d) => { act({ op: 'day', pid, day: d }); api.redraw(); }));
    body.append(h('div', { class: 'label' }, 'How to spot them (shirt and shorts colors)'));
    const desc = h('input', { value: p.desc || '', placeholder: 'black shirt, grey shorts', maxlength: 200 });
    desc.addEventListener('change', () => act({ op: 'person', pid, desc: desc.value }));
    body.append(desc);
  });
}

function dayBubbles(cur, pick) {
  return bubbles(PLAN.map((d) => ({ value: d.key, label: d.name })).concat([{ value: null, label: 'Any' }]), cur || null, pick);
}

function drawStartDay() {
  $('dayPick').replaceChildren(h('div', { class: 'label', style: 'text-align:center' }, 'Today’s workout'), dayBubbles(session.d.day, (d) => { act({ op: 'day', day: d }); drawStartDay(); }));
}

function setupSheet() {
  open('Setup', (body, api) => {
    body.append(h('div', { class: 'label' }, 'Today’s workout for everyone'), dayBubbles(session.d.day, (d) => { act({ op: 'day', day: d }); drawStartDay(); api.redraw(); }));
    body.append(h('div', { class: 'label' }, 'People'));
    for (const p of session.d.people.filter((x) => !x.anon)) {
      const n = h('input', { value: p.name, maxlength: 40, style: 'flex:0 0 34%' });
      const d = h('input', { value: p.desc || '', placeholder: 'black shirt, grey shorts', maxlength: 200 });
      n.addEventListener('change', () => act({ op: 'person', pid: p.id, name: n.value }));
      d.addEventListener('change', () => act({ op: 'person', pid: p.id, desc: d.value }));
      const hasSets = session.d.sets.some((s) => s.pid === p.id);
      body.append(h('div', { class: 'row', style: 'margin-bottom:8px' }, n, d,
        hasSets ? null : h('button', { class: 'iconbtn', 'aria-label': 'Remove', onclick: () => { act({ op: 'removePerson', pid: p.id }); api.redraw(); } }, icon('trash'))));
    }
    const nn = h('input', { placeholder: 'Name', maxlength: 40, style: 'flex:0 0 34%' });
    const nd = h('input', { placeholder: 'black shirt, grey shorts', maxlength: 200 });
    body.append(h('div', { class: 'row' }, nn, nd, h('button', { class: 'iconbtn', 'aria-label': 'Add person', onclick: () => { if (nn.value.trim()) { act({ op: 'addPerson', name: nn.value, desc: nd.value }); api.redraw(); } } }, icon('plus'))));

    body.append(h('div', { class: 'label' }, 'Movement names'));
    for (const m of session.d.moves) {
      const i = h('input', { value: m.name, maxlength: 40 });
      i.addEventListener('change', () => { act({ op: 'move', key: m.key, name: i.value }); });
      body.append(h('div', { class: 'row', style: 'margin-bottom:8px' }, i));
    }
    let joint = 'elbow';
    const cn = h('input', { placeholder: 'New movement', maxlength: 40 });
    const jb = h('div', null);
    const drawJ = () => jb.replaceChildren(bubbles([{ value: 'elbow', label: 'Elbow bends' }, { value: 'shoulder', label: 'Arm raises' }, { value: 'hip', label: 'Hip hinges' }, { value: 'knee', label: 'Knee bends' }], joint, (j) => { joint = j; drawJ(); }));
    drawJ();
    body.append(h('div', { class: 'row', style: 'margin-bottom:8px' }, cn, h('button', { class: 'iconbtn', 'aria-label': 'Add movement', onclick: () => { if (cn.value.trim()) { act({ op: 'move', name: cn.value, joint }); api.redraw(); } } }, icon('plus'))), jb);

    const cfg = session.d.cfg;
    const opt = (label, items, key, reload) => {
      body.append(h('div', { class: 'label' }, label), bubbles(items, cfg[key], (v) => { cfg[key] = v; session.save(); api.redraw(); if (reload && running) toast('Reload the page to apply'); }));
    };
    opt('Most people in view', [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) })), 'numPoses', true);
    opt('Pose model', [{ value: 'lite', label: 'Fast' }, { value: 'full', label: 'Accurate' }], 'model', true);
    opt('Camera', [{ value: 'environment', label: 'Back' }, { value: 'user', label: 'Front' }], 'facing', true);
    opt('Camera detail', [{ value: 'high', label: '4K zoom' }, { value: 'std', label: '1080p' }], 'res', true);
    opt('Fewest reps that count as a set', [1, 2, 3].map((n) => ({ value: n, label: String(n) })), 'minReps', false);
    opt('Seconds of rest that end a set', [5, 7, 10, 15].map((n) => ({ value: n, label: String(n) })), 'restGap', false);
    body.append(h('div', { class: 'label' }, 'Unit'), bubbles([{ value: 'lb', label: 'lb' }, { value: 'kg', label: 'kg' }], session.d.unit, (u) => { act({ op: 'unit', unit: u }); api.redraw(); }));

    let armed = false;
    const wipe = h('button', { class: 'btn ghost', style: 'width:100%;margin-top:22px' }, 'Start a new session');
    wipe.addEventListener('click', () => {
      if (!armed) { armed = true; wipe.textContent = 'Tap again to clear every set'; return; }
      session.d.sets = [];
      session.d.epoch = Date.now();
      session.d.seq = 0;
      for (const p of session.d.people) { p.weight = null; p.byMove = {}; }
      session.save();
      api.close();
      toast('New session started');
    });
    body.append(wipe);
  });
}

function zonesSheet() {
  open('Weights', (body, api) => {
    body.append(h('div', { class: 'sub', style: 'margin-bottom:10px' }, 'Mark where the weight shows in this camera. Each box is read from a zoomed crop of the picture. A weight stack is read by how many plates move. Adjustable dumbbells are read by what is left in the stand once they are picked up. A plate-loaded machine is read by how its plates look.'));
    for (const z of session.d.zones) {
      const st = zstate.get(z.id);
      const now = st && st.w !== undefined && st.w !== null ? fmtWeight(st.w, session.d.unit) : (st && st.w === null ? 'docked' : 'no reading yet');
      body.append(h('button', { class: 'btn ghost', style: 'width:100%;margin-bottom:8px;text-align:left', onclick: () => zoneSheet(z.id) }, z.name + ' · ' + (z.kind === 'stack' ? 'stack' : z.kind === 'plates' ? 'plates' : 'dumbbell stand') + ' · ' + now));
    }
    body.append(h('div', { class: 'row', style: 'margin-top:8px' },
      h('button', { class: 'btn grow', onclick: () => startDraw('stack') }, 'Add a weight stack'),
      h('button', { class: 'btn grow', onclick: () => startDraw('snap') }, 'Add a dumbbell stand')));
    body.append(h('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: () => startDraw('plates') }, 'Add a plate-loaded machine'));
    if (!AUX) {
      const u = new URL('./watch.html', location.href);
      u.search = '?aux=1&room=' + session.d.room;
      body.append(h('div', { class: 'label' }, 'Weights out of this camera’s view? Open this on a second phone and aim it at them'), h('div', { class: 'linkbox' }, u.href));
      const copy = h('button', { class: 'btn ghost', style: 'width:100%;margin-top:8px' }, 'Copy second camera link');
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(u.href); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Select the link above to copy'; }
      });
      body.append(copy);
      if (globalThis.qrcode) {
        const qr = globalThis.qrcode(0, 'M');
        qr.addData(u.href);
        qr.make();
        const box = h('div', { class: 'qr' });
        box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
        body.append(h('div', { style: 'text-align:center;margin-top:16px' }, box));
      }
    }
  });
}

function numField(label, value, onchange) {
  const i = h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: value || '' });
  i.addEventListener('change', () => onchange(Number(i.value) || 0));
  return h('div', { class: 'grow' }, h('div', { class: 'label' }, label), i);
}

function zoneSheet(zid) {
  open('Weight zone', (body, api) => {
    const z = session.d.zones.find((x) => x.id === zid);
    if (!z) { api.close(); return; }
    const st = zoneState(z);
    const unit = session.d.unit;
    const name = h('input', { value: z.name, maxlength: 40 });
    name.addEventListener('change', () => { if (name.value.trim()) { z.name = name.value.trim(); session.save(); } });
    body.append(h('div', { class: 'label' }, 'Name'), name);
    const now = h('div', { class: 'linkbox', style: 'margin-top:12px' }, '');
    const zoom = h('canvas', { class: 'zoomview' });
    const zoomNote = h('div', { class: 'sub', style: 'margin-top:4px' }, '');
    body.append(now, zoom, zoomNote);
    let teach = null;
    if (z.kind === 'stack') {
      body.append(h('div', { class: 'row' },
        numField('Plates in the stack', z.plates, (v) => { z.plates = Math.round(v); session.save(); }),
        numField('Top plate (' + unit + ')', z.first, (v) => { z.first = v; session.save(); }),
        numField('Each plate adds', z.step, (v) => { z.step = v; session.save(); })));
      body.append(h('div', { class: 'label' }, 'Make it exact: do a few reps at a weight you know, then save it here. Two different weights lock it in.'));
      body.append(weightStepper(null, unit, (v) => { teach = v; }));
      body.append(h('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: () => {
        if (!(teach > 0)) { toast('Enter the weight first'); return; }
        if (st.reader.last == null) { toast('Do a few reps first so the stack moves'); return; }
        z.cal = (z.cal || []).filter((c) => c.w !== teach);
        z.cal.push({ f: Math.round(st.reader.last * 1000) / 1000, w: teach });
        session.save();
        api.redraw();
      } }, 'The last lift was this weight'));
      if (z.cal && z.cal.length) {
        body.append(h('div', { class: 'label' }, 'Saved lifts (tap to remove)'), bubbles(z.cal.map((c) => ({ value: c.w, label: fmtWeight(c.w, unit) + ' at ' + Math.round(c.f * 100) + '%' })), null, (w) => { z.cal = z.cal.filter((c) => c.w !== w); session.save(); api.redraw(); }));
      }
    } else if (z.kind === 'plates') {
      body.append(h('div', { class: 'label' }, 'Teach once per loading: load the machine, step out of the box, enter the total it counts as, then save. Save the empty machine too, as 0 or as the sled weight.'));
      const add = (w) => {
        if (!video.videoWidth) { toast('Start the camera first'); return; }
        z.ex = z.ex || [];
        z.ex.push({ w, v: snapVector(zoneGray(z, SNAP_N, SNAP_N)) });
        session.save();
        st.reader = new SnapReader();
        st.w = undefined;
        api.redraw();
      };
      body.append(weightStepper(null, unit, (v) => { teach = v; }));
      body.append(h('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: () => { if (!(teach >= 0) || teach === null) { toast('Enter the weight first'); return; } add(teach); } }, 'The machine is loaded with this right now'));
      const counts = {};
      for (const e of z.ex || []) counts[String(e.w)] = (counts[String(e.w)] || 0) + 1;
      const keys = Object.keys(counts).sort((a, b) => Number(a) - Number(b));
      if (keys.length) {
        body.append(h('div', { class: 'label' }, 'Taught loadings (tap to remove)'), bubbles(keys.map((k) => ({ value: k, label: fmtWeight(Number(k), unit) + (counts[k] > 1 ? ' ×' + counts[k] : '') })), null, (k) => {
          z.ex = z.ex.filter((e) => String(e.w) !== k);
          session.save();
          st.reader = new SnapReader();
          st.w = undefined;
          api.redraw();
        }));
      }
    } else {
      body.append(h('div', { class: 'label' }, 'Teach once per weight: set the dumbbells to a weight, lift them out, step out of the box, then save. Also save what the stand looks like with the dumbbells docked.'));
      const snapNow = () => snapVector(zoneGray(z, SNAP_N, SNAP_N));
      const add = (w) => {
        if (!video.videoWidth) { toast('Start the camera first'); return; }
        z.ex = z.ex || [];
        z.ex.push({ w, v: snapNow() });
        session.save();
        st.reader = new SnapReader();
        api.redraw();
      };
      body.append(h('button', { class: 'btn ghost', style: 'width:100%;margin-top:8px', onclick: () => add(null) }, 'Dumbbells are docked right now'));
      body.append(h('div', { class: 'label' }, 'Dumbbells are out and set to (' + unit + ' each)'));
      body.append(weightStepper(null, unit, (v) => { teach = v; }));
      body.append(h('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: () => { if (!(teach > 0)) { toast('Enter the weight first'); return; } add(teach); } }, 'Save this look for that weight'));
      const counts = {};
      for (const e of z.ex || []) { const k = e.w === null ? 'docked' : String(e.w); counts[k] = (counts[k] || 0) + 1; }
      const keys = Object.keys(counts);
      if (keys.length) {
        body.append(h('div', { class: 'label' }, 'Taught looks (tap to remove)'), bubbles(keys.map((k) => ({ value: k, label: (k === 'docked' ? 'Docked' : fmtWeight(Number(k), unit)) + (counts[k] > 1 ? ' ×' + counts[k] : '') })), null, (k) => {
          z.ex = z.ex.filter((e) => (e.w === null ? 'docked' : String(e.w)) !== k);
          session.save();
          st.reader = new SnapReader();
          api.redraw();
        }));
      }
    }
    body.append(h('div', { class: 'row', style: 'margin-top:20px' },
      h('button', { class: 'btn ghost grow', onclick: () => { session.d.zones = session.d.zones.filter((x) => x.id !== zid); zstate.delete(zid); session.save(); zonesSheet(); } }, 'Delete'),
      h('button', { class: 'btn ghost grow', onclick: () => startDraw(z.kind, z.id) }, 'Redraw box'),
      h('button', { class: 'btn grow', onclick: () => api.close() }, 'Done')));
    const tick = () => {
      if (!now.isConnected) return;
      const r = st.res;
      let text = 'Waiting for the camera';
      if (z.kind === 'stack') {
        if (r && r.active && r.blocked) text = 'Blocked: something is moving across the whole box';
        else if (r && r.active && r.f) {
          const f = st.reader.lock != null ? st.reader.lock : r.f;
          text = 'Moving now: top ' + Math.round(f * 100) + '% of the box' + (stackWeight(z, f) != null ? ' = ' + fmtWeight(stackWeight(z, f), unit) : '');
        }
        else if (st.reader.last != null) text = 'Last lift: top ' + Math.round(st.reader.last * 100) + '% of the box' + (stackWeight(z, st.reader.last) != null ? ' = ' + fmtWeight(stackWeight(z, st.reader.last), unit) : ' (enter the plates below to get a weight)');
        else text = 'Still. Do a rep to see the reading';
      } else if (video.videoWidth) {
        const c = snapClassify(z.ex || [], snapVector(zoneGray(z, SNAP_N, SNAP_N)));
        if (!(z.ex || []).length) text = 'Nothing taught yet';
        else if (c.label === undefined) text = 'Not sure what this is (best match ' + Math.round(c.score * 100) + '%)';
        else if (z.kind === 'plates') text = 'Looks like ' + fmtWeight(c.label, unit) + ' is loaded (' + Math.round(c.score * 100) + '% match)';
        else text = (c.label === null ? 'Looks docked' : 'Looks like ' + fmtWeight(c.label, unit) + ' is out') + ' (' + Math.round(c.score * 100) + '% match)';
      }
      now.textContent = text;
      if (video.videoWidth) {
        const sw = Math.max(1, Math.round(z.w * video.videoWidth));
        const sh = Math.max(1, Math.round(z.h * video.videoHeight));
        const k = Math.min(360 / sw, 300 / sh);
        const cw = Math.max(1, Math.round(sw * k));
        const ch = Math.max(1, Math.round(sh * k));
        if (zoom.width !== cw || zoom.height !== ch) { zoom.width = cw; zoom.height = ch; }
        zoom.getContext('2d').drawImage(video, z.x * video.videoWidth, z.y * video.videoHeight, sw, sh, 0, 0, cw, ch);
        zoomNote.textContent = 'What the reader sees: ' + sw + ' × ' + sh + ' pixels of a ' + video.videoWidth + ' × ' + video.videoHeight + ' picture';
      }
      setTimeout(tick, 500);
    };
    tick();
  });
}

function shareSheet() {
  open('Live board', (body) => {
    const url = boardUrl();
    body.append(h('div', { class: 'label' }, 'Anyone with this link sees the sets as they happen'));
    body.append(h('div', { class: 'linkbox' }, url));
    const copy = h('button', { class: 'btn', style: 'width:100%;margin-top:12px' }, 'Copy link');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Select the link above to copy'; }
    });
    body.append(copy, h('a', { class: 'btn ghost', style: 'display:block;margin-top:8px;text-decoration:none', href: url, target: '_blank', rel: 'noopener' }, 'Open the board'));
    if (globalThis.qrcode) {
      const qr = globalThis.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      const box = h('div', { class: 'qr' });
      box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      body.append(h('div', { style: 'text-align:center;margin-top:16px' }, box));
    }
  });
}

function logSheet() {
  open('Sets', (body, api) => {
    const sets = session.d.sets.slice().reverse();
    if (!sets.length) { body.append(h('div', { class: 'empty' }, 'No sets yet')); return; }
    const list = h('div', { class: 'feed' });
    for (const s of sets.slice(0, 60)) {
      const p = session.person(s.pid);
      list.append(h('div', { class: 'item' },
        h('div', { class: 'time' }, fmtTime(s.t1)),
        h('div', { class: 'main' }, h('div', null, (p ? p.name : 'Lifter') + ' · ' + session.moveName(s.move)), h('div', { class: 'sub num' }, fmtWeight(s.weight, session.d.unit) + ' × ' + s.reps)),
        h('button', { class: 'iconbtn', 'aria-label': 'Edit', onclick: () => editSet(s.id) }, icon('edit'))));
    }
    body.append(list);
  });
}

function editSet(sid) {
  open('Set', (body, api) => {
    const s = session.d.sets.find((x) => x.id === sid);
    if (!s) { api.close(); return; }
    body.append(h('div', { class: 'label' }, 'Who'), bubbles(session.d.people.map((p) => ({ value: p.id, label: p.name })), s.pid, (to) => { act({ op: 'set', sid, to }); api.redraw(); }));
    body.append(h('div', { class: 'row', style: 'margin-top:20px' },
      h('button', { class: 'btn ghost grow', onclick: () => { act({ op: 'del', sid }); logSheet(); } }, 'Delete set'),
      h('button', { class: 'btn grow', onclick: () => logSheet() }, 'Done')));
  });
}

$('btnStart').addEventListener('click', start);
$('btnSetup').addEventListener('click', setupSheet);
$('btnPeople').addEventListener('click', setupSheet);
$('btnShare').addEventListener('click', shareSheet);
$('btnShare2').addEventListener('click', shareSheet);
$('btnLog').addEventListener('click', logSheet);
$('btnZones').addEventListener('click', zonesSheet);
setStatus();
if (!AUX) drawStartDay();
if (q.get('day')) act({ op: 'day', day: q.get('day') });
if (q.get('auto')) start();
