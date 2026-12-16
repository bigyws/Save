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
  const fromBuf = (buf) => {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength);
    let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return btoa(s);
  };
  const devs = {};

  window.__ble = {
    resolve(id, v) { const p = pending[id]; if (p) { delete pending[id]; p.ok(v); } },
    reject(id, msg, name) {
      const p = pending[id]; if (!p) return;
      delete pending[id];
      const e = new Error(msg); e.name = name || 'Error'; p.no(e);
    },
    value(addr, chr, b64) { const d = devs[addr]; if (d) { const v = toView(b64); if (d._raw) d._raw(chr.toLowerCase(), v); d._value(chr.toLowerCase(), v); } },
    disconnected(addr) { const d = devs[addr]; if (d) { d.gatt.connected = false; d._fire('gattserverdisconnected'); } },
  };

  function device(addr, name) {
    if (devs[addr]) return devs[addr];
    const listeners = {};
    let services = [], chars = {}, info = [];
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
          // 예전 앱은 기능 이름만, 새 앱은 기능마다 값 칸 목록까지 보냄
          info = JSON.parse(list).map((s) => typeof s === 'string'
            ? { uuid: s.toLowerCase(), chars: null }
            : { uuid: s.uuid.toLowerCase(), chars: (s.chars || []).map((c) => ({ uuid: c.uuid.toLowerCase(), props: c.props })) });
          services = info.map((s) => s.uuid);
          d._info = info;
          chars = {};                      // 다시 연결하면 새로 (예전 것에 두 번 붙지 않게)
          d.gatt.connected = true;
          return server;
        },
        disconnect() { d.gatt.connected = false; B.disconnect(addr); },
      },
    };
    const server = {
      async getPrimaryServices() { return info.map((s) => ({ uuid: s.uuid, chars: s.chars })); },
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
              writeValue(buf) { return call('write', addr, su, cu, fromBuf(buf), false); },
              writeValueWithResponse(buf) { return call('write', addr, su, cu, fromBuf(buf), false); },
              writeValueWithoutResponse(buf) { return call('write', addr, su, cu, fromBuf(buf), true); },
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
