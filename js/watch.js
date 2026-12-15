import { loadPose } from './pose.js';
import { Tracker, Lifter, Identity, sampleSignature, VERSION } from './engine.js';
import { Session, loadData, freshData } from './session.js';
import { Sync } from './sync.js';
import { h, icon, sheet, toast, bubbles, fmtWeight, weightStepper, fmtTime, PALETTE } from './ui.js';

const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const video = $('video');
const overlay = $('overlay');
const ctx = overlay.getContext('2d');
const sampler = document.createElement('canvas');
const sctx = sampler.getContext('2d', { willReadFrequently: true });

let storage = null;
try { storage = window.localStorage; storage.getItem('x'); } catch (e) { storage = null; }
if (q.get('fresh') && storage) storage.removeItem('spotter.session.v1');
const session = new Session(storage ? loadData(storage) : freshData(), storage);
if (q.get('room')) session.d.room = q.get('room');
session.save();

const tracker = new Tracker();
const identity = new Identity(session.d.people);
const lifters = new Map();
let pose = null;
let running = false;
let frameN = 0;
let lastFrameMs = 0;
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

const sync = new Sync({
  room: session.d.room,
  role: 'watch',
  brokers: q.get('broker') ? [q.get('broker')] : null,
  on: {
    cmd: (c) => { if (session.apply(c, Date.now())) { liveDirty = true; refreshOpen(); } },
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

function lifterFor(p) {
  let l = lifters.get(p.id);
  if (!l) { l = new Lifter(session.d.cfg, session.d.moves); lifters.set(p.id, l); }
  l.lock = p.lock || null;
  return l;
}

function handle(p, evs, t) {
  for (const e of evs) {
    if (e.type === 'rep' || e.type === 'drop') liveDirty = true;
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

function process(nowMs) {
  const t = nowMs / 1000;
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
  frameN++;
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

function draw() {
  const W = video.videoWidth;
  const H = video.videoHeight;
  if (!W) return;
  if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
  ctx.clearRect(0, 0, W, H);
  const k = Math.max(W, H) / 640;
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
    return { p: v.p, tr: v.tr, live, w: cw.w };
  });
  const key = JSON.stringify(rows.map((r) => [r.p.id, r.p.name, r.live ? r.live.move : '', r.live ? r.live.reps : 0, r.w, r.p.lock]));
  if (key === chipKey) return;
  chipKey = key;
  $('chips').replaceChildren(...rows.map((r) => h('button', { class: 'chip', onclick: () => personSheet(r.p.id, r.tr.id) },
    h('div', { class: 'who' }, h('span', { class: 'swatch', style: 'background:' + colorFor(r.p.id).c }), r.p.name),
    h('div', { class: 'what' }, r.live ? session.moveName(r.live.move) : (r.p.lock ? session.moveName(r.p.lock) + ' (locked)' : 'Waiting')),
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
window.spotter = { session, view: () => view, lifters, identity, sync };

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
    if (frameN % 15 === 0) setStatus();
  }
  schedule();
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: session.d.cfg.facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
      video.srcObject = stream;
    }
    msg.textContent = 'Loading the pose model';
    const loaded = await loadPose({ model: session.d.cfg.model, numPoses: session.d.cfg.numPoses, delegate: q.get('delegate') || 'GPU' });
    pose = loaded.pose;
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

overlay.addEventListener('click', (e) => {
  const W = video.videoWidth;
  const H = video.videoHeight;
  if (!W) return;
  const r = overlay.getBoundingClientRect();
  const s = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * s) / 2;
  const oy = (r.height - H * s) / 2;
  const nx = (e.clientX - r.left - ox) / (W * s);
  const ny = (e.clientY - r.top - oy) / (H * s);
  const aspect = W / H;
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
function refreshOpen() {
  chipKey = '';
  if (openSheet) openSheet.redraw();
}
function open(title, build) {
  if (openSheet) openSheet.close();
  const s = sheet(title, build);
  s.onclose = () => { if (openSheet === s) openSheet = null; };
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
    name.addEventListener('change', () => { if (name.value.trim()) { act({ op: 'person', pid, name: name.value }); api.redraw(); } });
    body.append(h('div', { class: 'label' }, 'Name'), name);
    const others = session.d.people.filter((x) => x.id !== pid && !x.anon);
    if (others.length) {
      body.append(h('div', { class: 'label' }, 'This is actually'),
        bubbles(others.map((x) => ({ value: x.id, label: x.name })), null, (to) => {
          const from = identity.assign(trackId, to);
          const lf = lifters.get(pid);
          if (lf && lf.cur) lifters.set(to, lf);
          lifters.delete(pid);
          if (from) session.merge(from, to);
          session.save();
          liveDirty = true;
          chipKey = '';
          api.close();
          toast('Marked as ' + session.person(to).name);
        }));
    }
    const lv = lifters.get(pid) ? lifters.get(pid).live() : null;
    const cw = session.currentWeight(p, lv ? lv.move : null);
    body.append(h('div', { class: 'label' }, 'Weight in ' + session.d.unit + (cw.flag === 'carried' ? ' (from the last time on this movement)' : '')),
      weightStepper(cw.w, session.d.unit, (v) => act({ op: 'weight', pid, v })));
    body.append(h('div', { class: 'label' }, 'Movement'),
      bubbles([{ value: null, label: 'Auto' }].concat(session.d.moves.map((m) => ({ value: m.key, label: m.name }))), p.lock || null, (key) => { act({ op: 'lock', pid, move: key }); api.redraw(); }));
    body.append(h('div', { class: 'label' }, 'How to spot them (shirt and shorts colors)'));
    const desc = h('input', { value: p.desc || '', placeholder: 'black shirt, grey shorts', maxlength: 200 });
    desc.addEventListener('change', () => act({ op: 'person', pid, desc: desc.value }));
    body.append(desc);
  });
}

function setupSheet() {
  open('Setup', (body, api) => {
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
      for (const p of session.d.people) { p.weight = null; p.byMove = {}; p.lock = null; }
      session.save();
      api.close();
      toast('New session started');
    });
    body.append(wipe);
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
  open('Edit set', (body, api) => {
    const s = session.d.sets.find((x) => x.id === sid);
    if (!s) { api.close(); return; }
    const reps = h('input', { type: 'number', inputmode: 'numeric', value: s.reps });
    reps.addEventListener('change', () => act({ op: 'set', sid, reps: Number(reps.value) }));
    body.append(h('div', { class: 'label' }, 'Reps'), reps);
    body.append(h('div', { class: 'label' }, 'Weight in ' + session.d.unit), weightStepper(s.weight, session.d.unit, (v) => act({ op: 'set', sid, weight: v })));
    body.append(h('div', { class: 'label' }, 'Movement'), bubbles(session.d.moves.map((m) => ({ value: m.key, label: m.name })), s.move, (key) => { act({ op: 'set', sid, move: key }); api.redraw(); }));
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
setStatus();
if (q.get('auto')) start();
