/* 점심 뽑기 키링
 * 키링(?tag=1)으로 열면 바로 뽑아요. 조건(지역·가격대·종류)은 이 폰에 저장돼요.
 * 식당 목록은 restaurants.js 에서 고칩니다.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var LIST = window.RESTAURANTS || [];
  var TYPES = ["한식", "중식", "일식", "분식", "양식", "국밥"];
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
      return s.areas.indexOf(r.area) >= 0 &&
        r.price >= s.min && r.price <= s.max &&
        (!s.types.length || s.types.indexOf(r.type) >= 0);
    });
  }

  /* ---------- 조건 화면 ---------- */
  function chips(id, all, picked) {
    $(id).innerHTML = all.map(function (v) {
      return '<button data-v="' + v + '" class="' + (picked.indexOf(v) >= 0 ? "on" : "") + '">' + v + "</button>";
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
  function renderAll() { chips("chipsArea", areas, s.areas); chips("chipsType", TYPES, s.types); renderPrice(); renderMatch(); }

  /* ---------- 뽑기 ---------- */
  var last = null, busy = false;
  function pick() {
    if (busy) return;
    var pool = matches();
    if (!pool.length) { toast("조건에 맞는 식당이 없어요"); return; }
    var cand = pool.length > 1 ? pool.filter(function (r) { return r !== last; }) : pool;
    var choice = cand[Math.floor(Math.random() * cand.length)];
    busy = true; $("btnPick").disabled = true;
    var t = $("ticket"); t.classList.remove("pop"); t.classList.add("spin");
    var i = 0, n = 13;
    (function tick() {
      var r = i < n - 1 ? pool[Math.floor(Math.random() * pool.length)] : choice;
      $("tType").textContent = r.type; $("tName").textContent = r.name;
      if (++i < n) return setTimeout(tick, 45 + i * i * 1.8);
      t.classList.remove("spin"); void t.offsetWidth; t.classList.add("pop");
      show(choice); last = choice; busy = false; $("btnPick").disabled = false;
    })();
  }
  function show(r) {
    $("tType").textContent = r.type;
    $("tName").textContent = r.name;
    $("tMenu").textContent = r.menu || "";
    $("tPrice").textContent = won(r.price);
    $("tWalk").textContent = "도보 " + r.walk + "분";
    $("tArea").textContent = r.area;
    $("tTip").textContent = r.tip || "";
    $("btnMap").href = r.map || "https://map.kakao.com/?q=" + encodeURIComponent(r.area + " " + r.name);
    $("btnMap").hidden = false;
    $("btnPick").textContent = "다시 뽑기";
  }

  var tt;
  function toast(m) { var e = $("toast"); e.textContent = m; e.classList.add("show"); clearTimeout(tt); tt = setTimeout(function () { e.classList.remove("show"); }, 2000); }

  /* ---------- 시작 ---------- */
  var d = new Date();
  $("tDate").textContent = "점심 식권 · " + (d.getMonth() + 1) + "월 " + d.getDate() + "일";
  [$("rMin"), $("rMax")].forEach(function (el) { el.min = P_MIN; el.max = P_MAX; el.step = P_STEP; });
  $("rMin").value = s.min; $("rMax").value = s.max;
  $("rMin").addEventListener("input", function () { s.min = Math.min(+this.value, s.max - P_STEP); this.value = s.min; renderPrice(); renderMatch(); save(); });
  $("rMax").addEventListener("input", function () { s.max = Math.max(+this.value, s.min + P_STEP); this.value = s.max; renderPrice(); renderMatch(); save(); });
  $("chipsArea").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (s.areas.length === 1 && s.areas[0] === b.dataset.v) return toast("지역은 하나 이상 골라 주세요");
    toggle(s.areas, b.dataset.v); save(); renderAll();
  });
  $("chipsType").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    toggle(s.types, b.dataset.v); save(); renderAll();
  });
  $("btnPick").addEventListener("click", pick);
  renderAll();
  if (new URLSearchParams(location.search).get("tag")) setTimeout(pick, 300);
})();
