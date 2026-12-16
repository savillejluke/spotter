import { VERSION, planDay } from './engine.js';
import { Sync } from './sync.js';
import { h, fmtWeight, fmtTime } from './ui.js';

const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const room = (q.get('room') || '').trim();
const page = $('page');
$('ver').textContent = 'v' + VERSION;

let storage = null;
try { storage = window.localStorage; storage.getItem('x'); } catch (e) { storage = null; }
const CACHE = 'spotter.board.' + room;

let state = null;
let live = null;
let netUp = 0;
let tab = 'people';
let sync = null;

function person(id) { return state ? state.people.find((p) => p.id === id) : null; }
function moveName(key) { return (state && state.moves[key]) || key || 'Movement'; }
function sets() {
  if (!state) return [];
  return state.sets.map((a) => ({ id: a[0], pid: a[1], move: a[2], weight: a[3], reps: a[4], t1: a[5], flag: a[6] }));
}
function cameraLive() { return !!(live && live.on && Date.now() - live.ts < 15000); }

function setStatus() {
  const on = cameraLive();
  $('dot').className = 'dot' + (on ? ' on' : '');
  $('status').textContent = !room ? '' : on ? 'Live' : netUp > 0 || state ? 'Camera off' : 'Connecting';
}

function pill(s) {
  const text = (s.weight == null ? '?' : Math.round(s.weight * 100) / 100) + ' × ' + s.reps;
  return h('div', { class: 'setpill' + (s.weight == null ? ' q' : '') }, text);
}

function render() {
  setStatus();
  if (!room) {
    const code = h('input', { placeholder: 'Board code', maxlength: 24, autocapitalize: 'none' });
    const go = () => { if (code.value.trim()) location.search = '?room=' + encodeURIComponent(code.value.trim()); };
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    page.replaceChildren(h('div', { class: 'card', style: 'margin-top:24px' },
      h('div', { style: 'font-weight:650;margin-bottom:6px' }, 'Open a board'),
      h('div', { class: 'dimtext', style: 'font-size:14px;margin-bottom:12px' }, 'Use the link or the code from the Spotter camera.'),
      code,
      h('button', { class: 'btn', style: 'width:100%;margin-top:10px', onclick: go }, 'Open'),
      h('a', { class: 'btn ghost', style: 'display:block;margin-top:8px;text-decoration:none', href: 'watch.html' }, 'This device is the camera')));
    return;
  }
  if (!state) {
    page.replaceChildren(h('div', { class: 'empty' }, 'Waiting for the camera.', h('br'), 'This page fills in by itself once it starts.'));
    return;
  }
  const out = [];
  const all = sets();
  const nowRows = cameraLive() ? live.live.filter((r) => person(r.pid)) : [];
  if (nowRows.length) {
    out.push(h('div', { class: 'label' }, 'In view now'));
    out.push(h('div', { class: 'now' }, nowRows.map((r) => h('div', { class: 'card' },
      h('div', { class: 'who' }, person(r.pid).name),
      h('div', { class: 'what' }, r.reps > 0 ? moveName(r.move) : 'Resting'),
      h('div', { class: 'big' }, r.reps > 0 ? String(r.reps) : '–'),
      h('div', { class: 'wt num' }, fmtWeight(r.w, state.unit))))));
  }
  out.push(h('div', { class: 'tabs', style: 'margin-top:18px' },
    h('button', { class: 'bubble' + (tab === 'people' ? ' sel' : ''), onclick: () => { tab = 'people'; render(); } }, 'People'),
    h('button', { class: 'bubble' + (tab === 'feed' ? ' sel' : ''), onclick: () => { tab = 'feed'; render(); } }, 'Feed')));
  if (tab === 'people') {
    const d0 = new Date();
    d0.setHours(0, 0, 0, 0);
    let shown = 0;
    for (const p of state.people) {
      const mine = all.filter((s) => s.pid === p.id && s.t1 >= d0.getTime());
      const day = planDay(p.day);
      const inView = nowRows.some((r) => r.pid === p.id);
      if (!mine.length && !(day && inView)) continue;
      shown++;
      const reps = mine.reduce((a, s) => a + s.reps, 0);
      const vol = mine.reduce((a, s) => a + (s.weight || 0) * s.reps, 0);
      const order = day ? day.moves.map((m) => m[0]) : [];
      const target = {};
      if (day) for (const m of day.moves) target[m[0]] = m[1];
      for (const s of mine) if (!order.includes(s.move)) order.push(s.move);
      out.push(h('div', { class: 'card person' },
        h('div', { class: 'top' }, h('div', { class: 'name grow' }, p.name + (day ? ' · ' + day.name : '')), h('div', { class: 'tot num' }, mine.length + (mine.length === 1 ? ' set ' : ' sets ') + '· ' + reps + ' reps' + (vol ? ' · ' + Math.round(vol).toLocaleString() + ' ' + state.unit : ''))),
        order.map((mv) => {
          const done = mine.filter((s) => s.move === mv);
          return h('div', { class: 'mv' + (done.length ? '' : ' todo') },
            h('div', { class: 'mname' }, moveName(mv) + (target[mv] ? '  ' + done.length + '/' + target[mv] : '')),
            h('div', { class: 'sets' }, done.map(pill)));
        })));
    }
    if (!shown) out.push(h('div', { class: 'empty' }, 'No sets today yet.'));
  } else {
    const list = h('div', { class: 'card feed' });
    for (const s of all.slice().reverse().slice(0, 200)) {
      const p = person(s.pid);
      list.append(h('div', { class: 'item' },
        h('div', { class: 'time' }, fmtTime(s.t1)),
        h('div', { class: 'main' }, h('div', null, (p ? p.name : 'Lifter') + ' · ' + moveName(s.move)), h('div', { class: 'sub num' }, fmtWeight(s.weight, state.unit) + ' × ' + s.reps + (new Date(s.t1).toDateString() === new Date().toDateString() ? '' : ' · ' + new Date(s.t1).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))))));
    }
    out.push(all.length ? list : h('div', { class: 'empty' }, 'No sets yet.'));
  }
  page.replaceChildren(...out);
}

function newer(a, b) {
  if (!b) return true;
  if (a.epoch !== b.epoch) return a.epoch > b.epoch;
  return a.seq >= b.seq;
}

if (room) {
  if (storage) {
    try { const c = storage.getItem(CACHE); if (c) state = JSON.parse(c); } catch (e) { state = null; }
  }
  sync = new Sync({
    room,
    role: 'board',
    brokers: q.get('broker') ? [q.get('broker')] : null,
    on: {
      state: (s) => {
        if (!s || s.v !== 1 || !newer(s, state)) return;
        state = s;
        if (storage) { try { storage.setItem(CACHE, JSON.stringify(s)); } catch (e) { storage = null; } }
        render();
      },
      live: (l) => {
        if (!l || (live && l.ts < live.ts)) return;
        live = l;
        render();
      },
      status: (s) => { netUp = s.up; setStatus(); }
    }
  });
  sync.connect();
  sync.hello();
  setInterval(render, 5000);
}
window.board = { get state() { return state; }, get live() { return live; } };
render();
