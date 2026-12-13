/* 자전거속도계 안드로이드 앱 안에서만 쓰는 연결 부분.
 * 앱 안 웹 화면은 웹 블루투스가 없어서, 앱(AndroidBle)이 연결한 센서를 웹 블루투스와 같은 모양으로 감쌉니다.
 * 그래서 속도계 계산 코드는 크롬에서와 똑같이 동작합니다. 크롬에서는 아무것도 하지 않습니다. */
(function () {
  'use strict';
  const B = window.AndroidBle;
  if (!B) return;

  const pending = {};
  let seq = 0;
  const call = (fn, ...args) => new Promise((ok, no) => {
    const id = ++seq;
    pending[id] = { ok, no };
    B[fn](id, ...args);
  });
  const uuid = (x) => (typeof x === 'number'
    ? '0000' + x.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb'
    : String(x)).toLowerCase();
  const toView = (b64) => {
    const s = atob(b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new DataView(u.buffer);
  };
  const devs = {};

  window.__ble = {
    resolve(id, v) { const p = pending[id]; if (p) { delete pending[id]; p.ok(v); } },
    reject(id, msg, name) {
      const p = pending[id]; if (!p) return;
      delete pending[id];
      const e = new Error(msg); e.name = name || 'Error'; p.no(e);
    },
    value(addr, chr, b64) { const d = devs[addr]; if (d) d._value(chr.toLowerCase(), toView(b64)); },
    disconnected(addr) { const d = devs[addr]; if (d) { d.gatt.connected = false; d._fire('gattserverdisconnected'); } },
  };

  function device(addr, name) {
    if (devs[addr]) return devs[addr];
    const listeners = {};
    let services = [], chars = {};
    const d = {
      id: addr,
      name,
      addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
      _fire(t) { (listeners[t] || []).forEach((f) => { try { f({ target: d }); } catch (_) {} }); },
      _value(chr, view) { const c = chars[chr]; if (c) { c.value = view; c._fire(); } },
      gatt: {
        connected: false,
        async connect() {
          const list = await call('connect', addr);
          services = JSON.parse(list).map((s) => s.toLowerCase());
          chars = {};                      // 다시 연결하면 새로 (예전 것에 두 번 붙지 않게)
          d.gatt.connected = true;
          return server;
        },
        disconnect() { d.gatt.connected = false; B.disconnect(addr); },
      },
    };
    const server = {
      async getPrimaryServices() { return services.map((u) => ({ uuid: u })); },
      async getPrimaryService(s) {
        const su = uuid(s);
        if (!services.includes(su)) { const e = new Error('없는 기능'); e.name = 'NotFoundError'; throw e; }
        return {
          async getCharacteristic(c) {
            const cu = uuid(c);
            if (chars[cu]) return chars[cu];
            const ls = [];
            const ch = {
              value: null,
              addEventListener(t, f) { if (t === 'characteristicvaluechanged') ls.push(f); },
              _fire() { ls.forEach((f) => { try { f({ target: ch }); } catch (_) {} }); },
              async startNotifications() { await call('notify', addr, su, cu); return ch; },
              async readValue() { ch.value = toView(await call('read', addr, su, cu)); return ch.value; },
            };
            chars[cu] = ch;
            return ch;
          },
        };
      },
    };
    devs[addr] = d;
    return d;
  }

  const bt = {
    async requestDevice(opts) {
      const names = [], services = [];
      for (const f of (opts && opts.filters) || []) {
        if (f.name) names.push(f.name);
        for (const s of f.services || []) services.push(uuid(s));
      }
      const r = JSON.parse(await call('choose', JSON.stringify({ names, services })));
      return device(r.address, r.name);
    },
    // 지난번에 연결한 센서: 앱은 주소만 알면 바로 다시 연결할 수 있음
    async getDevices() {
      let saved = [];
      try { saved = (JSON.parse(localStorage.getItem('bikeSpeedo.v1') || '{}').devices) || []; } catch (_) {}
      return saved.map((s) => device(s.id, s.name));
    },
  };
  try { Object.defineProperty(navigator, 'bluetooth', { value: bt, configurable: true }); }
  catch (_) { window.__nativeBluetooth = bt; }
})();
