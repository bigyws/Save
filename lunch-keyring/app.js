/* 점심 뽑기 키링 — 캡슐 뽑기 기계
 * 키링(?tag=1)으로 열면 바로 한 번 돌려요. 조건(지역·가격대·종류)은 이 폰에 저장돼요.
 * 식당 목록은 restaurants.js 에서 고칩니다.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var LIST = window.RESTAURANTS || [];
  var TYPES = ["한식", "중식", "일식", "분식", "양식", "국밥"];
  var COLOR = { "한식": "#E8402B", "중식": "#FFB400", "일식": "#3B82F6", "분식": "#FF6FA5", "양식": "#22A06B", "국밥": "#8B5CF6" };
  var CAPSULE = ["#E8402B", "#FF8A1F", "#FFC93C", "#9BD13B", "#22A06B", "#22B8CF", "#3B82F6", "#6366F1", "#8B5CF6", "#FF6FA5", "#F472B6", "#14B8A6"];
  var P_MIN = 5000, P_MAX = 20000, P_STEP = 1000;

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("lunch." + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("lunch." + k, JSON.stringify(v)); } catch (e) {} }
  };

  var areas = LIST.reduce(function (a, r) { if (a.indexOf(r.area) < 0) a.push(r.area); return a; }, []);
  var s = Object.assign({ areas: [], types: [], min: 7000, max: 12000 }, store.get("cond", {}));
  s.areas = s.areas.filter(function (a) { return areas.indexOf(a) >= 0; });
  if (!s.areas.length && areas.length) s.areas = [areas[0]];
  function save() { store.set("cond", s); }

  function won(n) { return n.toLocaleString("ko-KR") + "원"; }
  function matches() {
    return LIST.filter(function (r) {
      return s.areas.indexOf(r.area) >= 0 && r.price >= s.min && r.price <= s.max &&
        (!s.types.length || s.types.indexOf(r.type) >= 0);
    });
  }

  /* ---------- 유리통 속 캡슐 ---------- */
  // 통(지름 100%)을 아래부터 육각형으로 채운 자리 (캡슐 지름 13%)
  var CAP = 13, SLOTS = (function () {
    var out = [], c = CAP / 2, row = 0;
    for (var y = 100 - c - 4; y > 30; y -= c * 1.72, row++) {
      var hw = Math.sqrt(50 * 50 - (y - 50) * (y - 50)) - c - 3;
      for (var x = 50 - hw + (row % 2 ? c : 0); x <= 50 + hw + 0.01; x += CAP) out.push([x, y]);
    }
    return out.slice(0, Math.round(out.length * 2 / 3));   // 아래쪽부터 2/3만
  })();
  // 통 안에 남은 캡슐 색들 (뽑을 때마다 하나씩 빠지고, 적어지면 다시 채워요)
  var REFILL_AT = 5;
  var inDome = fullDome();
  function fullDome() { return SLOTS.map(function (_, i) { return CAPSULE[(i * 5 + Math.floor(Math.random() * 3)) % CAPSULE.length]; }); }
  function placeAt(el, i, jitter) {   // 아래쪽 자리부터 차곡차곡 (중력)
    var sl = SLOTS[i], jx = jitter ? ((i * 37) % 7 - 3) * .3 : 0, jy = jitter ? ((i * 53) % 5 - 2) * .3 : 0;
    el.style.left = (sl[0] - CAP / 2 + jx) + "%"; el.style.top = (sl[1] - CAP / 2 + jy) + "%";
  }
  function renderBalls(dropIn) {
    var empty = !matches().length, box = $("balls");
    box.innerHTML = inDome.map(function (c, i) {
      return '<div class="cap' + (empty ? " ghost" : "") + '" style="' + (empty ? "" : "--c:" + c + ";") + "--r:" + ((i * 47) % 360) + 'deg"><i class="top"></i><i class="bot"></i></div>';
    }).join("");
    Array.prototype.forEach.call(box.children, function (el, i) {
      if (dropIn) {   // 위에서 우르르 쏟아지며 채워지기
        el.style.left = (SLOTS[i][0] - CAP / 2) + "%"; el.style.top = (-20 - Math.random() * 40) + "%";
        el.style.transitionDelay = (Math.random() * .5).toFixed(2) + "s";
      } else placeAt(el, i, true);
    });
    if (dropIn) requestAnimationFrame(function () { requestAnimationFrame(function () {
      Array.prototype.forEach.call(box.children, function (el, i) { placeAt(el, i, true); });
      setTimeout(function () { Array.prototype.forEach.call(box.children, function (el) { el.style.transitionDelay = ""; }); }, 1300);
    }); });
  }
  function scramble() {   // 돌릴 때 남은 캡슐끼리 자리를 섞고 흔들림 방향을 새로
    var caps = $("balls").children, order = [];
    for (var k = 0; k < caps.length; k++) order.push(k);
    order.sort(function () { return Math.random() - .5; });
    Array.prototype.forEach.call(caps, function (el, i) {
      placeAt(el, order[i], false);
      el.style.setProperty("--dx", (Math.random() * 16 - 8).toFixed(1) + "px");
      el.style.setProperty("--dy", (-8 - Math.random() * 22).toFixed(1) + "px");
      el.style.setProperty("--rot", (Math.random() * 120 - 60).toFixed(0) + "deg");
      el.style.animationDelay = (-Math.random() * .2).toFixed(2) + "s";
    });
  }
  function takeOne() {   // 맨 아래 출구 쪽 캡슐 하나를 빼서 그 색을 돌려줘요
    var box = $("balls"), caps = box.children, pick = 0, best = -1;
    Array.prototype.forEach.call(caps, function (el, i) { var t = parseFloat(el.style.top); if (t > best) { best = t; pick = i; } });
    var el = caps[pick], color = inDome[pick];
    if (el) {
      el.style.transition = "top .35s ease-in, left .35s ease-in, opacity .35s";
      el.style.left = (50 - CAP / 2) + "%"; el.style.top = "100%"; el.style.opacity = "0";
      setTimeout(function () { el.remove(); settle(); }, 360);
    }
    inDome.splice(pick, 1);
    return color;
  }
  function settle() {   // 빠진 자리로 남은 캡슐들이 내려앉기
    Array.prototype.forEach.call($("balls").children, function (el, i) { placeAt(el, i, true); });
  }
  function refillIfLow() {
    if (inDome.length > REFILL_AT) return;
    inDome = fullDome(); renderBalls(true);
    toast("캡슐을 다시 가득 채웠어요");
  }

  /* ---------- 조건 화면 ---------- */
  function chips(id, all, picked, colored) {
    $(id).innerHTML = all.map(function (v) {
      return '<button data-v="' + v + '" class="' + (picked.indexOf(v) >= 0 ? "on" : "") + '">' +
        (colored ? '<span class="c" style="--c:' + COLOR[v] + '"></span>' : "") + v + "</button>";
    }).join("");
  }
  function toggle(arr, v) { var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }
  function renderPrice() {
    $("pMin").textContent = won(s.min);
    $("pMax").textContent = s.max >= P_MAX ? won(P_MAX) + "+" : won(s.max);
    var a = (s.min - P_MIN) / (P_MAX - P_MIN) * 100, b = (s.max - P_MIN) / (P_MAX - P_MIN) * 100;
    $("pFill").style.left = a + "%"; $("pFill").style.width = (b - a) + "%";
  }
  function renderMatch() {
    var n = matches().length;
    $("match").innerHTML = n ? "조건에 맞는 식당 <b>" + n + "곳</b>" : "조건에 맞는 식당이 없어요. 가격대나 지역을 넓혀 보세요.";
  }
  function renderAll() {
    chips("chipsArea", areas, s.areas); chips("chipsType", TYPES, s.types, true);
    renderPrice(); renderMatch(); renderBalls();
  }

  /* ---------- 돌리기 ---------- */
  var last = null, busy = false, turns = 0, timers = [];
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function lock(on) { busy = on; ["btnTurn", "rAgain"].forEach(function (id) { $(id).disabled = on; }); }

  var snd = window.LunchSound || { turn: function () {}, thud: function () {}, wiggle: function () {}, fanfare: function () {}, heart: function () {} };

  function turn(fromSaved) {
    if (busy) return;
    var pool = fromSaved === true ? saved.slice() : matches();
    if (!pool.length) { toast(fromSaved === true ? "찜한 점심이 없어요" : "통이 비었어요. 조건을 넓혀 보세요"); return; }
    var cand = pool.length > 1 ? pool.filter(function (r) { return !last || r.name !== last.name; }) : pool;
    var choice = cand[Math.floor(Math.random() * cand.length)];
    var capColor = null;
    lock(true); timers = [];

    var m = $("machine"), drop = $("drop");
    drop.hidden = true; drop.classList.remove("fall", "open");
    turns++;
    $("knob").style.transform = "rotate(" + (turns * 720) + "deg)";
    scramble(); m.classList.add("shake"); snd.turn();
    // 드르륵 드르륵 (1.3초)
    buzz([90, 40, 90, 40, 90, 40, 90, 40, 90, 40, 90, 40, 140]);

    at(1350, function () {
      m.classList.remove("shake"); m.classList.add("thud");
      capColor = takeOne() || CAPSULE[Math.floor(Math.random() * CAPSULE.length)];
      drop.style.setProperty("--c", capColor);
      drop.hidden = false; void drop.offsetWidth; drop.classList.add("fall");
      buzz(180); snd.thud();   // 쿵!
    });
    at(1900, function () { m.classList.remove("thud"); openReveal(choice, capColor); });
  }

  function openReveal(r, capColor) {
    var rv = $("reveal"), cap = $("bigCap");
    rv.classList.remove("open"); rv.hidden = false;
    cap.style.setProperty("--c", capColor);
    $("rType").textContent = r.type; $("rType").style.background = COLOR[r.type];
    $("rName").textContent = r.name; $("rMenu").textContent = r.menu || "";
    // 색종이
    var cols = CAPSULE.concat(["#fff", capColor]), html = "";
    for (var i = 0; i < 70; i++) {
      var ang = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 260;
      html += '<i style="--c:' + cols[i % cols.length] + ";--x:" + (Math.cos(ang) * dist).toFixed(0) + "px;--y:" +
        (Math.sin(ang) * dist + 140).toFixed(0) + "px;--rt:" + (Math.random() * 900 - 450).toFixed(0) + "deg;--dl:" + (Math.random() * .12).toFixed(2) + 's"></i>';
    }
    $("confetti").innerHTML = html;
    // 두근두근 세 번 흔들고 → 펑!
    [700, 1150, 1600].forEach(function (t, k) {
      at(t, function () { cap.classList.remove("wiggle"); void cap.offsetWidth; cap.classList.add("wiggle"); buzz(60); snd.wiggle(k); });
    });
    at(2050, function () {
      rv.classList.add("open");
      buzz([400, 80, 120, 60, 120]); snd.fanfare();   // 팡! 다다
      show(r); last = r;
    });
    at(2400, function () { lock(false); });
  }
  function closeReveal(again) {
    timers.forEach(clearTimeout); timers = [];
    $("reveal").hidden = true; $("reveal").classList.remove("open"); lock(false);
    $("btnTurn").textContent = "한 번 더 돌리기";
    $("coin").textContent = "남은 캡슐 " + inDome.length + "개";
    $("drop").hidden = true; $("drop").classList.remove("fall", "open");   // 나온 캡슐 치우기
    var low = inDome.length <= REFILL_AT;
    setTimeout(refillIfLow, again ? 0 : 400);
    if (again) setTimeout(turn, low ? 1500 : 300);
  }
  /* ---------- 찜 (최대 3개) ---------- */
  var MAX_SAVED = 3;
  var saved = store.get("saved", []);
  function isSaved(r) { return saved.some(function (x) { return x.name === r.name; }); }
  function mapUrl(r) { return r.map || "https://map.kakao.com/?q=" + encodeURIComponent(r.area + " " + r.name); }
  function renderHeart() {
    var on = last && isSaved(last), b = $("rHeart");
    b.classList.toggle("on", !!on);
    b.textContent = on ? "♥ 찜했어요" : "♡ 찜하기 (" + saved.length + "/" + MAX_SAVED + ")";
  }
  function toggleSave() {
    if (!last) return;
    if (isSaved(last)) {
      saved = saved.filter(function (x) { return x.name !== last.name; });
    } else {
      if (saved.length >= MAX_SAVED) return toast("찜은 " + MAX_SAVED + "개까지예요. 아래에서 하나 지우고 다시 찜해 주세요");
      saved.push(last); snd.heart(); buzz(40);
      var b = $("rHeart"); b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse");
    }
    store.set("saved", saved); renderHeart(); renderSaved();
  }
  function renderSaved() {
    var html = "";
    for (var i = 0; i < MAX_SAVED; i++) {
      var r = saved[i];
      html += r ? '<li><span class="heart-dot">♥</span><span class="tx"><b>' + esc(r.name) + "</b><small>" +
          esc(r.type + " · " + (r.menu || "") + " · " + won(r.price) + " · 도보 " + r.walk + "분") + "</small></span>" +
          '<a href="' + esc(mapUrl(r)) + '" target="_blank" rel="noopener">지도</a><button data-i="' + i + '" aria-label="찜 지우기">✕</button></li>'
        : '<li class="empty">♡ 뽑은 뒤 찜하기를 누르면 여기에 담겨요</li>';
    }
    $("savedList").innerHTML = html;
    $("savedCount").textContent = saved.length + "/" + MAX_SAVED;
    $("btnPickSaved").hidden = saved.length < 2;
  }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function show(r) {
    setTimeout(renderHeart, 0);
    $("rPrice").textContent = won(r.price);
    $("rWalk").textContent = "도보 " + r.walk + "분";
    $("rArea").textContent = r.area;
    $("rTip").textContent = r.tip || "";
    $("rMap").href = mapUrl(r);
  }

  var tt;
  function toast(msg) { var e = $("toast"); e.textContent = msg; e.classList.add("show"); clearTimeout(tt); tt = setTimeout(function () { e.classList.remove("show"); }, 2000); }

  /* ---------- 시작 ---------- */
  var d = new Date();
  $("today").textContent = (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + "일월화수목금토"[d.getDay()] + "요일 · 손잡이를 돌려 보세요";
  [$("rMin"), $("rMax")].forEach(function (el) { el.min = P_MIN; el.max = P_MAX; el.step = P_STEP; });
  $("rMin").value = s.min; $("rMax").value = s.max;
  $("rMin").addEventListener("input", function () { s.min = Math.min(+this.value, s.max - P_STEP); this.value = s.min; renderPrice(); renderMatch(); renderBalls(); save(); });
  $("rMax").addEventListener("input", function () { s.max = Math.max(+this.value, s.min + P_STEP); this.value = s.max; renderPrice(); renderMatch(); renderBalls(); save(); });
  $("chipsArea").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (s.areas.length === 1 && s.areas[0] === b.dataset.v) return toast("지역은 하나 이상 골라 주세요");
    toggle(s.areas, b.dataset.v); save(); renderAll();
  });
  $("chipsType").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    toggle(s.types, b.dataset.v); save(); renderAll();
  });
  $("btnTurn").addEventListener("click", function () { turn(); });
  $("knob").addEventListener("click", function () { turn(); });
  $("btnPickSaved").addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); setTimeout(function () { turn(true); }, 350); });
  $("rHeart").addEventListener("click", toggleSave);
  $("savedList").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    saved.splice(+b.dataset.i, 1); store.set("saved", saved); renderSaved();
  });
  var sb = $("btnSound");
  function renderSound() { var on = snd.isOn ? snd.isOn() : false; sb.textContent = on ? "🔊" : "🔇"; sb.setAttribute("aria-pressed", on); }
  sb.addEventListener("click", function () { if (snd.toggle) snd.toggle(); renderSound(); });
  renderSound(); renderSaved();
  $("coin").textContent = "남은 캡슐 " + inDome.length + "개";
  $("rOk").addEventListener("click", function () { if (!busy) closeReveal(false); });
  $("rAgain").addEventListener("click", function () { if (!busy) closeReveal(true); });
  renderAll();
  if (new URLSearchParams(location.search).get("tag")) setTimeout(turn, 400);
})();
