/* 오늘 밥 한끼 술 한잔 소리 — 파일 없이 브라우저가 직접 만드는 8비트 음악 (Web Audio)
 * 폰 정책상 첫 소리는 화면을 한 번 누른 뒤에 납니다.
 */
window.LunchSound = (function () {
  "use strict";
  var ctx = null, master = null;
  var on = true;
  try { on = localStorage.getItem("lunch.sound") !== "off"; } catch (e) {}

  function ready() {
    if (!on) return false;
    try {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
        ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume();
      return ctx.state !== "closed";
    } catch (e) { return false; }
  }
  var N = {}; // 음 이름 → 주파수
  "C D E F G A B".split(" ").forEach(function (n, i) {
    var semi = [0, 2, 4, 5, 7, 9, 11][i];
    for (var o = 2; o <= 7; o++) N[n + o] = 440 * Math.pow(2, (semi + (o - 4) * 12 - 9) / 12);
  });

  function tone(freq, t, dur, type, vol, slideTo) {
    var o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t;
    o.type = type || "square"; o.frequency.setValueAtTime(freq, s);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, s + dur);
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(vol || 0.12, s + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, s + dur);
    o.connect(g); g.connect(master); o.start(s); o.stop(s + dur + 0.02);
  }
  function noise(t, dur, vol, hp) {
    var len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), s = ctx.currentTime + t;
    f.type = "highpass"; f.frequency.value = hp || 1000; g.gain.value = vol || 0.2;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(master); src.start(s);
  }
  function seq(notes, step, type, vol, start) {
    notes.forEach(function (n, i) { if (n) tone(N[n], (start || 0) + i * step, step * 0.9, type, vol); });
  }

  return {
    isOn: function () { return on; },
    toggle: function () {
      on = !on;
      try { localStorage.setItem("lunch.sound", on ? "on" : "off"); } catch (e) {}
      if (on) { ready(); tone(N.C6, 0, 0.08, "square", 0.1); tone(N.G6, 0.08, 0.12, "square", 0.1); }
      return on;
    },
    // 손잡이 돌리는 동안 (1.3초): 통통 튀는 신나는 송 + 드르륵
    turn: function () {
      if (!ready()) return;
      var st = 0.108;
      seq(["C5", "E5", "G5", "E5", "A5", "G5", "E5", "G5", "C6", "B5", "A5", "G5"], st, "square", 0.09);
      seq(["C3", null, "G3", null, "A3", null, "E3", null, "F3", null, "G3", null], st, "triangle", 0.22);
      for (var i = 0; i < 12; i++) noise(i * st, 0.03, 0.08, 3000);   // 손잡이 딸깍딸깍
    },
    // 캡슐이 떨어질 때: 쿵
    thud: function () {
      if (!ready()) return;
      tone(160, 0, 0.25, "sine", 0.5, 45); noise(0, 0.08, 0.15, 400);
    },
    // 큰 캡슐이 흔들릴 때: 점점 높아지는 두근
    wiggle: function (k) {
      if (!ready()) return;
      var base = [N.G4, N.B4, N.D5][k] || N.D5;
      tone(base, 0, 0.12, "square", 0.1, base * 1.5); noise(0, 0.05, 0.06, 2000);
    },
    // 펑! 빠밤빠~ 팡파르
    fanfare: function () {
      if (!ready()) return;
      noise(0, 0.25, 0.35, 600);
      var st = 0.09;
      seq(["C5", "E5", "G5", "C6", null, "G5", "C6"], st, "square", 0.11, 0.05);
      var t = 0.05 + st * 7;
      ["C5", "E5", "G5", "C6"].forEach(function (n) { tone(N[n], t, 0.9, "square", 0.06); tone(N[n], t, 0.9, "triangle", 0.08); });
      tone(N.C3, t, 0.9, "triangle", 0.25);
      for (var i = 0; i < 8; i++) tone(N.C7 * (1 + Math.random() * .5), 0.1 + i * 0.07, 0.06, "sine", 0.05); // 반짝반짝
    },
    // 찜했을 때: 띠링
    heart: function () {
      if (!ready()) return;
      tone(N.E6, 0, 0.1, "square", 0.08); tone(N.A6, 0.09, 0.2, "square", 0.08);
    }
  };
})();
