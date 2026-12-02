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
  // 통 아래쪽부터 쌓이는 자리 (통 지름 대비 %, 캡슐 중심)
  var SLOTS = [
    [50, 82], [33, 78], [67, 78], [20, 68], [80, 68], [42, 67], [58, 67],
    [30, 55], [70, 55], [50, 54], [16, 52], [84, 52], [40, 42], [60, 42], [25, 40], [75, 40]
  ];
  function renderBalls() {
    var pool = matches(), box = $("balls");
    var n = Math.min(SLOTS.length, Math.max(pool.length, pool.length ? 3 : 0));
    var html = "";
    for (var i = 0; i < n; i++) {
      var r = pool[i % pool.length], sl = SLOTS[i];
      html += '<div class="cap" style="left:calc(' + sl[0] + '% - 23px);top:calc(' + sl[1] + '% - 23px);' +
        "--c:" + COLOR[r.type] + ";--r:" + ((i * 47) % 360) + "deg;--dx:" + ((i % 2 ? 1 : -1) * (2 + i % 4)) + "px;" +
        "animation-delay:-" + (i * 0.05) + 's"><i class="top"></i><i class="bot"></i></div>';
    }
    box.innerHTML = html;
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
    $("match").innerHTML = n ? "통 안에 든 캡슐 <b>" + n + "개</b>" : "조건에 맞는 식당이 없어요. 가격대나 지역을 넓혀 보세요.";
  }
  function renderAll() {
    chips("chipsArea", areas, s.areas); chips("chipsType", TYPES, s.types, true);
    renderPrice(); renderMatch(); renderBalls();
  }

  /* ---------- 돌리기 ---------- */
  var last = null, busy = false, turns = 0;
  function turn() {
    if (busy) return;
    var pool = matches();
    if (!pool.length) { toast("통이 비었어요. 조건을 넓혀 보세요"); return; }
    var cand = pool.length > 1 ? pool.filter(function (r) { return r !== last; }) : pool;
    var choice = cand[Math.floor(Math.random() * cand.length)];
    busy = true; $("btnTurn").disabled = true; $("btnAgain").disabled = true;

    var m = $("machine"), drop = $("drop");
    drop.hidden = true; drop.classList.remove("fall", "open");
    turns++;
    $("knob").style.transform = "rotate(" + (turns * 360) + "deg)";
    m.classList.add("shake");
    if (navigator.vibrate) navigator.vibrate([30, 60, 30]);

    setTimeout(function () {
      m.classList.remove("shake");
      drop.style.setProperty("--c", COLOR[choice.type]);
      drop.hidden = false; void drop.offsetWidth; drop.classList.add("fall");
    }, 950);
    setTimeout(function () { drop.classList.add("open"); }, 1750);
    setTimeout(function () {
      show(choice); last = choice; busy = false;
      $("btnTurn").disabled = false; $("btnAgain").disabled = false;
      $("btnTurn").textContent = "한 번 더 돌리기";
      $("coin").textContent = turns + "번째 뽑기";
      $("prize").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 2150);
  }
  function show(r) {
    var p = $("prize");
    p.style.setProperty("--c", COLOR[r.type]);
    p.hidden = true; void p.offsetWidth; p.hidden = false;
    $("pType").textContent = r.type;
    $("pName").textContent = r.name;
    $("pMenu").textContent = r.menu || "";
    $("pPrice").textContent = won(r.price);
    $("pWalk").textContent = "도보 " + r.walk + "분";
    $("pArea").textContent = r.area;
    $("pTip").textContent = r.tip || "";
    $("btnMap").href = r.map || "https://map.kakao.com/?q=" + encodeURIComponent(r.area + " " + r.name);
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
  $("btnTurn").addEventListener("click", turn);
  $("knob").addEventListener("click", turn);
  $("btnAgain").addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); turn(); });
  renderAll();
  if (new URLSearchParams(location.search).get("tag")) setTimeout(turn, 400);
})();
