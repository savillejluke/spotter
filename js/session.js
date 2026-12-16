import { DEFAULT_MOVES, DEFAULTS } from './engine.js';

const KEY = 'spotter.session.v1';

function rid(p) { return p + Math.random().toString(36).slice(2, 9); }

export function freshData() {
  return {
    room: rid('').slice(0, 4) + rid('').slice(0, 4),
    epoch: Date.now(),
    seq: 0,
    unit: 'lb',
    people: [],
    sets: [],
    zones: [],
    sigDay: '',
    moves: DEFAULT_MOVES.map((m) => ({ ...m })),
    cfg: { ...DEFAULTS, numPoses: 4, model: 'lite', facing: 'environment', maxFps: 20 }
  };
}

export function loadData(storage, key) {
  try {
    const raw = storage.getItem(key || KEY);
    if (raw) {
      const d = JSON.parse(raw);
      const base = freshData();
      d.cfg = { ...base.cfg, ...(d.cfg || {}) };
      d.zones = d.zones || [];
      for (const m of base.moves) if (!d.moves.find((x) => x.key === m.key)) d.moves.push(m);
      return d;
    }
  } catch (e) {
    return freshData();
  }
  return freshData();
}

export class Session {
  constructor(data, storage, key) {
    this.d = data;
    this.key = key || KEY;
    this.storage = storage || null;
    this.dirty = true;
    this.seen = new Set();
  }
  save() {
    this.d.seq++;
    this.dirty = true;
    if (this.storage) {
      try { this.storage.setItem(this.key, JSON.stringify(this.d)); } catch (e) { this.storage = null; }
    }
  }
  person(id) { return this.d.people.find((p) => p.id === id) || null; }
  moveName(key) {
    const m = this.d.moves.find((x) => x.key === key);
    return m ? m.name : (key || 'Movement');
  }
  addPerson(name, desc) {
    const p = { id: rid('p'), name: String(name || '').trim() || 'Lifter', desc: String(desc || ''), anon: false, sig: null, faces: [], weight: null, weightT: 0, byMove: {}, lock: null };
    this.d.people.push(p);
    this.save();
    return p;
  }
  lastSet(pid) {
    for (let i = this.d.sets.length - 1; i >= 0; i--) if (this.d.sets[i].pid === pid) return this.d.sets[i];
    return null;
  }
  currentWeight(p, move) {
    const prev = this.lastSet(p.id);
    if (p.weight != null && !(prev && prev.move !== move && p.weightT < prev.t1)) return { w: p.weight, flag: '' };
    if (move && p.byMove[move] != null) return { w: p.byMove[move], flag: 'carried' };
    return { w: null, flag: 'none' };
  }
  logSet(p, ev, t1, t0) {
    const cw = this.currentWeight(p, ev.move);
    const set = { id: rid('s'), pid: p.id, move: ev.move, weight: cw.w, reps: ev.reps, t0, t1, flag: cw.flag };
    if (cw.w != null) p.byMove[ev.move] = cw.w;
    this.d.sets.push(set);
    this.save();
    return set;
  }
  merge(fromId, toId) {
    if (fromId === toId) return;
    const from = this.person(fromId);
    const to = this.person(toId);
    if (!from || !to) return;
    for (const s of this.d.sets) if (s.pid === fromId) s.pid = toId;
    if (to.weight == null && from.weight != null) { to.weight = from.weight; to.weightT = from.weightT; }
    if (from.anon && from.faces && from.faces.length && !(to.faces && to.faces.length)) to.faces = from.faces;
    for (const k of Object.keys(from.byMove)) if (to.byMove[k] == null) to.byMove[k] = from.byMove[k];
    if (from.anon) this.d.people.splice(this.d.people.indexOf(from), 1);
    this.d.sets.sort((a, b) => a.t1 - b.t1);
    this.save();
  }
  apply(cmd, now) {
    if (!cmd || typeof cmd !== 'object') return false;
    if (cmd.id) {
      if (this.seen.has(cmd.id)) return false;
      this.seen.add(cmd.id);
    }
    const p = cmd.pid ? this.person(cmd.pid) : null;
    if (cmd.op === 'weight' && p) {
      const v = cmd.v === null || cmd.v === '' ? null : Number(cmd.v);
      if (v !== null && !(v >= 0 && v < 2000)) return false;
      p.weight = v;
      p.weightT = now;
      p.weightSrc = cmd.src || '';
      const last = this.lastSet(p.id);
      if (v !== null && last && last.weight == null) { last.weight = v; last.flag = ''; p.byMove[last.move] = v; }
    } else if (cmd.op === 'lock' && p) {
      p.lock = cmd.move && this.d.moves.find((m) => m.key === cmd.move) ? cmd.move : null;
    } else if (cmd.op === 'person' && p) {
      if (typeof cmd.name === 'string' && cmd.name.trim()) { p.name = cmd.name.trim().slice(0, 40); p.anon = false; }
      if (typeof cmd.desc === 'string') p.desc = cmd.desc.slice(0, 200);
      if (cmd.forgetFace) p.faces = [];
    } else if (cmd.op === 'addPerson') {
      this.addPerson(String(cmd.name || '').slice(0, 40), String(cmd.desc || '').slice(0, 200));
      return true;
    } else if (cmd.op === 'removePerson' && p) {
      if (this.d.sets.some((s) => s.pid === p.id)) return false;
      this.d.people.splice(this.d.people.indexOf(p), 1);
    } else if (cmd.op === 'merge') {
      this.merge(cmd.from, cmd.to);
      return true;
    } else if (cmd.op === 'set') {
      const s = this.d.sets.find((x) => x.id === cmd.sid);
      if (!s) return false;
      if (cmd.reps != null && cmd.reps >= 0 && cmd.reps < 1000) s.reps = Math.round(cmd.reps);
      if (cmd.weight !== undefined) {
        s.weight = cmd.weight === null || cmd.weight === '' ? null : Number(cmd.weight);
        s.flag = s.weight == null ? 'none' : '';
        const sp = this.person(s.pid);
        if (sp && s.weight != null) sp.byMove[s.move] = s.weight;
      }
      if (cmd.move && this.d.moves.find((m) => m.key === cmd.move)) s.move = cmd.move;
      if (cmd.to && this.person(cmd.to)) s.pid = cmd.to;
    } else if (cmd.op === 'del') {
      const i = this.d.sets.findIndex((x) => x.id === cmd.sid);
      if (i < 0) return false;
      this.d.sets.splice(i, 1);
    } else if (cmd.op === 'move') {
      const m = this.d.moves.find((x) => x.key === cmd.key);
      if (m && typeof cmd.name === 'string' && cmd.name.trim()) m.name = cmd.name.trim().slice(0, 40);
      else if (!m && typeof cmd.name === 'string' && cmd.name.trim() && ['elbow', 'shoulder', 'hip', 'knee'].includes(cmd.joint)) {
        this.d.moves.push({ key: rid('m'), name: cmd.name.trim().slice(0, 40), joint: cmd.joint, custom: true });
      } else return false;
    } else if (cmd.op === 'unit') {
      this.d.unit = cmd.unit === 'kg' ? 'kg' : 'lb';
    } else {
      return false;
    }
    this.save();
    return true;
  }
  statePayload(now) {
    const moves = {};
    const joints = {};
    for (const m of this.d.moves) { moves[m.key] = m.name; joints[m.key] = m.joint; }
    return {
      v: 1, epoch: this.d.epoch, seq: this.d.seq, ts: now, unit: this.d.unit, moves, joints,
      people: this.d.people.map((p) => ({ id: p.id, name: p.name, anon: !!p.anon, weight: p.weight, lock: p.lock || null })),
      sets: this.d.sets.map((s) => [s.id, s.pid, s.move, s.weight, s.reps, s.t1, s.flag || ''])
    };
  }
}
