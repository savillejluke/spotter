const NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  gear: ['M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z', 'M19.4 13.5a7.6 7.6 0 0 0 0-3l1.8-1.4-1.8-3.1-2.1.9a7.6 7.6 0 0 0-2.6-1.5L14.4 3h-3.6l-.3 2.4a7.6 7.6 0 0 0-2.6 1.5l-2.1-.9L4 9.1l1.8 1.4a7.6 7.6 0 0 0 0 3L4 14.9l1.8 3.1 2.1-.9a7.6 7.6 0 0 0 2.6 1.5l.3 2.4h3.6l.3-2.4a7.6 7.6 0 0 0 2.6-1.5l2.1.9 1.8-3.1z'],
  share: ['M12 15V4', 'M8 7.5 12 4l4 3.5', 'M6 11.5v6.5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6.5'],
  list: ['M8.5 7H20', 'M8.5 12H20', 'M8.5 17H20', 'M4.2 7h.1', 'M4.2 12h.1', 'M4.2 17h.1'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  plus: ['M12 5v14', 'M5 12h14'],
  trash: ['M5 7h14', 'M9.5 7V4.8h5V7', 'M7 7l.8 12.2h8.4L17 7', 'M10.3 10.5v5.5', 'M13.7 10.5v5.5'],
  edit: ['M5 19l1-4L16.5 4.5l3 3L9 18z', 'M14.5 6.5l3 3'],
  weight: ['M4 9v6', 'M7 6.5v11', 'M17 6.5v11', 'M20 9v6', 'M7 12h10'],
  person: ['M12 12a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6z', 'M4.8 20a7.2 7.2 0 0 1 14.4 0']
};

export function icon(name) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic');
  for (const d of PATHS[name]) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.appendChild(p);
  }
  return s;
}

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat(3)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.appendChild(typeof kid === 'object' ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export function sheet(title, build) {
  const body = h('div', null);
  const scrim = h('div', { class: 'scrim' });
  const close = () => { scrim.remove(); if (api.onclose) api.onclose(); };
  const api = { close, body, onclose: null, redraw: () => { body.replaceChildren(); build(body, api); } };
  const box = h('div', { class: 'sheet' },
    h('div', { class: 'head' }, h('h2', { class: 'grow' }, title), h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: close }, icon('close'))),
    body);
  scrim.appendChild(box);
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  document.body.appendChild(scrim);
  build(body, api);
  return api;
}

let toastEl = null;
let toastTimer = 0;
export function toast(text) {
  if (toastEl) toastEl.remove();
  toastEl = h('div', { class: 'toast' }, text);
  document.body.appendChild(toastEl);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (toastEl) toastEl.remove(); toastEl = null; }, 2600);
}

export function bubbles(items, selected, onpick) {
  return h('div', { class: 'bubbles' }, items.map((it) => h('button', { class: 'bubble' + (it.value === selected ? ' sel' : ''), onclick: () => onpick(it.value) }, it.label)));
}

export function fmtWeight(w, unit) {
  if (w === null || w === undefined) return 'no weight';
  return (Math.round(w * 100) / 100) + ' ' + unit;
}

export function weightStepper(value, unit, onchange) {
  const input = h('input', { type: 'number', inputmode: 'decimal', step: 'any', placeholder: unit, value: value === null || value === undefined ? '' : value });
  const cur = () => (input.value === '' ? null : Number(input.value));
  const bump = (d) => { const v = Math.max(0, (cur() || 0) + d); input.value = v; onchange(v); };
  input.addEventListener('change', () => onchange(cur()));
  return h('div', { class: 'stepper' },
    h('button', { class: 'bubble', onclick: () => bump(-5) }, '−5'),
    h('button', { class: 'bubble', onclick: () => bump(-2.5) }, '−2.5'),
    input,
    h('button', { class: 'bubble', onclick: () => bump(2.5) }, '+2.5'),
    h('button', { class: 'bubble', onclick: () => bump(5) }, '+5'));
}

export function fmtTime(ms) {
  const d = new Date(ms);
  let hh = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ap = hh >= 12 ? 'pm' : 'am';
  hh = hh % 12 || 12;
  return hh + ':' + mm + ap;
}

export const PALETTE = ['#C5613F', '#6CC08C', '#F5F4F0', '#A4A39E'];
