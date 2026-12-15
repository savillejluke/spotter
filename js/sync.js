export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt'
];

export class Sync {
  constructor(o) {
    this.room = o.room;
    this.role = o.role;
    this.on = o.on || {};
    this.brokers = o.brokers && o.brokers.length ? o.brokers : BROKERS;
    this.base = 'spotter/v1/' + this.room + '/';
    this.clients = [];
    this.up = new Set();
    this.last = { state: null, live: null };
    this.bc = null;
    try {
      this.bc = new BroadcastChannel('spotter-' + this.room);
      this.bc.onmessage = (e) => this.route(e.data.k, e.data.v, 'local');
    } catch (e) {
      this.bc = null;
    }
  }
  status() {
    if (this.on.status) this.on.status({ up: this.up.size, total: this.brokers.length });
  }
  route(kind, obj, from) {
    if (this.role === 'board') {
      if (kind === 'state' && this.on.state) this.on.state(obj, from);
      if (kind === 'live' && this.on.live) this.on.live(obj, from);
    } else {
      if (kind === 'cmd' && this.on.cmd) this.on.cmd(obj, from);
      if (kind === 'hello' && this.on.hello) this.on.hello(obj, from);
    }
  }
  connect() {
    const lib = globalThis.mqtt;
    if (!lib) { this.status(); return; }
    const subs = this.role === 'board' ? ['state', 'live'] : ['cmd', 'hello'];
    this.brokers.forEach((url, i) => {
      let c;
      try {
        c = lib.connect(url, { clientId: 'sp_' + this.role[0] + Math.random().toString(16).slice(2, 10), clean: true, reconnectPeriod: 4000, connectTimeout: 9000, keepalive: 30 });
      } catch (e) {
        return;
      }
      this.clients.push(c);
      c.on('connect', () => {
        this.up.add(i);
        this.status();
        for (const s of subs) c.subscribe(this.base + s, { qos: 1 });
        if (this.role === 'watch') {
          if (this.last.state) c.publish(this.base + 'state', this.last.state, { qos: 1, retain: true });
          if (this.last.live) c.publish(this.base + 'live', this.last.live, { qos: 0, retain: true });
        } else {
          c.publish(this.base + 'hello', JSON.stringify({ t: Date.now() }), { qos: 0 });
        }
      });
      const down = () => { this.up.delete(i); this.status(); };
      c.on('close', down);
      c.on('offline', down);
      c.on('error', () => {});
      c.on('message', (topic, payload) => {
        let obj;
        try { obj = JSON.parse(payload.toString()); } catch (e) { return; }
        this.route(topic.slice(this.base.length), obj, 'net');
      });
    });
    this.status();
  }
  send(kind, obj, opts) {
    const text = JSON.stringify(obj);
    if (kind === 'state' || kind === 'live') this.last[kind] = text;
    if (this.bc) {
      try { this.bc.postMessage({ k: kind, v: obj }); } catch (e) { this.bc = null; }
    }
    for (const c of this.clients) {
      if (c.connected) c.publish(this.base + kind, text, opts);
    }
  }
  publishState(obj) { this.send('state', obj, { qos: 1, retain: true }); }
  publishLive(obj) { this.send('live', obj, { qos: 0, retain: true }); }
  sendCmd(obj) {
    obj.id = 'c' + Math.random().toString(36).slice(2, 10);
    this.send('cmd', obj, { qos: 1, retain: false });
    return this.up.size > 0 || !!this.bc;
  }
  hello() { this.send('hello', { t: Date.now() }, { qos: 0 }); }
}
