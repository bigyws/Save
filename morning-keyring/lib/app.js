// 직장인 아침저녁 명언카드 — 화면과 동작 (모든 버전이 함께 씁니다)
// 버전별 설정은 각 폴더 index.html 의 window.KEYRING 에 있습니다.
//   id      : 이 버전의 이름 (기록이 서로 섞이지 않게)
//   company : 회사 이름 (회사 버전)
//   logo    : 회사 로고 그림 파일 (회사 버전)
//   color   : 대표 색 (회사 버전)
//   cheer   : 인사 아래 한 줄 (회사 버전)
//   quotes  : 회사 명언·대표 인사 [{ id: 901, t: "…", a: "…", s: "city", pm: false }]
//             오전 것은 월요일 아침, pm: true 인 것은 금요일 퇴근길에 먼저 나옵니다.
(function () {
  const C = window.KEYRING || {};
  const PM_HOUR = 15; // 오후 3시부터 저녁 카드
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const WD_EN = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const KEY = "mk:" + (C.id || "main") + ":";
  const store = {
    get(k, d) { try { const v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} },
  };

  // ---- 명언 모음 ----
  const extra = (C.quotes || []).map((q) => Object.assign({ s: "city" }, q, { co: true }));
  const ALL = window.QUOTES.concat(extra);
  const byId = (id) => ALL.find((q) => q.id === +id);
  const POOL = { am: ALL.filter((q) => !q.pm), pm: ALL.filter((q) => q.pm) };
  const CO = { am: extra.filter((q) => !q.pm), pm: extra.filter((q) => q.pm) };

  // ---- 화면 만들기 ----
  const fonts = document.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@700&family=Nanum+Pen+Script&family=Noto+Sans+KR:wght@400;500;700;800&display=swap";
  document.head.appendChild(fonts);
  if (C.color) document.documentElement.style.setProperty("--accent", C.color);
  if (C.company) { document.body.classList.add("co"); document.title = `${C.company} · 직장인 아침저녁 명언카드`; }

  const sunIcon = `<i><svg width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="14" r="5.5" fill="#FFF4E0"/><path d="M3 19h18M12 3v3M4.6 6.6l2 2M19.4 6.6l-2 2" stroke="#FFF4E0" stroke-width="2.4" stroke-linecap="round"/></svg></i>`;
  const brand = C.company
    ? `${C.logo ? `<img src="${esc(C.logo)}" alt="">` : sunIcon}<span class="nm">${esc(C.company)}</span><small>아침저녁 명언카드</small>`
    : `${sunIcon}<span class="nm">직장인 아침저녁 명언카드</span>`;

  document.body.insertAdjacentHTML("afterbegin", `
<div class="wrap">
  <header class="top">
    <div class="brand" id="brand">${brand}</div>
    <button class="icon-btn" id="openSaved" aria-label="보관함">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5b4638" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
      <span class="badge" id="savedCount"></span>
    </button>
  </header>
  <section class="hello">
    <div class="date" id="date"></div>
    <h1 id="greet"></h1>
    <div class="cheer" id="cheer"></div>
  </section>
  <div class="week" id="week"></div>
  <div class="slots" id="slots"></div>
  <div class="notice" id="notice"></div>
  <div class="stage">
    <div class="flip" id="flip">
      <div class="face front" id="front"></div>
      <div class="face back" id="back"></div>
    </div>
    <div class="burst" id="burst"></div>
  </div>
  <nav class="actions" id="actions">
    <button class="act" id="btnSpeak"><span class="c">
      <svg class="spk" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" stroke="none"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>
      <span class="eq"><span></span><span></span><span></span><span></span></span></span><span id="speakLabel">읽어주기</span></button>
    <button class="act primary" id="btnShare"><span class="c">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg></span>공유하기</button>
    <button class="act" id="btnSave"><span class="c">
      <svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></span><span id="saveLabel">간직하기</span></button>
  </nav>
  <p class="foot" id="foot"></p>
</div>
<div class="dim" id="dim"></div>
<section class="sheet" id="shareSheet" aria-label="공유하기">
  <div class="grab"></div>
  <h2>응원을 나눠요</h2>
  <p class="s">지친 동료, 친구, 가족에게 오늘의 한마디를 보내 보세요.</p>
  <div class="opts">
    <button class="opt" id="shImage"><i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg></i><span>카드 그림으로 보내기<small>카카오톡·문자 등으로 카드 이미지를 보내요</small></span></button>
    <button class="opt" id="shLink"><i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg></i><span>링크로 보내기<small>받은 사람도 같은 카드를 열어 볼 수 있어요</small></span></button>
    <button class="opt" id="shSave"><i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg></i><span>사진으로 저장<small>배경화면이나 앨범에 두고 다시 봐요</small></span></button>
  </div>
</section>
<section class="sheet" id="savedSheet" aria-label="보관함">
  <div class="grab"></div>
  <h2>간직한 한마디</h2>
  <p class="s">힘이 필요할 때 다시 꺼내 보세요.</p>
  <div class="list" id="savedList"></div>
  <div class="voice-row"><span>읽는 속도</span><input type="range" id="rate" min="0.7" max="1.3" step="0.05"><span id="rateVal"></span></div>
</section>
<section class="sheet" id="testSheet" aria-label="시험 모드">
  <div class="grab"></div>
  <h2>시험 모드</h2>
  <p class="s">키링 없이 동작을 확인하는 곳이에요. (로고를 빠르게 5번 누르면 열려요)</p>
  <div class="opts">
    <button class="opt" id="tTag"><i>📱</i><span>키링을 댄 것처럼 하기<small>지금 시간대의 카드를 받아요</small></span></button>
  </div>
  <div class="lbl">시간 바꿔 보기</div>
  <div class="seg" id="tTime"><button data-h="">지금</button><button data-h="9">오전 9시</button><button data-h="17">오후 5시</button></div>
  <div class="lbl">기록</div>
  <div class="opts">
    <button class="opt" id="tReset"><i>↺</i><span>오늘 받은 카드 지우기<small>선물 메시지도 처음처럼 다시 보여요</small></span></button>
  </div>
</section>
<div class="toast" id="toast"></div>`);

  // ---- 주소에서 읽기 ----
  const params = new URLSearchParams(location.search);
  const fromTag = params.has("tag");
  const sharedQ = params.get("q") && byId(params.get("q"));
  const giftRaw = params.get("gift");
  const gift = (() => {
    if (!giftRaw) return null;
    try {
      const b = atob(giftRaw.replace(/-/g, "+").replace(/_/g, "/"));
      const parts = new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0))).split("\n");
      return { to: parts[0] || "", from: parts[1] || "", msg: parts.slice(2).join("\n") };
    } catch (e) { return null; }
  })();
  // 받은 사람이 링크로 다시 열 때도 선물이 보이도록 기억해 둡니다
  if (gift) store.set("gift", giftRaw);
  const myGift = gift || (() => { const r = store.get("gift", null); if (!r) return null; try { const b = atob(r.replace(/-/g, "+").replace(/_/g, "/")); const p = new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0))).split("\n"); return { to: p[0], from: p[1], msg: p.slice(2).join("\n") }; } catch (e) { return null; } })();
  if (fromTag || giftRaw) history.replaceState(null, "", location.pathname + (sharedQ ? `?q=${sharedQ.id}` : ""));

  // ---- 시간 ----
  let testHour = null;
  function clock() { const d = new Date(); if (testHour != null) d.setHours(testHour, 0, 0, 0); return d; }
  const slotOf = (d) => (d.getHours() >= PM_HOUR ? "pm" : "am");
  let now = clock(), today = iso(now), slot = slotOf(now);

  // ---- 오늘의 카드: 해마다 섞은 순서대로, 오전·오후 각각 하루 한 장 ----
  function seeded(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function quoteFor(s, d) {
    const day0 = new Date(d.getFullYear(), 0, 1);
    const day = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - day0) / 86400000);
    const week = Math.floor(day / 7);
    if (s === "am" && d.getDay() === 1 && CO.am.length) return CO.am[week % CO.am.length];
    if (s === "pm" && d.getDay() === 5 && CO.pm.length) return CO.pm[week % CO.pm.length];
    const rnd = seeded(d.getFullYear() * 31 + (s === "pm" ? 977 : 7));
    const order = POOL[s].slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return order[day % order.length];
  }

  // ---- 받은 기록 ----
  let got = store.get("got", {});
  if (got.date !== today) got = { date: today, am: false, pm: false };
  let stamps = store.get("stamps", {});
  function receive(s) {
    got[s] = true; store.set("got", got);
    stamps[today] = Object.assign(stamps[today] || {}, { [s]: 1 });
    const keys = Object.keys(stamps).sort(); while (keys.length > 120) delete stamps[keys.shift()];
    store.set("stamps", stamps);
    drawWeek();
  }

  // ---- 인사 ----
  const MSG = {
    am: ["쉬는 날도 <em>충분히 소중해요</em>", "한 주의 시작,<br><em>시작이 반</em>이에요", "어제보다 조금 더<br><em>가볍게</em> 가 봐요", "벌써 한 주의 절반,<br><em>잘하고 있어요</em>", "조금만 더!<br><em>주말이 보여요</em>", "오늘만 힘내면<br><em>주말</em>이에요", "토요일,<br><em>나를 위한 하루</em>예요"],
    pm: ["주말 저녁,<br><em>편안하게</em> 보내요", "월요일을 <em>해냈어요!</em><br>정말 수고했어요", "오늘도 무사히,<br><em>수고 많았어요</em>", "한 주의 절반을 넘겼어요.<br><em>잘 버텼어요</em>", "내일만 지나면<br><em>주말</em>이에요", "한 주 동안 고생했어요.<br><em>즐거운 주말!</em>", "주말 저녁,<br><em>푹 쉬어요</em>"],
  };
  function drawHello() {
    const h = now.getHours();
    const hi = h < 11 ? "좋은 아침이에요 ☀" : h < PM_HOUR ? "오늘도 힘내요" : h < 18 ? "퇴근이 다가와요 🌇" : "오늘 하루 고생했어요 🌙";
    $("date").textContent = `${now.getMonth() + 1}월 ${now.getDate()}일 ${WD[now.getDay()]}요일 · ${hi}`;
    $("greet").innerHTML = MSG[slot][now.getDay()];
    document.body.classList.toggle("pm", slot === "pm");
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = slot === "pm" ? "#F4EFF8" : "#FFF6EC";
    const cheer = C.cheer || (myGift && myGift.from ? `🎁 ${myGift.from}님이 선물한 직장인 아침저녁 명언카드` : "");
    if (cheer) { $("cheer").innerHTML = (C.cheer && C.logo ? `<img src="${esc(C.logo)}" alt="">` : "") + esc(cheer); $("cheer").classList.add("show"); }
  }

  // ---- 이번 주 도장 ----
  function drawWeek() {
    const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    let html = "", cnt = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon); d.setDate(mon.getDate() + i);
      const st = stamps[iso(d)] || {}; const n = (st.am ? 1 : 0) + (st.pm ? 1 : 0); cnt += n;
      const mark = st.am && st.pm ? "★" : st.am ? "☀" : st.pm ? "🌙" : WD[d.getDay()];
      html += `<span class="d${n ? " on" : ""}${iso(d) === today ? " today" : ""}${i > 4 ? " off" : ""}">${mark}</span>`;
    }
    $("week").innerHTML = `<div class="days">${html}</div><div class="txt">이번 주<br>받은 카드 <b>${cnt}장</b></div>`;
  }

  // ---- 오전 / 저녁 카드 고르기 ----
  let view = null; // { kind: "slot"|"gift"|"shared"|"saved", slot }
  function left() {
    const t = new Date(now); t.setHours(PM_HOUR, 0, 0, 0);
    const m = Math.max(1, Math.ceil((t - now) / 60000));
    return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분 후` : `${m}분 후`;
  }
  function slotState(s) {
    if (got[s]) return { cls: "got", sub: "받았어요 ✓" };
    if (s === "pm" && slot === "am") return { cls: "wait", sub: "오후 3시에 열려요" };
    if (s === "am" && slot === "pm") return { cls: "past", sub: "오늘은 지나갔어요" };
    return { cls: "lock", sub: "키링을 대 주세요" };
  }
  function drawSlots() {
    const a = slotState("am"), p = slotState("pm");
    const act = (s) => (view && view.kind === "slot" && view.slot === s ? " active" : "");
    $("slots").className = "slots" + (myGift ? " g3" : "");
    $("slots").innerHTML =
      `<button class="slot ${a.cls}${act("am")}" data-s="am"><span class="ic">☀</span><span class="tx"><b>아침 카드</b><small>${a.sub}</small></span></button>` +
      `<button class="slot ${p.cls}${act("pm")}" data-s="pm"><span class="ic">🌇</span><span class="tx"><b>저녁 카드</b><small>${p.sub}</small></span></button>` +
      (myGift ? `<button class="slot giftbtn${view && view.kind === "gift" ? " active" : ""}" data-s="gift" aria-label="선물 메시지"><span class="ic">🎁</span></button>` : "");
  }
  $("slots").addEventListener("click", (e) => {
    const b = e.target.closest(".slot"); if (!b) return;
    stopSpeak();
    if (b.dataset.s === "gift") return showGift(false);
    showSlot(b.dataset.s, false);
  });

  // ---- 카드 그리기 ----
  let current = null, label = null, pngCache = null, canReveal = false;
  const flip = $("flip");
  function sizeClass(t) { const n = t.length; return n <= 14 ? "s1" : n <= 30 ? "s2" : n <= 46 ? "s3" : "s4"; }
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  function chipText(s) {
    if (label) return label;
    return `${s === "pm" ? "EVENING" : "MORNING"} · ${pad(now.getMonth() + 1)}.${pad(now.getDate())} ${WD_EN[now.getDay()]}`;
  }
  const markName = C.company || "직장인 아침저녁 명언카드";
  function renderQuote(q, s) {
    current = q; pngCache = null;
    const [panel, ink] = CardArt.panel(q.s);
    $("front").innerHTML = CardArt.art(q.s) +
      `<div class="scrim" style="background:linear-gradient(to bottom,${hexA(panel, 0)} 30%,${hexA(panel, 0.82)} 55%,${hexA(panel, 0.96)} 75%)"></div>
       <span class="mark">${C.company && C.logo ? `<img src="${esc(C.logo)}" alt="">` : ""}<span>${esc(markName)}</span></span>
       <div class="content" style="color:${ink}">
         <span class="chip" style="background:${hexA(ink, 0.08)};color:${ink}">${esc(chipText(s))}</span>
         <p class="quote ${sizeClass(q.t)}">${esc(q.t)}</p>
         <cite class="cite">— ${esc(q.a)}</cite>
       </div>`;
    updateSave();
    $("actions").classList.remove("off");
  }
  function setBack(kind, s, title, sub, extra) {
    const b = $("back");
    b.className = "face back " + (kind === "gift" ? "gift" : s) + (kind === "lock" ? " lock" : "");
    const icon = kind === "gift" ? `<div class="bow">🎁</div>` : `<div class="ring"><div class="sun"></div></div>`;
    b.innerHTML = `${icon}<b>${title}</b><span>${sub}</span>${extra || ""}`;
  }
  function showBack(instant) {
    if (instant) { flip.style.transition = "none"; flip.classList.add("back-up"); flip.offsetWidth; flip.style.transition = ""; }
    else flip.classList.add("back-up");
  }
  function burst() {
    const colors = ["#FF8A5B", "#FFC36B", "#F2668B", "#8EC3E8", "#A8D69A", "#FFFFFF", "#B7A6E0"];
    let s = "";
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2, dist = 120 + Math.random() * 110;
      s += `<i style="background:${colors[i % colors.length]};--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist}px;--r:${Math.random() * 540}deg;animation-delay:${Math.random() * 0.12}s;${i % 3 ? "border-radius:50%" : ""}"></i>`;
    }
    $("burst").innerHTML = s;
    setTimeout(() => ($("burst").innerHTML = ""), 1500);
  }
  function reveal(e) {
    if (!canReveal || !flip.classList.contains("back-up")) return;
    flip.classList.remove("back-up");
    setTimeout(burst, 280);
    if (e && e.type === "click" && navigator.vibrate) try { navigator.vibrate(30); } catch (x) {}
  }
  flip.addEventListener("click", (e) => {
    if (e.target.closest(".go")) return;
    if (flip.classList.contains("back-up") && !canReveal) {
      if (view && view.kind === "slot") {
        const st = slotState(view.slot);
        toast(st.cls === "wait" ? "저녁 카드는 오후 3시에 열려요" : st.cls === "past" ? "아침 카드는 오후 3시 전까지 받을 수 있어요" : "키링을 휴대폰 뒷면에 대 주세요");
      }
      return;
    }
    reveal(e);
  });

  const SLOT_NAME = { am: "아침 카드", pm: "저녁 카드" };
  const nfcTip = `<span class="nfc">📱 키링을 휴대폰 뒷면에 대 보세요</span>`;
  function showSlot(s, animate) {
    view = { kind: "slot", slot: s }; label = null;
    $("notice").classList.remove("show");
    if (got[s]) {
      renderQuote(quoteFor(s, now), s);
      if (animate) {
        setBack("open", s, s === "pm" ? "오늘의 저녁 카드" : "오늘의 아침 카드", "카드를 눌러 펼쳐 보세요");
        canReveal = true; showBack(true); setTimeout(reveal, 750);
      } else { canReveal = true; flip.classList.remove("back-up"); }
    } else {
      canReveal = false; current = null; stopSpeak();
      $("actions").classList.add("off");
      const st = slotState(s);
      if (st.cls === "wait") setBack("lock", "pm", "오후 3시에 열려요", `오늘을 위로하는 카드가 기다려요<br><b style="font-size:15px">${left()} 열려요</b>`);
      else if (st.cls === "past") setBack("lock", "am", "오늘 아침 카드는 지나갔어요", "아침 카드는 오후 3시 전까지 받을 수 있어요.<br>저녁 카드를 받아 보세요 🌇");
      else setBack("lock", s, s === "pm" ? "오늘의 저녁 카드" : "오늘의 아침 카드", s === "pm" ? "수고한 오늘을 위로하는 한마디가 기다려요" : "힘과 번뜩이는 아이디어를 줄 한마디가 기다려요", nfcTip);
      showBack(!flip.classList.contains("back-up"));
    }
    drawSlots();
    $("foot").innerHTML = s === "pm" ? "오늘 하루도 정말 수고 많았어요 🌙" : "오늘 하루도 기분 좋게, 힘내서 출근해요 ☀";
  }

  // ---- 선물 메시지 ----
  function showGift(first) {
    view = { kind: "gift" }; current = null; stopSpeak();
    $("actions").classList.add("off");
    $("front").innerHTML = `<div class="giftcard">
        <span class="ribbon">🎀</span>
        <div class="to">To. ${esc(myGift.to || "소중한 당신")}</div>
        <div class="msg">${esc(myGift.msg || "오늘도 힘내요!")}</div>
        <div class="from">From. ${esc(myGift.from || "")}</div>
        <button class="go" id="goCard">${got[slot] ? `오늘의 ${SLOT_NAME[slot]} 보기 →` : "카드 보러 가기 →"}</button>
      </div>`;
    $("goCard").addEventListener("click", () => { store.set("giftSeen", giftKey); showSlot(slot, got[slot]); });
    if (first) {
      setBack("gift", "", "선물이 도착했어요", `${esc(myGift.from || "누군가")}님이 보낸 아침 선물이에요.<br>눌러서 열어 보세요`);
      canReveal = true; showBack(true);
    } else { canReveal = true; flip.classList.remove("back-up"); }
    drawSlots();
  }
  const giftKey = store.get("gift", "");

  // ---- 읽어주기 ----
  const synth = window.speechSynthesis;
  let rate = store.get("rate", 0.95);
  $("rate").value = rate; $("rateVal").textContent = rate.toFixed(2) + "배";
  $("rate").addEventListener("input", (e) => { rate = +e.target.value; store.set("rate", rate); $("rateVal").textContent = rate.toFixed(2) + "배"; });
  function koVoice() {
    const vs = (synth && synth.getVoices()) || [];
    const ko = vs.filter((v) => /^ko/i.test(v.lang));
    return ko.find((v) => /yuna|유나|google|natural|online|sunhi|선희/i.test(v.name)) || ko[0] || null;
  }
  if (synth && synth.onvoiceschanged !== undefined) synth.onvoiceschanged = () => {};
  function setSpeaking(on) { $("btnSpeak").classList.toggle("on", on); $("speakLabel").textContent = on ? "멈추기" : "읽어주기"; }
  function stopSpeak() { if (synth) synth.cancel(); setSpeaking(false); }
  const needCard = () => { if (current) return false; toast(view && view.kind === "gift" ? "선물 메시지 아래 버튼을 눌러 카드를 보세요" : "키링을 대면 카드가 열려요"); return true; };
  $("btnSpeak").addEventListener("click", () => {
    if (needCard()) return;
    if (!synth) return toast("이 브라우저는 읽어주기를 지원하지 않아요");
    if ($("btnSpeak").classList.contains("on")) return stopSpeak();
    reveal();
    synth.cancel();
    const who = /속담|응원|위로|격언|문구|이야기|『|〈/.test(current.a) || current.co ? current.a.replace(/[『』〈〉]/g, "") : current.a + "의 말";
    const u = new SpeechSynthesisUtterance(`${current.t} ... ${who}.`);
    u.lang = "ko-KR"; u.rate = rate; u.pitch = 1.02;
    const v = koVoice(); if (v) u.voice = v;
    u.onend = u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(u);
  });

  // ---- 간직하기 ----
  let saved = store.get("saved", []);
  function updateSave() {
    const on = current && saved.includes(current.id);
    $("btnSave").classList.toggle("saved", !!on);
    $("saveLabel").textContent = on ? "간직했어요" : "간직하기";
    $("savedCount").textContent = saved.length || "";
  }
  $("btnSave").addEventListener("click", () => {
    if (needCard()) return;
    reveal();
    if (saved.includes(current.id)) { saved = saved.filter((i) => i !== current.id); toast("보관함에서 뺐어요"); }
    else { saved.unshift(current.id); toast("보관함에 간직했어요 ♥"); }
    store.set("saved", saved); updateSave();
  });
  updateSave();

  // ---- 창 열고 닫기 ----
  let openSheet = null;
  function show(el) { if (openSheet) openSheet.classList.remove("show"); openSheet = el; el.classList.add("show"); $("dim").classList.add("show"); }
  function hide() { if (openSheet) openSheet.classList.remove("show"); openSheet = null; $("dim").classList.remove("show"); }
  $("dim").addEventListener("click", hide);
  $("openSaved").addEventListener("click", () => {
    const list = saved.map(byId).filter(Boolean);
    $("savedList").innerHTML = list.length
      ? list.map((q) => `<button class="item" data-id="${q.id}"><span class="th">${CardArt.art(q.s)}</span><span><div class="q">${esc(q.t)}</div><div class="a">— ${esc(q.a)}</div></span></button>`).join("")
      : `<div class="empty">아직 간직한 한마디가 없어요.<br>마음에 드는 카드에서 <b>♡ 간직하기</b>를 눌러 보세요.</div>`;
    show($("savedSheet"));
  });
  $("savedList").addEventListener("click", (e) => {
    const b = e.target.closest(".item"); if (!b) return;
    hide(); stopSpeak();
    const q = byId(b.dataset.id);
    view = { kind: "saved" }; label = "간직한 한마디 ♥";
    renderQuote(q, q.pm ? "pm" : "am"); canReveal = true; flip.classList.remove("back-up");
    drawSlots();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ---- 시험 모드: 로고를 2초 안에 5번 ----
  let taps = [];
  $("brand").addEventListener("click", () => {
    const t = Date.now(); taps = taps.filter((x) => t - x < 2000); taps.push(t);
    if (taps.length >= 5) { taps = []; drawTest(); show($("testSheet")); }
  });
  function drawTest() { $("tTime").querySelectorAll("button").forEach((b) => b.classList.toggle("on", (b.dataset.h === "" ? null : +b.dataset.h) === testHour)); }
  $("tTag").addEventListener("click", () => { hide(); receive(slot); store.set("giftSeen", giftKey); showSlot(slot, true); });
  $("tTime").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    testHour = b.dataset.h === "" ? null : +b.dataset.h; drawTest();
    now = clock(); slot = slotOf(now); drawHello(); showSlot(slot, false);
  });
  $("tReset").addEventListener("click", () => {
    got = { date: today, am: false, pm: false }; store.set("got", got);
    delete stamps[today]; store.set("stamps", stamps); store.set("giftSeen", "");
    hide(); drawWeek();
    if (myGift) showGift(true); else showSlot(slot, false);
    toast("오늘 기록을 지웠어요");
  });

  // ---- 공유 ----
  const shareUrl = () => `${location.origin}${location.pathname}?q=${current.id}`;
  const shareText = () => `“${current.t}”\n— ${current.a}\n\n${current.pm ? "오늘 하루도 수고 많았어요! 🌙" : "오늘 하루도 힘내요! ☀"}`;
  function wrap(ctx, text, maxW) {
    const words = text.split(" "), lines = [];
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width <= maxW) { line = test; continue; }
      if (line) lines.push(line);
      if (ctx.measureText(w).width <= maxW) { line = w; continue; }
      line = "";
      for (const ch of w) { if (ctx.measureText(line + ch).width > maxW) { lines.push(line); line = ch; } else line += ch; }
    }
    if (line) lines.push(line);
    return lines;
  }
  const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function makePng() {
    if (pngCache && pngCache.id === current.id) return pngCache.blob;
    const q = current, W = 1080, H = 1440, u = W / 100; // u = 카드 너비의 1%
    const [panel, ink] = CardArt.panel(q.s);
    try { await Promise.all([document.fonts.load(`700 60px "Gowun Batang"`), document.fonts.load(`700 30px "Noto Sans KR"`)]); } catch (e) {}
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const img = await loadImg("data:image/svg+xml;charset=utf-8," + encodeURIComponent(CardArt.art(q.s).replace('class="bg" ', "")));
    ctx.drawImage(img, 0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0.3, hexA(panel, 0)); g.addColorStop(0.55, hexA(panel, 0.82)); g.addColorStop(0.75, hexA(panel, 0.96)); g.addColorStop(1, hexA(panel, 0.96));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const size = { s1: 8.4, s2: 7, s3: 6, s4: 5.4 }[sizeClass(q.t)] * u;
    ctx.font = `700 ${size}px "Gowun Batang", serif`;
    const lines = wrap(ctx, q.t, W - 16 * u);
    const lh = size * 1.55;
    let y = H - 7.5 * u;
    ctx.textBaseline = "alphabetic"; ctx.fillStyle = ink;
    ctx.font = `500 ${3.7 * u}px "Noto Sans KR", sans-serif`; ctx.globalAlpha = 0.75;
    ctx.fillText("— " + q.a, 8 * u, y - 0.8 * u);
    ctx.globalAlpha = 1;
    y -= 3.7 * u + 3.4 * u;
    ctx.font = `700 ${size}px "Gowun Batang", serif`;
    for (let i = lines.length - 1; i >= 0; i--) { ctx.fillText(lines[i], 8 * u, y - (lh - size) / 2); y -= lh; }
    ctx.font = `700 ${3.1 * u}px "Noto Sans KR", sans-serif`;
    const chip = label || (view && view.kind === "slot" ? chipText(view.slot) : "오늘의 한마디 ✦");
    const cw = ctx.measureText(chip).width + 6 * u, ch = 6 * u, cy = y + lh - size - 3.6 * u - ch;
    ctx.fillStyle = hexA(ink, 0.08); ctx.beginPath(); ctx.roundRect(8 * u, cy, cw, ch, ch / 2); ctx.fill();
    ctx.fillStyle = ink; ctx.fillText(chip, 11 * u, cy + ch / 2 + 1.1 * u);
    // 오른쪽 위 이름표 (회사 버전은 로고)
    let logo = null;
    if (C.company && C.logo) try { logo = await loadImg(C.logo); } catch (e) {}
    const name = C.company ? C.company : "직장인 아침저녁 명언카드 ☀";
    ctx.font = `800 ${3 * u}px "Noto Sans KR", sans-serif`;
    const lw = logo ? Math.min(20 * u, (logo.naturalWidth / logo.naturalHeight || 1) * 4.4 * u) : 0;
    const mw = ctx.measureText(name).width + 5.2 * u + (logo ? lw + 1.4 * u : 0);
    const mx = W - 6 * u - mw, my = 5.5 * u, mh = 6.4 * u;
    ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, mh / 2); ctx.fill();
    let tx = mx + 2.6 * u;
    if (logo) { ctx.drawImage(logo, tx, my + (mh - 4.4 * u) / 2, lw, 4.4 * u); tx += lw + 1.4 * u; }
    ctx.fillStyle = "#5b4638"; ctx.fillText(name, tx, my + mh / 2 + 1.05 * u);
    const blob = await new Promise((ok) => cv.toBlob(ok, "image/png"));
    pngCache = { id: q.id, blob };
    return blob;
  }
  function download(blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `명언카드-${today}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); const ok = document.execCommand("copy"); t.remove(); return ok; }
  }
  $("btnShare").addEventListener("click", () => { if (needCard()) return; reveal(); show($("shareSheet")); makePng().catch(() => {}); });
  $("shImage").addEventListener("click", async () => {
    try {
      const blob = await makePng();
      const file = new File([blob], `명언카드-${today}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: shareText() + "\n" + shareUrl() });
        hide();
      } else { download(blob); hide(); toast("카드 그림을 저장했어요. 메신저에서 보내 주세요"); }
    } catch (e) { if (e && e.name !== "AbortError") toast("공유하지 못했어요. 다시 해 주세요"); }
  });
  $("shLink").addEventListener("click", async () => {
    const text = shareText(), url = shareUrl();
    if (navigator.share) { try { await navigator.share({ title: "직장인 아침저녁 명언카드", text, url }); hide(); } catch (e) {} return; }
    if (await copy(text + "\n" + url)) { hide(); toast("링크를 복사했어요. 붙여넣어 보내 주세요"); }
  });
  $("shSave").addEventListener("click", async () => {
    try { download(await makePng()); hide(); toast("사진으로 저장했어요"); } catch (e) { toast("저장하지 못했어요"); }
  });

  // ---- 처음 화면 ----
  drawHello(); drawWeek();
  if (fromTag) receive(slot);
  const firstToday = store.get("opened", "") !== today; store.set("opened", today);
  if (sharedQ) {
    view = { kind: "shared" }; label = "보내온 응원 ✦";
    renderQuote(sharedQ, sharedQ.pm ? "pm" : "am");
    $("notice").innerHTML = `💌 <span><b>응원 카드</b>가 도착했어요. 오늘도 힘내요!</span>`; $("notice").classList.add("show");
    setBack("open", sharedQ.pm ? "pm" : "am", "응원 카드가 왔어요", "눌러서 펼쳐 보세요");
    canReveal = true; showBack(true); setTimeout(reveal, 900);
    drawSlots();
    $("foot").innerHTML = "아침마다 나만의 카드를 받고 싶다면 · 직장인 아침저녁 명언카드 ☀";
  } else if (myGift && store.get("giftSeen", "") !== giftKey) {
    showGift(true);
  } else {
    showSlot(slot, fromTag || (firstToday && got[slot]));
  }

  // ---- 시간이 지나면 (3시가 되면 저녁 카드, 자정이 지나면 새 날) ----
  function tick() {
    const n = clock();
    if (iso(n) !== today) { if (testHour == null) return location.reload(); }
    const changed = slotOf(n) !== slot;
    now = n; slot = slotOf(n);
    if (changed) drawHello();
    drawSlots();
    if (view && view.kind === "slot" && !got[view.slot]) {
      if (changed) showSlot(slot, false); else showSlot(view.slot, false);
    }
  }
  setInterval(tick, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

  let tt;
  function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2400); }
})();
