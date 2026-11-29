// 명언 카드 배경 그림 (SVG). 장면 이름(scene)에 따라 그립니다.
// 모든 그림은 360 x 480, 위쪽 절반에 주인공(해·커피·새싹…)이 오고 아래쪽은 글자가 올라갈 자리입니다.
(function (root) {
  const W = 360, H = 480;
  const open = (p, defs) =>
    `<svg xmlns="http://www.w3.org/2000/svg" class="bg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>`;
  const lg = (id, stops, vertical = true) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops
      .map((s, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${s}"/>`)
      .join("")}</linearGradient>`;
  const glow = (id, c) =>
    `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset=".45" stop-color="${c}" stop-opacity=".45"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
  const birds = (x, y, c = "#7a5a66") =>
    `<g fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity=".6"><path d="M${x} ${y}q6-6 12 0q6-6 12 0"/><path d="M${x + 34} ${y - 18}q4-4 8 0q4-4 8 0"/><path d="M${x + 18} ${y + 20}q4-4 8 0q4-4 8 0"/></g>`;
  const cloud = (x, y, s = 1, o = 0.85, c = "#fff") =>
    `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}" opacity="${o}"><ellipse cx="0" cy="0" rx="38" ry="12"/><ellipse cx="-14" cy="-8" rx="18" ry="13"/><ellipse cx="12" cy="-12" rx="20" ry="16"/></g>`;
  const sparkles = (pts, c = "#fff") =>
    pts.map(([x, y, r]) => `<path d="M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z" fill="${c}" opacity=".8"/>`).join("");

  // 1. 바다 위 해돋이
  function sunrise(p) {
    return open(p, lg(p + "s", ["#FBD3C6", "#FCD9B8", "#FFE7C2"]) + glow(p + "g", "#FFF4D6") + lg(p + "w", ["#9FC4D8", "#7FAECB", "#6C9DBE"])) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      <circle cx="180" cy="210" r="150" fill="url(#${p}g)"/>
      <circle cx="180" cy="214" r="46" fill="#FFE4A8"/>
      ${cloud(78, 108, 1, 0.8)}${cloud(290, 70, 0.8, 0.7)}${birds(236, 130)}
      <rect y="212" width="360" height="268" fill="url(#${p}w)"/>
      <g fill="#FFF3D4" opacity=".75"><rect x="150" y="222" width="60" height="4" rx="2"/><rect x="160" y="236" width="40" height="3.5" rx="1.75"/><rect x="138" y="250" width="84" height="3" rx="1.5" opacity=".7"/><rect x="168" y="264" width="24" height="3" rx="1.5"/><rect x="146" y="280" width="68" height="2.5" rx="1.25" opacity=".55"/></g>
      <g fill="#fff" opacity=".35"><rect x="30" y="246" width="40" height="2" rx="1"/><rect x="280" y="236" width="46" height="2" rx="1"/><rect x="250" y="270" width="30" height="2" rx="1"/><rect x="60" y="290" width="26" height="2" rx="1"/></g>
      </svg>`;
  }

  // 2. 새벽 도시, 불 켜진 창문
  function city(p) {
    const win = (x, y, cols, rows, w = 5, h = 6, gx = 10, gy = 12) => {
      let s = "";
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++)
          if ((r * 7 + c * 3 + x) % 5 < 2) s += `<rect x="${x + c * gx}" y="${y + r * gy}" width="${w}" height="${h}" rx="1"/>`;
      return s;
    };
    return open(p, lg(p + "s", ["#8E8BC8", "#C9A3C8", "#F6C4A8", "#FFE2B8"]) + glow(p + "g", "#FFE9C6")) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      <circle cx="232" cy="190" r="130" fill="url(#${p}g)"/>
      <circle cx="232" cy="196" r="38" fill="#FFF0D0"/>
      ${sparkles([[60, 60, 5], [110, 34, 3.5], [300, 50, 4], [170, 80, 3]])}
      ${cloud(90, 140, 0.9, 0.55)}
      <g fill="#6E6A9E" opacity=".55"><rect x="0" y="180" width="40" height="300"/><rect x="44" y="160" width="34" height="320"/><rect x="290" y="170" width="30" height="310"/><rect x="324" y="150" width="36" height="330"/><rect x="200" y="176" width="26" height="304"/></g>
      <g fill="#4F4B80"><rect x="10" y="214" width="52" height="266" rx="2"/><rect x="70" y="180" width="44" height="300" rx="2"/><rect x="86" y="164" width="12" height="18"/><rect x="120" y="230" width="58" height="250" rx="2"/><rect x="186" y="200" width="40" height="280" rx="2"/><rect x="234" y="240" width="48" height="240" rx="2"/><rect x="288" y="196" width="46" height="284" rx="2"/><rect x="306" y="176" width="4" height="22"/><rect x="338" y="226" width="22" height="254"/></g>
      <g fill="#FFD98A" opacity=".9">${win(18, 226, 4, 6)}${win(78, 194, 3, 8)}${win(128, 242, 5, 5)}${win(194, 212, 3, 7)}${win(242, 252, 4, 5)}${win(296, 208, 4, 7)}</g>
      </svg>`;
  }

  // 3. 산 정상의 깃발
  function mountain(p) {
    return open(p, lg(p + "s", ["#BFDDF0", "#DCEAF0", "#FBE8D2"]) + glow(p + "g", "#FFF6DE") + lg(p + "m1", ["#9DB7CF", "#B9CCDB"]) + lg(p + "m2", ["#6F93B3", "#8EAAC3"]) + lg(p + "m3", ["#4E7898", "#6A8FAD"])) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      <circle cx="96" cy="96" r="90" fill="url(#${p}g)"/><circle cx="96" cy="96" r="28" fill="#FFF7E2"/>
      ${cloud(280, 80, 0.9, 0.85)}${cloud(220, 128, 0.6, 0.6)}
      <path d="M0 250L70 190L120 220L190 150L260 210L310 180L360 214V480H0Z" fill="url(#${p}m1)"/>
      <path d="M0 290L90 230L150 262L230 120L300 230L360 260V480H0Z" fill="url(#${p}m2)"/>
      <path d="M230 120L254 158L242 154L232 170L220 152L208 160Z" fill="#F4F8FB"/>
      <path d="M0 330L80 290L170 320L260 280L360 310V480H0Z" fill="url(#${p}m3)"/>
      <g transform="translate(230 120)"><rect x="-1.5" y="-38" width="3" height="40" fill="#5A4A3E"/><path d="M1.5 -38L30 -30L1.5 -21Z" fill="#F07A5A"/></g>
      ${birds(110, 160, "#5a6f86")}
      </svg>`;
  }

  // 4. 따뜻한 커피 한 잔
  function coffee(p) {
    return open(p, lg(p + "s", ["#FBE6CF", "#F7D9BC", "#F3CFAE"]) + glow(p + "g", "#FFF6E4") + lg(p + "c", ["#FFFFFF", "#F1E7DC"], false)) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      <g opacity=".5"><rect x="40" y="28" width="120" height="150" rx="6" fill="#FFF4E2"/><rect x="200" y="28" width="120" height="150" rx="6" fill="#FFF4E2"/><rect x="40" y="100" width="120" height="3" fill="#E9CBA8"/><rect x="200" y="100" width="120" height="3" fill="#E9CBA8"/></g>
      <circle cx="180" cy="150" r="140" fill="url(#${p}g)"/>
      <rect x="0" y="292" width="360" height="188" fill="#E7BF97"/><rect x="0" y="292" width="360" height="6" fill="#D9AC82"/>
      <ellipse cx="180" cy="290" rx="92" ry="14" fill="#C99A6E" opacity=".45"/>
      <ellipse cx="180" cy="284" rx="84" ry="12" fill="#FFFFFF"/>
      <g fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity=".85"><path d="M150 170c-14-18 14-26 0-46"/><path d="M180 160c-14-18 14-26 0-46"/><path d="M210 170c-14-18 14-26 0-46"/></g>
      <path d="M116 190h128v44c0 30-26 50-64 50s-64-20-64-50z" fill="url(#${p}c)"/>
      <path d="M244 204c34 0 34 44 0 44" fill="none" stroke="#F1E7DC" stroke-width="12"/>
      <ellipse cx="180" cy="190" rx="64" ry="11" fill="#8A5A3C"/><ellipse cx="180" cy="190" rx="64" ry="11" fill="none" stroke="#fff" stroke-width="3"/>
      <path d="M172 186c4-6 12-6 16 0c-4 4-12 4-16 0z" fill="#E9C9A6" opacity=".9"/>
      <path d="M164 236c6-10 26-10 32 0c-6 14-26 14-32 0z" fill="#F07A5A" opacity=".85"/>
      </svg>`;
  }

  // 5. 자라나는 새싹
  function sprout(p) {
    return open(p, lg(p + "s", ["#E4F2DC", "#EEF5DA", "#FBF1D6"]) + glow(p + "g", "#FFF8DA")) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      <circle cx="262" cy="86" r="100" fill="url(#${p}g)"/><circle cx="262" cy="86" r="30" fill="#FFF3C8"/>
      <g stroke="#FFE7A0" stroke-width="3" stroke-linecap="round" opacity=".7"><path d="M262 30v-14"/><path d="M302 46l10-10"/><path d="M318 86h14"/><path d="M222 46l-10-10"/></g>
      ${cloud(80, 90, 0.9, 0.8)}
      <rect x="0" y="300" width="360" height="180" fill="#D9E8C4"/>
      <path d="M180 262C178 220 182 190 180 150" fill="none" stroke="#5E9A5F" stroke-width="7" stroke-linecap="round"/>
      <path d="M180 196C150 196 124 176 120 146C150 144 176 160 180 196Z" fill="#7DBB6F"/>
      <path d="M180 170C210 168 236 148 240 118C210 116 184 134 180 170Z" fill="#94CC7E"/>
      <path d="M180 150C170 134 172 118 180 104C188 118 190 134 180 150Z" fill="#A8D88C"/>
      <path d="M182 196C160 188 138 172 128 154" fill="none" stroke="#5E9A5F" stroke-width="1.5" opacity=".5"/>
      <path d="M134 250h92l-12 70h-68z" fill="#E08A62"/><rect x="128" y="240" width="104" height="20" rx="5" fill="#EE9C72"/>
      <ellipse cx="180" cy="242" rx="46" ry="5" fill="#7A5A40" opacity=".6"/>
      ${sparkles([[110, 120, 6, ], [250, 180, 4], [96, 200, 3.5]], "#FFFFFF")}
      </svg>`;
  }

  // 6. 구름 위를 나는 종이비행기
  function plane(p) {
    return open(p, lg(p + "s", ["#A9D2F0", "#C8E3F4", "#EAF4F8"])) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      ${cloud(70, 70, 1.1, 0.9)}${cloud(300, 120, 1.3, 0.85)}${cloud(150, 200, 0.8, 0.7)}
      <path d="M30 250C90 260 120 170 180 190S250 150 270 110" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round" opacity=".95"/>
      <g transform="translate(276 104) rotate(-24)"><path d="M0 0L-58 -22L-44 4Z" fill="#FFFFFF"/><path d="M0 0L-44 4L-40 22Z" fill="#E4EEF6"/><path d="M-44 4L-58 -22L-50 10Z" fill="#CFDDEA"/></g>
      <g fill="#fff"><ellipse cx="0" cy="330" rx="120" ry="44"/><ellipse cx="140" cy="350" rx="110" ry="40"/><ellipse cx="300" cy="330" rx="120" ry="48"/><rect y="340" width="360" height="140"/></g>
      ${sparkles([[220, 60, 5], [60, 160, 3.5], [320, 200, 4]], "#FFFFFF")}
      </svg>`;
  }

  // 7. 해를 향해 뻗은 길
  function road(p) {
    return open(p, lg(p + "s", ["#FFD7B5", "#FFE3BF", "#FFF0CF"]) + glow(p + "g", "#FFF8E0") + lg(p + "f1", ["#B9D58E", "#A2C77C"]) + lg(p + "f2", ["#8DBA6E", "#6FA25C"])) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      <circle cx="180" cy="200" r="150" fill="url(#${p}g)"/><circle cx="180" cy="204" r="40" fill="#FFE2A0"/>
      ${birds(60, 110, "#9a6e5a")}${cloud(290, 90, 0.8, 0.7)}
      <path d="M0 220C80 206 140 214 180 216S290 204 360 212V480H0Z" fill="url(#${p}f1)"/>
      <path d="M0 290C90 270 140 300 200 280S320 260 360 270V480H0Z" fill="url(#${p}f2)"/>
      <path d="M176 216L184 216C196 260 250 300 300 480L60 480C110 300 166 260 176 216Z" fill="#E9D7BE"/>
      <path d="M180 222C184 270 196 330 182 480" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="14 16" opacity=".9"/>
      <g fill="#5E9A5F"><circle cx="60" cy="244" r="14"/><circle cx="44" cy="252" r="10"/><circle cx="312" cy="238" r="12"/><circle cx="328" cy="246" r="9"/></g>
      <g fill="#7A5A40"><rect x="58" y="250" width="4" height="14"/><rect x="310" y="244" width="4" height="12"/></g>
      </svg>`;
  }

  // 8. 하늘로 오르는 열기구
  function balloon(p) {
    const b = (x, y, s, c1, c2) =>
      `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -40C26 -40 40 -20 40 0C40 22 16 38 8 52H-8C-16 38 -40 22 -40 0C-40 -20 -26 -40 0 -40Z" fill="${c1}"/><path d="M0 -40C12 -40 18 -20 18 0C18 22 8 38 4 52H-4C-8 38 -18 22 -18 0C-18 -20 -12 -40 0 -40Z" fill="${c2}"/><path d="M-8 52L-6 64M8 52L6 64" stroke="#7A5A40" stroke-width="1.5"/><rect x="-8" y="64" width="16" height="12" rx="2" fill="#A0704C"/></g>`;
    return open(p, lg(p + "s", ["#CDE6F2", "#F5DDE0", "#FFE9D2"])) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      ${cloud(80, 200, 1, 0.8)}${cloud(300, 60, 0.9, 0.8)}${cloud(250, 250, 0.7, 0.6)}
      ${b(120, 110, 1.4, "#F07A5A", "#FFC36B")}${b(260, 170, 0.9, "#6FA8DC", "#FFFFFF")}${b(60, 260, 0.6, "#8CC084", "#FFF3C8")}${b(300, 300, 0.45, "#E8A0BF", "#FFFFFF")}
      <path d="M0 400C90 380 180 410 260 392S340 380 360 386V480H0Z" fill="#CFE1C0"/>
      </svg>`;
  }

  // 9. 비 그친 뒤 무지개
  function rainbow(p) {
    const arc = (r, c) => `<path d="M${180 - r} 300A${r} ${r} 0 0 1 ${180 + r} 300" fill="none" stroke="${c}" stroke-width="13" opacity=".75"/>`;
    return open(p, lg(p + "s", ["#C7E1F3", "#E3EEF4", "#F7F1E4"])) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      ${arc(170, "#F59A8B")}${arc(157, "#F8C27A")}${arc(144, "#F7E38A")}${arc(131, "#A8D69A")}${arc(118, "#8EC3E8")}${arc(105, "#B7A6E0")}
      ${cloud(40, 296, 1.6, 0.98)}${cloud(320, 296, 1.6, 0.98)}${cloud(150, 70, 0.8, 0.7)}
      <g fill="#8EC3E8" opacity=".55"><path d="M60 120q4 8 0 12q-4-4 0-12z"/><path d="M290 150q4 8 0 12q-4-4 0-12z"/><path d="M250 90q4 8 0 12q-4-4 0-12z"/></g>
      ${sparkles([[180, 100, 6], [110, 180, 4], [260, 200, 3.5]], "#FFFFFF")}
      </svg>`;
  }

  // 10. 별이 지는 새벽
  function stars(p) {
    let s = "";
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % 360, y = (i * 53) % 220, r = 0.8 + ((i * 7) % 5) * 0.35;
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.4 + ((i * 3) % 6) / 10}"/>`;
    }
    return open(p, lg(p + "s", ["#2E3C6E", "#5A5C93", "#B88AA6", "#F6C2A0"]) + glow(p + "g", "#FFE0B8")) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>${s}
      <circle cx="270" cy="80" r="24" fill="#FFF6DC"/><circle cx="280" cy="72" r="22" fill="#3A4778"/>
      ${sparkles([[90, 60, 7], [200, 40, 4.5], [150, 130, 3.5]], "#FFF6DC")}
      <path d="M40 40l60 40" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/>
      <ellipse cx="180" cy="300" rx="260" ry="80" fill="url(#${p}g)"/>
      <path d="M0 300C70 280 120 300 180 290S300 276 360 288V480H0Z" fill="#5B5786"/>
      <path d="M0 330C80 312 160 336 240 320S330 312 360 316V480H0Z" fill="#3F3D6A"/>
      </svg>`;
  }

  // 11. 바다 위 노을 (퇴근길)
  function sunset(p) {
    return open(p, lg(p + "s", ["#7C74B8", "#C98BB0", "#F6A890", "#FFC98E"]) + glow(p + "g", "#FFD7A0") + lg(p + "w", ["#8C7FB0", "#6A6698", "#4F5486"])) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      ${sparkles([[50, 50, 4], [120, 30, 3], [300, 44, 3.5]], "#FFF2E0")}
      <circle cx="180" cy="226" r="160" fill="url(#${p}g)"/>
      <circle cx="180" cy="230" r="52" fill="#FF9F6B"/><circle cx="180" cy="230" r="40" fill="#FFB884" opacity=".7"/>
      ${cloud(70, 150, 1.1, 0.35, "#FFE6D4")}${cloud(300, 120, 0.9, 0.3, "#FFE6D4")}
      ${birds(60, 110, "#4E3E66")}
      <rect y="228" width="360" height="252" fill="url(#${p}w)"/>
      <g fill="#FFB884" opacity=".8"><rect x="134" y="238" width="92" height="4" rx="2"/><rect x="150" y="252" width="60" height="3.5" rx="1.75"/><rect x="124" y="266" width="112" height="3" rx="1.5" opacity=".7"/><rect x="164" y="280" width="32" height="3" rx="1.5"/><rect x="142" y="296" width="76" height="2.5" rx="1.25" opacity=".55"/></g>
      <g transform="translate(266 246)" fill="#3E3762"><path d="M-22 6h44l-6 8h-32z"/><rect x="-1" y="-26" width="2" height="32"/><path d="M1 -24L18 2H1z" opacity=".85"/></g>
      </svg>`;
  }

  // 12. 불 켜진 저녁 도시 (퇴근길)
  function nightcity(p) {
    const win = (x, y, cols, rows, gx = 10, gy = 12) => {
      let s = "";
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++)
          if ((r * 5 + c * 3 + x) % 4 < 3) s += `<rect x="${x + c * gx}" y="${y + r * gy}" width="5" height="6" rx="1"/>`;
      return s;
    };
    return open(p, lg(p + "s", ["#232A5C", "#4B4486", "#A06A9E", "#F0A08A"]) + glow(p + "g", "#FFC59A")) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      ${sparkles([[40, 40, 4], [130, 70, 3], [220, 30, 3.5], [320, 90, 3]], "#FFF2DA")}
      <circle cx="292" cy="70" r="20" fill="#FFF3D6"/><circle cx="302" cy="62" r="18" fill="#2F3268"/>
      <ellipse cx="180" cy="250" rx="240" ry="70" fill="url(#${p}g)" opacity=".8"/>
      <g fill="#3A3570" opacity=".7"><rect x="0" y="170" width="44" height="310"/><rect x="100" y="150" width="30" height="330"/><rect x="230" y="160" width="36" height="320"/><rect x="320" y="180" width="40" height="300"/></g>
      <g fill="#262252"><rect x="6" y="204" width="56" height="276" rx="2"/><rect x="68" y="176" width="46" height="304" rx="2"/><rect x="84" y="160" width="12" height="18"/><rect x="120" y="222" width="60" height="258" rx="2"/><rect x="186" y="190" width="44" height="290" rx="2"/><rect x="236" y="234" width="50" height="246" rx="2"/><rect x="292" y="186" width="46" height="294" rx="2"/><rect x="310" y="164" width="4" height="24"/><rect x="342" y="216" width="18" height="264"/></g>
      <g fill="#FFCF7A">${win(14, 216, 4, 8)}${win(76, 188, 3, 9)}${win(128, 234, 5, 7)}${win(194, 202, 3, 9)}${win(244, 246, 4, 7)}${win(300, 198, 4, 9)}</g>
      <circle cx="313" cy="164" r="3" fill="#FF6B6B"/>
      </svg>`;
  }

  // 13. 불 켜진 우리 집 (하루 마무리)
  function home(p) {
    return open(p, lg(p + "s", ["#5F5C9E", "#A584B6", "#F2B49E", "#FFD8AE"]) + glow(p + "g", "#FFD48A")) +
      `<rect width="360" height="480" fill="url(#${p}s)"/>
      ${sparkles([[60, 40, 4.5], [150, 24, 3], [250, 50, 3.5], [320, 30, 3], [100, 90, 2.5]], "#FFF4DE")}
      <circle cx="70" cy="70" r="16" fill="#FFF4DA"/><circle cx="78" cy="64" r="14" fill="#6A63A6"/>
      ${cloud(280, 120, 0.8, 0.3, "#FFE8DA")}
      <path d="M0 250C80 220 160 240 220 230S320 214 360 222V480H0Z" fill="#8E7FB2"/>
      <path d="M0 290C90 266 170 290 250 276S330 264 360 270V480H0Z" fill="#6E6A9E"/>
      <circle cx="210" cy="232" r="70" fill="url(#${p}g)" opacity=".75"/>
      <g transform="translate(210 236)">
        <path d="M-40 0L0 -34L40 0Z" fill="#B85F5F"/><rect x="-34" y="-2" width="68" height="44" fill="#F6E1C8"/>
        <rect x="18" y="-34" width="9" height="18" fill="#8E5050"/>
        <rect x="-24" y="8" width="18" height="16" rx="2" fill="#FFC861"/><path d="M-15 8v16M-24 16h18" stroke="#E0A040" stroke-width="1.5"/>
        <rect x="6" y="12" width="14" height="30" rx="2" fill="#8E6A50"/><circle cx="17" cy="28" r="1.4" fill="#FFD27A"/>
      </g>
      <g fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".45"><path d="M232 196c-8-10 8-16 0-28"/></g>
      <path d="M212 278C200 320 140 360 120 480H200C206 380 220 320 222 278Z" fill="#D9C2B4" opacity=".85"/>
      <g fill="#4F4A80"><circle cx="110" cy="268" r="16"/><circle cx="96" cy="276" r="11"/><circle cx="300" cy="262" r="14"/></g>
      </svg>`;
  }

  const SCENES = { sunrise, city, mountain, coffee, sprout, plane, road, balloon, rainbow, stars, sunset, nightcity, home };
  // 장면마다 글자판 색 (아래쪽 그라데이션)과 글자 색
  const PANEL = {
    sunrise: ["#F4F9FC", "#26364A"], city: ["#FBF4F2", "#2E2A4E"], mountain: ["#F3F7FA", "#22384E"],
    coffee: ["#FDF6EE", "#4A3426"], sprout: ["#F7FAF0", "#2F4630"], plane: ["#FFFFFF", "#25405A"],
    road: ["#FBF7EE", "#3C3A28"], balloon: ["#FFF8F2", "#43344A"], rainbow: ["#FDFBF6", "#33405A"],
    stars: ["#2B2950", "#FFF6E6"], sunset: ["#3D3766", "#FFF1E4"], nightcity: ["#1F1F48", "#FFF3E2"],
    home: ["#FFF6EE", "#3A2E4A"],
  };
  let n = 0;
  function art(scene) {
    const f = SCENES[scene] || sunrise;
    return f("a" + n++ + "_");
  }
  root.CardArt = { art, scenes: Object.keys(SCENES), panel: (s) => PANEL[s] || PANEL.sunrise };
})(window);
