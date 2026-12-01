/* 점심 뽑기 키링
 * 흐름: 키링(?tag=1)으로 열림 → 조건(지역·거리·가격대·제외) 읽기 → 카카오 장소 검색(음식점 FD6)
 *       → 가격대·제외·최근 방문으로 거르기 → 무작위 하나 뽑기 → 결과 카드
 */
(function () {
  "use strict";
  var KEY = (window.LUNCH_CONFIG || {}).KAKAO_JS_KEY || "";
  var DEMO = !KEY;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 저장 ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("lunch." + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("lunch." + k, JSON.stringify(v)); } catch (e) {} }
  };

  var DEFAULTS = {
    area: "here",          // here | fixed
    place: null,           // { name, lat, lng }
    radius: 600,           // m
    price: 2,              // 0 상관없음, 1 가볍게, 2 보통, 3 든든하게
    exclude: ["술집", "패스트푸드"],
    repeatDays: 3
  };

  // 키링 주소에 조건을 넣어 둘 수 있어요: ?tag=1&r=600&p=2&lat=37.49&lng=127.02&place=강남역&x=술집,패스트푸드
  function settingsFromUrl() {
    var q = new URLSearchParams(location.search), s = {};
    if (q.get("r")) s.radius = +q.get("r");
    if (q.get("p")) s.price = +q.get("p");
    if (q.get("lat") && q.get("lng")) {
      s.area = "fixed";
      s.place = { name: q.get("place") || "정해 둔 곳", lat: +q.get("lat"), lng: +q.get("lng") };
    }
    if (q.has("x")) s.exclude = q.get("x") ? q.get("x").split(",") : [];
    return s;
  }

  var settings = Object.assign({}, DEFAULTS, store.get("settings", null) || settingsFromUrl());
  if (!store.get("settings", null)) store.set("settings", settings);
  function save() { store.set("settings", settings); renderConds(); }

  /* ---------- 가격대 어림 (카테고리 → 1/2/3) ---------- */
  var PRICE_RULES = [
    [1, ["분식", "김밥", "떡볶이", "국수", "칼국수", "도시락", "샌드위치", "토스트", "햄버거", "패스트푸드", "국밥", "순대", "만두", "죽", "라면", "우동", "덮밥", "푸드코트"]],
    [3, ["육류,고기", "고기", "삼겹살", "소고기", "갈비", "한정식", "일식집", "초밥,롤", "참치회", "회", "스테이크", "이탈리안", "프랑스", "오마카세", "해산물", "장어", "뷔페", "샤브샤브"]]
  ];
  function priceOf(category) {
    for (var i = 0; i < PRICE_RULES.length; i++) {
      var words = PRICE_RULES[i][1];
      for (var j = 0; j < words.length; j++) if (category.indexOf(words[j]) >= 0) return PRICE_RULES[i][0];
    }
    return 2;
  }
  var PRICE_LABEL = { 1: "가볍게 ~9천원", 2: "보통 ~1.3만원", 3: "든든하게 1.3만원~" };

  var EXCLUDE_OPTIONS = ["술집", "패스트푸드", "카페", "분식", "중식", "일식", "양식", "아시아음식", "뷔페", "치킨"];

  /* ---------- 위치 ---------- */
  function getHere() {
    return new Promise(function (ok, no) {
      if (!navigator.geolocation) return no(new Error("이 폰에서는 위치를 쓸 수 없어요."));
      navigator.geolocation.getCurrentPosition(
        function (p) { ok({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        function () { no(new Error("위치 권한을 허용해 주세요. 또는 설정에서 '정해 둔 곳'을 골라 주세요.")); },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });
  }
  function getCenter() {
    if (settings.area === "fixed") {
      if (settings.place) return Promise.resolve(settings.place);
      return Promise.reject(new Error("설정에서 점심 찾을 곳을 정해 주세요."));
    }
    // 체험 모드에서는 위치를 못 받아도 예시 좌표로 진행
    return DEMO ? getHere().catch(function () { return { lat: 37.4979, lng: 127.0276 }; }) : getHere();
  }

  /* ---------- 카카오 SDK ---------- */
  var sdkReady = null;
  function loadKakao() {
    if (sdkReady) return sdkReady;
    sdkReady = new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(KEY) + "&libraries=services&autoload=false";
      s.onload = function () { window.kakao.maps.load(function () { ok(window.kakao); }); };
      s.onerror = function () { sdkReady = null; no(new Error("카카오 지도를 불러오지 못했어요. 키와 등록한 사이트 도메인을 확인해 주세요.")); };
      document.head.appendChild(s);
    });
    return sdkReady;
  }

  // 반경 안 음식점, 최대 3쪽(45곳)
  function searchRestaurants(center, radius) {
    if (DEMO) return Promise.resolve(demoPlaces(center, radius));
    return loadKakao().then(function (kakao) {
      var ps = new kakao.maps.services.Places(), all = [];
      return new Promise(function (ok, no) {
        function page(n) {
          ps.categorySearch("FD6", function (data, status, pg) {
            if (status === kakao.maps.services.Status.OK) {
              all = all.concat(data);
              if (pg.hasNextPage && n < 3) return page(n + 1);
              return ok(all);
            }
            if (status === kakao.maps.services.Status.ZERO_RESULT) return ok(all);
            no(new Error("식당 검색에 실패했어요. 잠시 뒤 다시 해 주세요."));
          }, { location: new kakao.maps.LatLng(center.lat, center.lng), radius: radius, page: n, sort: kakao.maps.services.SortBy.DISTANCE });
        }
        page(1);
      });
    }).then(function (list) {
      return list.map(function (p) {
        return { id: p.id, name: p.place_name, category: p.category_name || "", distance: +p.distance || 0,
                 address: p.road_address_name || p.address_name, phone: p.phone, url: p.place_url,
                 lat: +p.y, lng: +p.x };
      });
    });
  }

  function searchPlaceByName(query) {
    if (DEMO) return Promise.resolve([{ name: query + " (체험)", address: "체험 모드에서는 예시 좌표를 써요", lat: 37.4979, lng: 127.0276 }]);
    return loadKakao().then(function (kakao) {
      return new Promise(function (ok) {
        new kakao.maps.services.Places().keywordSearch(query, function (data, status) {
          ok(status === kakao.maps.services.Status.OK ? data.slice(0, 5).map(function (p) {
            return { name: p.place_name, address: p.road_address_name || p.address_name, lat: +p.y, lng: +p.x };
          }) : []);
        });
      });
    });
  }

  /* ---------- 체험 모드 예시 ---------- */
  function demoPlaces(center, radius) {
    var samples = [
      ["예시 김밥집", "음식점 > 분식 > 김밥"], ["예시 국밥집", "음식점 > 한식 > 국밥"], ["예시 칼국수", "음식점 > 한식 > 국수 > 칼국수"],
      ["예시 백반집", "음식점 > 한식"], ["예시 제육볶음", "음식점 > 한식 > 한식뷔페"], ["예시 짜장면집", "음식점 > 중식 > 중국요리"],
      ["예시 돈까스", "음식점 > 일식 > 돈까스,우동"], ["예시 쌀국수", "음식점 > 아시아음식 > 베트남음식"], ["예시 파스타", "음식점 > 양식 > 이탈리안"],
      ["예시 초밥집", "음식점 > 일식 > 초밥,롤"], ["예시 삼겹살", "음식점 > 한식 > 육류,고기 > 삼겹살"], ["예시 샐러드", "음식점 > 양식 > 샐러드"],
      ["예시 버거", "음식점 > 패스트푸드 > 햄버거"], ["예시 호프", "음식점 > 술집 > 호프,요리주점"], ["예시 순두부", "음식점 > 한식 > 순두부"],
      ["예시 마라탕", "음식점 > 중식 > 마라탕"], ["예시 덮밥집", "음식점 > 일식 > 덮밥"], ["예시 부대찌개", "음식점 > 한식 > 찌개,전골"]
    ];
    return samples.map(function (s, i) {
      var d = Math.round(60 + ((i * 137) % 100) / 100 * (radius - 60));
      return { id: "demo" + i, name: s[0], category: s[1], distance: d, address: "체험 모드 예시 주소", phone: "",
               url: "https://map.kakao.com/", lat: center.lat, lng: center.lng };
    });
  }

  /* ---------- 거르기 & 뽑기 ---------- */
  function lastCat(c) { var a = c.split(">"); return a[a.length - 1].trim(); }
  function isExcluded(p) { return settings.exclude.some(function (w) { return p.category.indexOf(w) >= 0; }); }
  function recentIds() {
    if (!settings.repeatDays) return {};
    var limit = Date.now() - settings.repeatDays * 864e5, ids = {};
    store.get("history", []).forEach(function (h) { if (h.t >= limit) ids[h.id] = 1; });
    return ids;
  }
  function filter(list) {
    var recent = recentIds();
    var base = list.filter(function (p) { return !isExcluded(p) && !recent[p.id]; });
    var byPrice = settings.price ? base.filter(function (p) { return priceOf(p.category) === settings.price; }) : base;
    // 가격대로 거른 게 너무 적으면 가격대는 느슨하게
    if (byPrice.length >= 3) return { list: byPrice, relaxed: false };
    return { list: base, relaxed: !!settings.price && base.length > byPrice.length };
  }

  var cache = { key: "", list: [], at: 0 };
  var pool = [], picked = null, rolls = 0;

  function pick() {
    var btn = $("btnPick");
    btn.disabled = true;
    show("spin"); $("spinName").textContent = "…"; $("spinSub").textContent = "근처 식당 찾는 중";
    getCenter().then(function (c) {
      var key = c.lat.toFixed(3) + "," + c.lng.toFixed(3) + "," + settings.radius;
      if (cache.key === key && Date.now() - cache.at < 10 * 60e3) return cache.list;
      return searchRestaurants(c, settings.radius).then(function (list) { cache = { key: key, list: list, at: Date.now() }; return list; });
    }).then(function (list) {
      var f = filter(list);
      pool = f.list.filter(function (p) { return !picked || p.id !== picked.id; });
      if (!pool.length) pool = f.list;
      if (!pool.length) throw new Error(list.length ? "조건에 맞는 식당이 없어요. 거리나 빼고 싶은 것을 조정해 보세요." : "근처에 식당을 찾지 못했어요. 거리를 늘려 보세요.");
      var choice = pool[Math.floor(Math.random() * pool.length)];
      return roulette(pool).then(function () { return { p: choice, relaxed: f.relaxed, total: f.list.length }; });
    }).then(function (r) {
      picked = r.p; rolls++;
      renderResult(r.p);
      $("count").textContent = "조건에 맞는 " + r.total + "곳 중에서 골랐어요" + (r.relaxed ? " · 가격대 식당이 적어 넓혀서 찾았어요" : "");
      $("btnDecide").hidden = false;
      $("btnPick").textContent = "🎲 다시 뽑기";
      document.querySelector(".main-actions").classList.add("two");
    }).catch(function (e) {
      show("error"); $("cardError").innerHTML = "<b>앗!</b>" + esc(e.message);
    }).then(function () { btn.disabled = false; });
  }

  function roulette(list) {
    return new Promise(function (ok) {
      var i = 0, n = 14, el = $("spinName");
      $("spinSub").textContent = "두구두구…";
      (function tick() {
        el.textContent = list[Math.floor(Math.random() * list.length)].name;
        if (++i >= n) return ok();
        setTimeout(tick, 50 + i * i * 1.6);
      })();
    });
  }

  function decide() {
    if (!picked) return;
    var h = store.get("history", []);
    h.unshift({ id: picked.id, name: picked.name, cat: lastCat(picked.category), t: Date.now() });
    store.set("history", h.slice(0, 30));
    renderHistory();
    toast("맛있게 드세요! 🍚");
    $("btnDecide").hidden = true;
    document.querySelector(".main-actions").classList.remove("two");
  }

  /* ---------- 그리기 ---------- */
  function show(which) {
    ["Empty", "Spin", "Result", "Error"].forEach(function (k) { $("card" + k).hidden = which !== k.toLowerCase(); });
  }
  function renderResult(p) {
    show("result");
    $("rCat").textContent = lastCat(p.category);
    $("rName").textContent = p.name;
    var walk = Math.max(1, Math.round(p.distance / 67));
    $("rTags").innerHTML =
      "<span>🚶 " + p.distance + "m · 걸어서 " + walk + "분</span>" +
      "<span class='price'>" + PRICE_LABEL[priceOf(p.category)] + " (어림)</span>" +
      (p.phone ? "<span>☎ " + esc(p.phone) + "</span>" : "");
    $("rAddr").textContent = p.address || "";
    $("rMap").href = p.url || "https://map.kakao.com/link/map/" + encodeURIComponent(p.name) + "," + p.lat + "," + p.lng;
    $("rRoute").href = "https://map.kakao.com/link/to/" + encodeURIComponent(p.name) + "," + p.lat + "," + p.lng;
  }

  function renderConds() {
    var where = settings.area === "fixed" ? "📍 " + (settings.place ? settings.place.name : "곳 정하기") : "📍 지금 내 위치";
    var r = { 300: "5분", 600: "10분", 1000: "15분" }[settings.radius] || settings.radius + "m";
    var pr = settings.price ? PRICE_LABEL[settings.price].split(" ")[0] : "가격 상관없음";
    $("conds").innerHTML = [where, "🚶 " + r + " 거리", "💰 " + pr].map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("");
  }

  function renderHistory() {
    var h = store.get("history", []).slice(0, 7);
    $("historyList").innerHTML = h.length ? h.map(function (x) {
      return "<li><span>" + esc(x.name) + " <small>" + esc(x.cat) + "</small></span><small>" + ago(x.t) + "</small></li>";
    }).join("") : "<li class='empty'>아직 결정한 점심이 없어요</li>";
  }
  function ago(t) {
    var d = Math.floor((startOfDay(Date.now()) - startOfDay(t)) / 864e5);
    return d <= 0 ? "오늘" : d === 1 ? "어제" : d + "일 전";
  }
  function startOfDay(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }

  /* ---------- 설정 시트 ---------- */
  function openSheet() { syncSheet(); $("sheet").hidden = false; }
  function closeSheet() { $("sheet").hidden = true; $("shareOut").hidden = true; save(); cache.key = ""; }

  function bindSeg(id, prop, num) {
    $(id).addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      settings[prop] = num ? +b.dataset.v : b.dataset.v;
      syncSheet();
    });
  }
  function syncSeg(id, val) {
    Array.prototype.forEach.call($(id).children, function (b) { b.classList.toggle("on", String(val) === b.dataset.v); });
  }
  function syncSheet() {
    syncSeg("segArea", settings.area); syncSeg("segRadius", settings.radius);
    syncSeg("segPrice", settings.price); syncSeg("segRepeat", settings.repeatDays);
    $("fixedBox").hidden = settings.area !== "fixed";
    $("placeNow").innerHTML = settings.place
      ? esc(settings.place.name) + "<small>여기서 찾아요</small>" : "아직 정한 곳이 없어요";
    $("chipsExclude").innerHTML = EXCLUDE_OPTIONS.map(function (w) {
      return "<button data-w='" + w + "' class='" + (settings.exclude.indexOf(w) >= 0 ? "on" : "") + "'>" + w + "</button>";
    }).join("");
  }

  function setPlace(p) { settings.place = { name: p.name, lat: p.lat, lng: p.lng }; $("placeResults").innerHTML = ""; syncSheet(); }

  function shareLink() {
    var u = new URL(location.href.split("?")[0]);
    u.searchParams.set("tag", "1");
    u.searchParams.set("r", settings.radius);
    u.searchParams.set("p", settings.price);
    if (settings.area === "fixed" && settings.place) {
      u.searchParams.set("lat", settings.place.lat.toFixed(5));
      u.searchParams.set("lng", settings.place.lng.toFixed(5));
      u.searchParams.set("place", settings.place.name);
    }
    u.searchParams.set("x", settings.exclude.join(","));
    var s = u.toString();
    $("shareOut").hidden = false;
    $("shareOut").textContent = s + "  (" + new TextEncoder().encode(s).length + "바이트)";
    if (navigator.clipboard) navigator.clipboard.writeText(s).then(function () { toast("주소를 복사했어요"); }, function () {});
  }

  /* ---------- 기타 ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var toastT;
  function toast(m) { var t = $("toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2000); }

  function init() {
    var d = new Date();
    $("today").textContent = (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + "일월화수목금토"[d.getDay()] + "요일";
    $("demoBar").hidden = !DEMO;
    renderConds(); renderHistory();

    $("btnPick").addEventListener("click", pick);
    $("btnDecide").addEventListener("click", decide);
    $("btnSettings").addEventListener("click", openSheet);
    $("conds").addEventListener("click", openSheet);
    document.querySelectorAll("[data-close]").forEach(function (el) { el.addEventListener("click", closeSheet); });
    bindSeg("segArea", "area"); bindSeg("segRadius", "radius", true);
    bindSeg("segPrice", "price", true); bindSeg("segRepeat", "repeatDays", true);
    $("chipsExclude").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var w = b.dataset.w, i = settings.exclude.indexOf(w);
      if (i >= 0) settings.exclude.splice(i, 1); else settings.exclude.push(w);
      syncSheet();
    });
    function doSearch() {
      var q = $("placeQuery").value.trim(); if (!q) return;
      searchPlaceByName(q).then(function (list) {
        $("placeResults").innerHTML = list.length ? list.map(function (p, i) {
          return "<li><button data-i='" + i + "'>" + esc(p.name) + "<small>" + esc(p.address) + "</small></button></li>";
        }).join("") : "<li><small>찾지 못했어요</small></li>";
        $("placeResults").onclick = function (e) { var b = e.target.closest("button"); if (b) setPlace(list[+b.dataset.i]); };
      }).catch(function (e) { toast(e.message); });
    }
    $("btnPlaceSearch").addEventListener("click", doSearch);
    $("placeQuery").addEventListener("keydown", function (e) { if (e.key === "Enter") doSearch(); });
    $("btnPlaceHere").addEventListener("click", function () {
      getHere().then(function (c) { setPlace({ name: "내가 정한 곳", lat: c.lat, lng: c.lng }); toast("지금 위치로 정했어요"); })
        .catch(function (e) { toast(e.message); });
    });
    $("btnShareLink").addEventListener("click", shareLink);

    // 키링으로 열면 바로 뽑기
    if (new URLSearchParams(location.search).get("tag")) pick();
  }
  init();
})();
