/* 오늘 밥 한끼 술 한잔 키링 — 캡슐 뽑기 기계
 * 고른 동네(또는 지금 위치) 근처 식당을 카카오 지도에서 찾아 그중 하나를 뽑아요.
 * config.js 에 카카오 JavaScript 키가 없으면 restaurants.js 예시로 움직이는 체험 모드예요.
 * 키링 주소에 동네를 넣어 둘 수 있어요: ?tag=1&place=신림동 (lat, lng, r 은 선택)
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var KEY = ((window.LUNCH_CONFIG || {}).KAKAO_JS_KEY || "").trim();
  var DEMO = !KEY;
  var TYPES = ["한식", "중식", "일식", "양식", "분식", "국밥", "아시아", "패스트푸드"];
  var COLOR = { "한식": "#E8402B", "중식": "#FFB400", "일식": "#3B82F6", "양식": "#22A06B", "분식": "#FF6FA5",
                "국밥": "#8B5CF6", "아시아": "#14B8A6", "패스트푸드": "#FF8A1F", "술집": "#D97706", "기타": "#8A7F78" };
  var CAPSULE = ["#E8402B", "#FF8A1F", "#FFC93C", "#9BD13B", "#22A06B", "#22B8CF", "#3B82F6", "#6366F1", "#8B5CF6", "#FF6FA5", "#F472B6", "#14B8A6"];
  var RADII = { 300: "5분", 600: "10분", 1000: "15분" };

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("lunch." + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("lunch." + k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- 조건 ---------- */
  // mode: here(지금 위치) | place(정해 둔 동네),  place: { name, sub, lat, lng }
  var s = Object.assign({ mode: "place", place: null, radius: 600, types: [], price: 0, pick: "hot", bar: false, car: false }, store.get("cond2", {}));
  var q = new URLSearchParams(location.search);
  var urlPlace = null;   // 키링 주소에 넣어 둔 동네 — 처음 열 때 한 번만 적용
  if (!store.get("cond2", null)) {
    if (q.get("r") && RADII[q.get("r")]) s.radius = +q.get("r");
    if (q.get("bar") === "1") s.bar = true;
    if (q.get("car") === "1") s.car = true;
    if (q.get("place")) {
      s.mode = "place";
      if (q.get("lat") && q.get("lng")) s.place = { name: q.get("place"), sub: "", lat: +q.get("lat"), lng: +q.get("lng") };
      else urlPlace = q.get("place");
    }
  }
  function save() { store.set("cond2", s); }

  /* ---------- 카카오 지도 ---------- */
  var sdk = null;
  function kakao() {
    if (sdk) return sdk;
    sdk = new Promise(function (ok, no) {
      var el = document.createElement("script");
      el.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(KEY) + "&libraries=services&autoload=false";
      el.onload = function () { window.kakao.maps.load(function () { ok(window.kakao); }); };
      el.onerror = function () { sdk = null; no(new Error("카카오 지도를 불러오지 못했어요. 키와 사이트 도메인 등록을 확인해 주세요.")); };
      document.head.appendChild(el);
    });
    return sdk;
  }
  function searchPlaceName(text) {   // 동네·역·건물 이름 → 좌표 후보
    if (DEMO) return Promise.resolve([{ name: text, sub: "체험 모드 (예시 식당이 나와요)", lat: 37.4842, lng: 126.9297 }]);
    return kakao().then(function (k) {
      return new Promise(function (ok) {
        var ps = new k.maps.services.Places(), geo = new k.maps.services.Geocoder(), out = [];
        geo.addressSearch(text, function (res, st) {   // "신림동" 같은 행정동 먼저
          if (st === k.maps.services.Status.OK) res.slice(0, 2).forEach(function (r) {
            out.push({ name: lastTwo(r.address_name), sub: r.address_name, lat: +r.y, lng: +r.x });
          });
          ps.keywordSearch(text, function (data, st2) {   // 역·건물·회사
            if (st2 === k.maps.services.Status.OK) data.slice(0, 5).forEach(function (p) {
              out.push({ name: p.place_name, sub: p.road_address_name || p.address_name, lat: +p.y, lng: +p.x });
            });
            ok(out);
          });
        });
      });
    });
  }
  function lastTwo(t) { var a = String(t).trim().split(/\s+/); return a.slice(-2).join(" "); }   // "경기 하남시 신장동" → "하남시 신장동"
  function lastWord(t) { var a = String(t).trim().split(/\s+/); return a[a.length - 1]; }

  function typeOf(cat) {
    if (/> 술집/.test(cat)) return "술집";
    if (/국밥|해장국|설렁탕|곰탕|감자탕|순대/.test(cat)) return "국밥";
    if (/> 한식/.test(cat)) return "한식";
    if (/> 중식/.test(cat)) return "중식";
    if (/> 일식/.test(cat)) return "일식";
    if (/> 양식/.test(cat)) return "양식";
    if (/> 분식/.test(cat)) return "분식";
    if (/아시아음식/.test(cat)) return "아시아";
    if (/패스트푸드|치킨|피자/.test(cat)) return "패스트푸드";
    return "기타";
  }
  var SKIP = /카페|간식|제과|베이커리|디저트|아이스크림/;   // 식사하는 식당이 아닌 것
  function dongOf(addr) {
    var parts = String(addr || "").split(/\s+/);
    for (var i = parts.length - 1; i >= 0; i--) if (/(동|읍|면|가|리)$/.test(parts[i]) && !/^\d/.test(parts[i])) return parts[i];
    return parts[2] || parts[1] || "";
  }

  function centerNow() {
    if (s.mode === "place") {
      if (s.place) return Promise.resolve(s.place);
      return Promise.reject(new Error("아래 '내 조건'에서 동네를 정해 주세요."));
    }
    return new Promise(function (ok, no) {
      var fallback = function () { DEMO ? ok({ name: "내 위치", lat: 37.4842, lng: 126.9297 }) : no(new Error("위치 권한을 허용하거나, 동네를 정해 주세요.")); };
      if (!navigator.geolocation) return fallback();
      navigator.geolocation.getCurrentPosition(function (p) { ok({ name: "내 위치", lat: p.coords.latitude, lng: p.coords.longitude }); },
        fallback, { enableHighAccuracy: true, timeout: 10000, maximumAge: 120000 });
    });
  }

  function fetchNearby(c) {
    if (DEMO) {
      return Promise.resolve((window.RESTAURANTS || []).map(function (r, i) {
        return { name: r.name, type: r.type, menu: r.menu, dist: r.walk * 67, walk: r.walk, price: r.price,
                 area: s.mode === "place" && s.place ? s.place.name : r.area, tip: r.tip, map: "",
                 hot: i % 3 === 0 ? i / 3 + 1 : 0,   // 체험 모드: 예시로 몇 곳을 '맛집'으로
                 park: i % 4 === 3 ? { count: 0 } : { count: 1 + i % 3, name: "예시 " + ["공영", "민영", "타워"][i % 3] + "주차장", dist: 40 + (i * 37) % 260, map: "" } };
      }).filter(function (r) { return r.dist <= s.radius + 80 && (r.type === "술집") === s.bar; }));
    }
    var hotRank = {};   // 카카오맵에서 '맛집'으로 찾았을 때의 순위 (리뷰·인기 많은 곳이 위에 나와요)
    return kakao().then(function (k) {
      var ps = new k.maps.services.Places(), rank = 0;
      var hot = new Promise(function (ok) {
        (function page(n) {
          ps.keywordSearch(s.bar ? "술집 맛집" : "맛집", function (data, st, pg) {
            if (st === k.maps.services.Status.OK) {
              data.forEach(function (p) { if (!hotRank[p.id]) hotRank[p.id] = ++rank; });
              if (pg.hasNextPage && n < (s.bar ? 1 : 3)) return page(n + 1);   // 술집은 거의 다 걸려서 상위 15곳만
            }
            ok();
          }, { location: new k.maps.LatLng(c.lat, c.lng), radius: s.radius, page: n, category_group_code: "FD6", sort: k.maps.services.SortBy.ACCURACY });
        })(1);
      });
      return hot.then(function () { return k; });
    }).then(function (k) {
      var ps = new k.maps.services.Places(), all = [];
      return new Promise(function (ok, no) {
        (function page(n) {
          var done = function (data, st, pg) {
            if (st === k.maps.services.Status.OK) { all = all.concat(data); if (pg.hasNextPage && n < 3) return page(n + 1); return ok(all); }
            if (st === k.maps.services.Status.ZERO_RESULT) return ok(all);
            no(new Error(noun() + "을 찾지 못했어요. 잠시 뒤 다시 해 주세요."));
          }, opt = { location: new k.maps.LatLng(c.lat, c.lng), radius: s.radius, page: n, sort: k.maps.services.SortBy.DISTANCE };
          if (s.bar) ps.keywordSearch("술집", done, Object.assign(opt, { category_group_code: "FD6" }));   // 술집만 가까운 순으로
          else ps.categorySearch("FD6", done, opt);
        })(1);
      });
    }).then(function (list) {
      return list.filter(function (p) { var c = p.category_name || ""; return !SKIP.test(c) && /> 술집/.test(c) === s.bar; }).map(function (p) {
        var cat = p.category_name || "", seg = cat.split(">"), menu = seg[seg.length - 1].trim(), d = +p.distance || 0;
        var type = typeOf(cat);
        return { name: p.place_name, type: type, menu: menu === "음식점" || menu === type ? "" : menu,
                 dist: d, walk: Math.max(1, Math.round(d / 67)), area: dongOf(p.address_name),
                 tip: p.road_address_name || p.address_name || "", phone: p.phone, map: p.place_url, hot: hotRank[p.id] || 0,
                 lat: +p.y, lng: +p.x };
      });
    }).then(function (list) {
      return fetchParking(c).then(function (lots) {
        list.forEach(function (r) { r.park = parkNear(r, lots); });
        return list;
      }, function () { return list; });   // 주차장 검색이 안 돼도 식당은 그대로
    });
  }

  /* ---------- 주차 ---------- */
  // 카카오는 식당 자체 주차 여부를 주지 않아서: 근처 주차장(공영·민영) + 내가 "주차 돼요"로 표시한 곳
  var PARK_NEAR = 300, PARK_OK = 250;   // 300m 안의 주차장을 보여 주고, 250m 안에 있으면 '주차 가능'으로 쳐요
  function fetchParking(c) {
    return kakao().then(function (k) {
      var ps = new k.maps.services.Places(), all = [];
      return new Promise(function (ok) {
        (function page(n) {
          ps.categorySearch("PK6", function (data, st, pg) {
            if (st === k.maps.services.Status.OK) { all = all.concat(data); if (pg.hasNextPage && n < 3) return page(n + 1); }
            ok(all);
          }, { location: new k.maps.LatLng(c.lat, c.lng), radius: Math.min(20000, s.radius + PARK_NEAR), page: n, sort: k.maps.services.SortBy.DISTANCE });
        })(1);
      });
    });
  }
  function meters(a, b) {
    var R = 6371000, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function parkNear(r, lots) {
    var near = lots.map(function (p) { return { name: p.place_name, map: p.place_url, dist: Math.round(meters(r, { lat: +p.y, lng: +p.x })) }; })
      .filter(function (p) { return p.dist <= PARK_NEAR; }).sort(function (a, b) { return a.dist - b.dist; });
    return near.length ? { count: near.length, name: near[0].name, dist: near[0].dist, map: near[0].map } : { count: 0 };
  }
  var myParking = store.get("parking", {});   // { 식당키: true } — 내가 "주차 돼요"로 표시한 곳
  function parkMine(r) { return !!myParking[priceKey(r)]; }
  function parkOk(r) { return parkMine(r) || !!(r.park && r.park.count && r.park.dist <= PARK_OK); }

  var places = [], loadState = "idle", loadKey = "", loadErr = "", loading = null;
  function ensurePlaces() {
    return centerNow().then(function (c) {
      var key = c.lat.toFixed(4) + "," + c.lng.toFixed(4) + "," + s.radius + "," + s.bar;
      if (key === loadKey && loadState === "ok") return places;
      if (key === loadKey && loading) return loading;
      loadKey = key; loadState = "loading"; renderMatch();
      loading = fetchNearby(c).then(function (list) {
        places = list; loadState = "ok"; loading = null; renderMatch(); renderBalls(); return list;
      }, function (e) { loadState = "error"; loadErr = e.message; loading = null; renderMatch(); throw e; });
      return loading;
    });
  }
  function refresh() {   // 조건이 바뀌면 다시 찾기
    loadKey = ""; loadState = "idle";
    if (s.mode === "place" && !s.place) { renderMatch(); return; }
    if (s.mode === "here" && !askedHere) { renderMatch(); return; }   // 위치 권한은 돌릴 때 물어봐요
    ensurePlaces().catch(function () {});
  }
  var askedHere = false;

  /* ---------- 가격 ---------- */
  // 카카오에는 가격이 없어서: 내가 적어 둔 가격 → 없으면 음식 종류로 어림
  var TIER = { 1: "~9천원", 2: "9천~1.3만원", 3: "1.3만원~" };
  var CHEAP = /분식|김밥|떡볶이|국수|칼국수|라면|우동|도시락|샌드위치|토스트|햄버거|버거|패스트푸드|국밥|순대|해장국|만두|죽|덮밥|짜장|백반|기사식당|푸드코트|쌀국수|감자탕/;
  var PRICEY = /육류|고기|삼겹살|소고기|한우|갈비|한정식|초밥|참치|횟집|생선회|스테이크|이탈리안|프랑스|오마카세|해산물|장어|뷔페|샤브샤브|양꼬치|곱창|막창|대게|복어|코스/;
  var myPrices = store.get("prices", {});   // { 식당키: { menu, price } }
  function priceKey(r) { return r.map || r.name + "|" + (r.area || ""); }
  function knownPrice(r) {
    var m = myPrices[priceKey(r)];
    if (m && m.price) return { menu: m.menu, price: m.price, mine: true };
    if (r.price) return { menu: r.menu, price: r.price, mine: false };
    return null;
  }
  function estTier(r) {
    var t = (r.menu || "") + " " + r.name + " " + r.type;
    if (CHEAP.test(t)) return 1;
    if (PRICEY.test(t)) return 3;
    return 2;
  }
  function tierOf(r) { var k = knownPrice(r); return k ? (k.price < 9000 ? 1 : k.price <= 13000 ? 2 : 3) : estTier(r); }
  function won(n) { return Number(n).toLocaleString("ko-KR") + "원"; }
  function priceLine(r) { var k = knownPrice(r); return k ? won(k.price) : TIER[estTier(r)] + "(어림)"; }

  // 맛집 위주: 카카오맵 '맛집' 검색 상위 10곳은 6배, 그 밖의 맛집 검색 결과는 3배 잘 나와요
  function weightOf(r) { return !r.hot ? 1 : r.hot <= 10 ? 6 : 3; }
  function weightedPick(list) {
    var sum = 0; list.forEach(function (r) { sum += weightOf(r); });
    var x = Math.random() * sum;
    for (var i = 0; i < list.length; i++) { x -= weightOf(list[i]); if (x < 0) return list[i]; }
    return list[list.length - 1];
  }

  function noun() { return s.bar ? "술집" : "식당"; }
  function matches() {
    return places.filter(function (r) {
      if (s.car && !parkOk(r)) return false;   // 차 가져가요: 주차 되는 곳만
      return (s.bar || !s.types.length || s.types.indexOf(r.type) >= 0) && (!s.price || tierOf(r) === s.price);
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
    var empty = loadState === "ok" && !matches().length, box = $("balls");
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
  function seg(id, val) { Array.prototype.forEach.call($(id).children, function (b) { b.classList.toggle("on", String(val) === b.dataset.v); }); }
  function whereText() { return s.mode === "here" ? "지금 내 위치" : s.place ? s.place.name : ""; }
  function renderMatch() {
    var m = $("match"), where = whereText(), n = matches().length, total = places.length;
    if (s.mode === "place" && !s.place) m.innerHTML = "어느 동네에서 드세요? 위에서 동네를 찾아 골라 주세요.";
    else if (loadState === "loading") m.innerHTML = esc(where) + " 근처 " + noun() + " 찾는 중…";
    else if (loadState === "error") m.innerHTML = esc(loadErr);
    else if (loadState === "ok") m.innerHTML = n ? esc(where) + " 근처 " + RADII[s.radius] + " 거리 " + noun() + " <b>" + n + "곳</b>" + (n < total ? " (전체 " + total + "곳)" : "") +
        (function () { var h = matches().filter(function (r) { return r.hot; }).length; return h ? " · 🔥맛집 " + h + "곳" : ""; })()
        + (s.car ? " · 🅿️ 주차 되는 곳만" : "")
      : total ? "조건에 맞는 " + noun() + "이 없어요. " + (s.car ? "근처에 주차장이 있는 곳이 없어요. 거리를 늘리거나 '걸어가요'로 바꿔 보세요." : "가격대나 종류를 넓혀 보세요.") : "근처에 " + noun() + "이 없어요. 걸어갈 거리를 늘려 보세요.";
    else m.innerHTML = "손잡이를 돌리면 지금 위치 근처에서 찾아요.";
  }
  function renderPlace() {
    $("placeBox").hidden = s.mode !== "place";
    $("placeNow").innerHTML = s.place ? "🏘️ " + esc(s.place.name) + (s.place.sub ? "<small>" + esc(s.place.sub) + "</small>" : "") : "아직 정한 동네가 없어요";
  }
  function renderAll() {
    seg("segMode", s.mode); seg("segRadius", s.radius); seg("segPrice", s.price); seg("segPick", s.pick); seg("segBar", s.bar ? 1 : 0); seg("segCar", s.car ? 1 : 0); renderPlace();
    chips("chipsType", TYPES, s.types, true); $("typeBox").hidden = s.bar;
    renderMatch(); renderBalls();
  }
  function doPlaceSearch() {
    var text = $("placeQuery").value.trim(); if (!text) return;
    $("placeResults").innerHTML = "<li><small>찾는 중…</small></li>";
    searchPlaceName(text).then(function (list) {
      $("placeResults").innerHTML = list.length ? list.map(function (p, i) {
        return '<li><button data-i="' + i + '">' + esc(p.name) + "<small>" + esc(p.sub || "") + "</small></button></li>";
      }).join("") : "<li><small>찾지 못했어요. 다른 이름으로 찾아보세요.</small></li>";
      $("placeResults").onclick = function (e) {
        var b = e.target.closest("button"); if (!b) return;
        s.place = list[+b.dataset.i]; s.mode = "place"; save();
        $("placeResults").innerHTML = ""; $("placeQuery").value = "";
        renderAll(); refresh(); toast(s.place.name + " 근처에서 찾을게요");
      };
    }).catch(function (e) { $("placeResults").innerHTML = ""; toast(e.message); });
  }
  function makeLink() {
    var u = new URL(location.href.split(/[?#]/)[0]);
    u.searchParams.set("tag", "1");
    if (s.mode === "place" && s.place) {
      u.searchParams.set("place", s.place.name);
      u.searchParams.set("lat", s.place.lat.toFixed(5)); u.searchParams.set("lng", s.place.lng.toFixed(5));
    }
    u.searchParams.set("r", s.radius);
    if (s.bar) u.searchParams.set("bar", "1");
    if (s.car) u.searchParams.set("car", "1");
    var t = u.toString(), out = $("linkOut");
    out.hidden = false;
    out.textContent = t + "  (" + new TextEncoder().encode(t).length + "바이트" + (s.mode === "here" ? " · 지금 위치 모드라 동네는 안 들어가요" : "") + ")";
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast("키링 주소를 복사했어요"); }, function () {});
  }

  /* ---------- 돌리기 ---------- */
  var recent = [];   // 이번에 연 동안 최근 뽑힌 식당 5곳 (다시 뽑기에서 덜 겹치게)
  var last = null, busy = false, turns = 0, timers = [];
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function lock(on) { busy = on; ["btnTurn", "rAgain"].forEach(function (id) { $(id).disabled = on; }); }

  var snd = window.LunchSound || { turn: function () {}, thud: function () {}, wiggle: function () {}, fanfare: function () {}, heart: function () {} };

  function turn(fromSaved) {
    if (busy) return;
    if (fromSaved !== true && loadState !== "ok") {   // 아직 근처 식당을 안 찾았으면 먼저 찾기
      askedHere = true;
      var bt = $("btnTurn"), label = bt.textContent;
      bt.textContent = "근처 " + noun() + " 찾는 중…"; lock(true);
      ensurePlaces().then(function () { bt.textContent = label; lock(false); turn(); },
        function (e) { bt.textContent = label; lock(false); toast(e.message); document.querySelector(".panel").scrollIntoView({ behavior: "smooth" }); });
      return;
    }
    var pool = fromSaved === true ? saved.slice() : matches();
    if (!pool.length) { toast(fromSaved === true ? "찜한 맛집이 없어요" : "통이 비었어요. 조건을 넓혀 보세요"); return; }
    var cand = pool;
    if (fromSaved !== true) {   // 다시 뽑기: 찜한 곳과 최근에 나온 곳은 빼고 (다 빠지면 그대로)
      var fresh = pool.filter(function (r) { return !isSaved(r) && recent.indexOf(r.name) < 0; });
      if (!fresh.length) fresh = pool.filter(function (r) { return !isSaved(r) && (!last || r.name !== last.name); });
      if (fresh.length) cand = fresh;
    }
    if (cand.length > 1) cand = cand.filter(function (r) { return !last || r.name !== last.name; });
    var choice = fromSaved === true || s.pick === "even" ? cand[Math.floor(Math.random() * cand.length)] : weightedPick(cand);
    if (fromSaved !== true) { recent.push(choice.name); if (recent.length > 5) recent.shift(); }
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
    $("rType").textContent = r.type; $("rType").style.background = COLOR[r.type] || COLOR["기타"];
    $("rName").textContent = r.name; $("rMenu").textContent = r.menu || "";
    $("rHot").hidden = !r.hot;
    $("rHot").textContent = r.hot && r.hot <= 10 ? "🔥 카카오맵 맛집 검색 " + r.hot + "위" : "🔥 카카오맵 맛집 검색에 나오는 곳";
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
  function mapUrl(r) { return r.map || "https://map.kakao.com/?q=" + encodeURIComponent((r.area || "") + " " + r.name); }
  function distText(m) { return m >= 1000 ? (m / 1000).toFixed(1) + "km" : Math.round(m) + "m"; }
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
          esc([priceLine(r), parkOk(r) ? "🅿️" : "", r.type, r.area, "도보 " + r.walk + "분"].filter(Boolean).join(" · ")) + "</small></span>" +
          '<a href="' + esc(mapUrl(r)) + '" target="_blank" rel="noopener">지도</a><button data-i="' + i + '" aria-label="찜 지우기">✕</button></li>'
        : '<li class="empty">♡ 뽑은 뒤 찜하기를 누르면 여기에 담겨요</li>';
    }
    $("savedList").innerHTML = html;
    $("savedCount").textContent = saved.length + "/" + MAX_SAVED;
    $("btnPickSaved").hidden = saved.length < 2;
  }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function renderPrice(r) {
    var k = knownPrice(r);
    if (k) {
      $("rPrice").textContent = (k.menu ? k.menu + " " : "") + won(k.price);
      $("rPriceNote").textContent = k.mine ? "내가 적어 둔 가격" : "예시 가격";
      $("rPriceEdit").textContent = "✏️ 고치기";
    } else {
      $("rPrice").textContent = TIER[estTier(r)];
      $("rPriceNote").textContent = "음식 종류로 어림한 가격이에요";
      $("rPriceEdit").textContent = "✏️ 가격 적기";
    }
    $("priceForm").hidden = true;
  }
  function openPriceForm() {
    if (!last) return;
    var k = knownPrice(last), f = $("priceForm");
    f.hidden = !f.hidden;
    if (!f.hidden) {
      $("pfMenu").value = k && k.menu ? k.menu : (last.menu || "");
      $("pfPrice").value = k ? k.price : "";
      $("pfPrice").focus();
    }
  }
  function savePrice(e) {
    e.preventDefault();
    if (!last) return;
    var price = Math.round(+$("pfPrice").value || 0), key = priceKey(last);
    if (price && (price < 1000 || price > 200000)) return toast("가격을 다시 확인해 주세요");
    if (price) myPrices[key] = { menu: $("pfMenu").value.trim().slice(0, 20), price: price };
    else delete myPrices[key];
    store.set("prices", myPrices);
    renderPrice(last); renderSaved(); renderMatch();
    toast(price ? "가격을 적어 뒀어요. 다음에도 보여요" : "적어 둔 가격을 지웠어요");
  }

  function fitName() {   // 긴 식당 이름은 글씨를 줄여 한 화면에 다 보이게
    var el = $("rName"); el.style.fontSize = "";
    var size = parseFloat(getComputedStyle(el).fontSize), lines = function () { return Math.round(el.scrollHeight / (size * 1.1)); };
    while (size > 22 && (el.scrollWidth > el.clientWidth + 1 || lines() > 2)) { size -= 2; el.style.fontSize = size + "px"; }
  }

  function renderPark(r) {
    var p = r.park, mine = parkMine(r), link = $("rParkLink");
    if (p && p.count) {
      $("rPark").textContent = mine ? "🅿️ 주차 돼요 (내가 표시)" : "🅿️ 근처 주차장 " + p.count + "곳";
      link.textContent = "가장 가까운 곳: " + p.name + " " + distText(p.dist);
      link.href = p.map || "https://map.kakao.com/?q=" + encodeURIComponent(p.name);
      link.hidden = false; $("rParkNote").hidden = true;
    } else {
      $("rPark").textContent = mine ? "🅿️ 주차 돼요 (내가 표시)" : p ? "🅿️ " + PARK_NEAR + "m 안에 주차장이 없어요" : "🅿️ 주차 정보 없음";
      $("rParkNote").textContent = mine ? "다음에도 이 폰에서 주차 가능으로 보여요" : "식당 자체 주차는 지도·리뷰에서 확인해 주세요";
      link.hidden = true; $("rParkNote").hidden = false;
    }
    var b = $("rParkMine"); b.classList.toggle("on", mine); b.textContent = mine ? "✅ 표시함" : "🚗 주차 돼요";
  }
  function toggleParkMine() {
    if (!last) return;
    var key = priceKey(last);
    if (myParking[key]) delete myParking[key]; else myParking[key] = true;
    store.set("parking", myParking); renderPark(last); renderSaved(); renderMatch();
    toast(myParking[key] ? "주차 돼요로 표시했어요. 다음에도 보여요" : "주차 표시를 지웠어요");
  }

  function show(r) {
    setTimeout(renderHeart, 0);
    requestAnimationFrame(fitName);
    renderPrice(r); renderPark(r);
    $("rWalk").textContent = r.walk + "분";
    $("rDist").textContent = distText(r.dist || r.walk * 67);
    $("rArea").textContent = r.area || "-";
    $("rTip").textContent = r.tip || "";
    $("rMap").href = mapUrl(r);
  }

  var tt;
  function toast(msg) { var e = $("toast"); e.textContent = msg; e.classList.add("show"); clearTimeout(tt); tt = setTimeout(function () { e.classList.remove("show"); }, 2000); }

  /* ---------- 시작 ---------- */
  var d = new Date();
  $("today").textContent = (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + "일월화수목금토"[d.getDay()] + "요일 · 손잡이를 돌려 보세요";
  $("demoBar").hidden = !DEMO;
  $("segMode").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    s.mode = b.dataset.v; save(); renderAll();
    if (s.mode === "here") askedHere = true;
    refresh();
    if (s.mode === "place" && !s.place) $("placeQuery").focus();
  });
  $("segPick").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    s.pick = b.dataset.v; save(); renderAll();
  });
  $("segPrice").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    s.price = +b.dataset.v; save(); renderAll();
  });
  $("rPriceEdit").addEventListener("click", openPriceForm);
  $("priceForm").addEventListener("submit", savePrice);
  $("segRadius").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    s.radius = +b.dataset.v; save(); renderAll(); refresh();
  });
  $("segCar").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    s.car = b.dataset.v === "1"; save(); renderAll();
  });
  $("rParkMine").addEventListener("click", toggleParkMine);
  $("segBar").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    s.bar = b.dataset.v === "1"; save(); renderAll(); refresh();
  });
  $("chipsType").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    toggle(s.types, b.dataset.v); save(); renderAll();
  });
  $("btnPlaceSearch").addEventListener("click", doPlaceSearch);
  $("placeQuery").addEventListener("keydown", function (e) { if (e.key === "Enter") doPlaceSearch(); });
  $("btnLink").addEventListener("click", makeLink);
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
  // 키링 주소에 동네 이름만 있으면 처음 한 번 좌표를 찾아 저장
  var start = urlPlace ? searchPlaceName(urlPlace).then(function (list) {
    if (list[0]) { s.place = { name: urlPlace, sub: list[0].sub, lat: list[0].lat, lng: list[0].lng }; save(); renderAll(); }
  }).catch(function () {}) : Promise.resolve();
  if (store.get("cond2", null) === null) save();
  start.then(function () {
    if (q.get("tag")) setTimeout(turn, 400);
    else refresh();
  });
})();
