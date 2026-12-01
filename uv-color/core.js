/* UV 색 맞춤 — 색 계산 모듈 (브라우저와 node 공용) */
(function (G) {
  const toLin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const toSrgb = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const XN = 0.95047, ZN = 1.08883;

  // 사진 RGB(0-255) -> Lab. white = 흰색 기준의 RGB(0-255). 주면 그 흰색이 L=100이 되도록 맞춤
  function rgbToLab(rgb, white) {
    let [R, Gc, B] = rgb.map(v => toLin(v / 255));
    if (white) {
      const w = white.map(v => Math.max(toLin(v / 255), 1e-4));
      R /= w[0]; Gc /= w[1]; B /= w[2];
    }
    const X = 0.4124564 * R + 0.3575761 * Gc + 0.1804375 * B;
    const Y = 0.2126729 * R + 0.7151522 * Gc + 0.072175 * B;
    const Z = 0.0193339 * R + 0.119192 * Gc + 0.9503041 * B;
    const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
    const fx = f(X / XN), fy = f(Y), fz = f(Z / ZN);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function labToRgb(lab) {
    const [L, a, b] = lab;
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
    const inv = t => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
    const X = XN * inv(fx), Y = inv(fy), Z = ZN * inv(fz);
    const r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
    const g = -0.969266 * X + 1.8760108 * Y + 0.041556 * Z;
    const bl = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
    return [r, g, bl].map(v => Math.round(clamp(toSrgb(clamp(v, 0, 1)), 0, 1) * 255));
  }

  const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');

  // 프로파일 없을 때의 일반 변환 (참고용)
  function naiveCmyk(rgb) {
    const [r, g, b] = rgb.map(v => v / 255);
    const k = 1 - Math.max(r, g, b);
    if (k >= 0.999) return [0, 0, 0, 100];
    const c = (1 - r - k) / (1 - k), m = (1 - g - k) / (1 - k), y = (1 - b - k) / (1 - k);
    return [c, m, y, k].map(v => Math.round(v * 100));
  }
  function cmykPreview(cmyk) {
    const [c, m, y, k] = cmyk.map(v => v / 100);
    return [255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k)].map(Math.round);
  }

  function de2000(p, q) {
    const [L1, a1, b1] = p, [L2, a2, b2] = q;
    const R = Math.PI / 180, D = 180 / Math.PI;
    const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
    const Gf = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
    const a1p = (1 + Gf) * a1, a2p = (1 + Gf) * a2;
    const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
    const hue = (x, y) => { if (x === 0 && y === 0) return 0; const t = Math.atan2(y, x) * D; return t < 0 ? t + 360 : t; };
    const h1 = hue(a1p, b1), h2 = hue(a2p, b2);
    const dL = L2 - L1, dC = C2p - C1p;
    let dh = 0;
    if (C1p * C2p !== 0) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
    const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh / 2 * R);
    const Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
    let hb = h1 + h2;
    if (C1p * C2p !== 0) {
      if (Math.abs(h1 - h2) > 180) hb = h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
      else hb = (h1 + h2) / 2;
    }
    const cos = d => Math.cos(d * R);
    const T = 1 - 0.17 * cos(hb - 30) + 0.24 * cos(2 * hb) + 0.32 * cos(3 * hb + 6) - 0.2 * cos(4 * hb - 63);
    const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
    const RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
    const SL = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2);
    const SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T;
    const RT = -Math.sin(2 * dTh * R) * RC;
    return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
  }

  /* ---------- 컬러차트 ---------- */
  const CHART = { cols: 14, rows: 14, pitch: 14, patch: 11, margin: 15, top: 14 };
  function makeChart() {
    const list = [], L5 = [0, 25, 50, 75, 100], L3 = [0, 50, 100];
    for (const c of L5) for (const m of L5) for (const y of L5) list.push([c, m, y, 0]);
    for (let k = 10; k <= 100; k += 10) list.push([0, 0, 0, k]);
    for (const k of [40, 70]) for (const c of L3) for (const m of L3) for (const y of L3) if (c + m + y) list.push([c, m, y, k]);
    const { cols, rows } = CHART, last = cols - 1, lastR = rows - 1;
    const corner = (col, row) => (col === 0 || col === last) && (row === 0 || row === lastR);
    const patches = [];
    let i = 0;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const cmyk = corner(col, row) ? [0, 0, 0, 100] : (list[i++] || [0, 0, 0, 0]);
      patches.push({ col, row, cmyk });
    }
    return { ...CHART, patches };
  }

  function chartEps(chart) {
    const mm = 72 / 25.4, { cols, rows, pitch, patch, margin, top } = chart;
    const W = margin * 2 + cols * pitch, H = margin * 2 + rows * pitch + top;
    const n = v => (+v.toFixed(3)).toString();
    const o = [
      '%!PS-Adobe-3.0 EPSF-3.0',
      `%%BoundingBox: 0 0 ${Math.ceil(W * mm)} ${Math.ceil(H * mm)}`,
      '%%Title: UV Color Chart v1',
      '%%EndComments',
      `${n(mm)} ${n(mm)} scale`,
      '/Helvetica findfont 2.4 scalefont setfont',
      '0 0 0 1 setcmykcolor',
      `${margin} ${H - margin + 2} moveto (UV COLOR CHART v1  14x14  - print 100%, no scaling, same media / white / pass as real jobs) show`,
      '/Helvetica findfont 1.6 scalefont setfont'
    ];
    for (const p of chart.patches) {
      const x = margin + p.col * pitch + (pitch - patch) / 2;
      const yTop = margin + top + p.row * pitch + (pitch - patch) / 2;
      const y = H - yTop - patch;
      const [c, m, yy, k] = p.cmyk.map(v => v / 100);
      o.push(`${n(c)} ${n(m)} ${n(yy)} ${n(k)} setcmykcolor ${n(x)} ${n(y)} ${patch} ${patch} rectfill`);
      if (!p.cmyk.some(v => v)) o.push(`0 0 0 0.25 setcmykcolor 0.1 setlinewidth ${n(x)} ${n(y)} ${patch} ${patch} rectstroke`);
      o.push(`0 0 0 1 setcmykcolor ${n(x)} ${n(y - 1.6)} moveto (${p.cmyk.join(' ')}) show`);
    }
    o.push('showpage', '%%EOF');
    return o.join('\n');
  }

  /* ---------- 사진 속 차트 위치 (4점 투영 변환) ---------- */
  function homography(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [u, v] = src[i], [x, y] = dst[i];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
    }
    for (let c = 0; c < 8; c++) {
      let p = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = 0; r < 8; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const h = b.map((v, i) => v / A[i][i]);
    return (u, v) => {
      const w = h[6] * u + h[7] * v + 1;
      return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w];
    };
  }

  /* ---------- 프로파일: 이 기계에서 실제로 나온 색 ---------- */
  // CMYK -> Lab 예측: 차트 격자로 보간 (K=0은 5단계, K40·K70은 3단계, 순수 K는 10단계)
  const gridCache = new WeakMap();
  function gridOf(profile) {
    if (gridCache.has(profile)) return gridCache.get(profile);
    const m = new Map();
    for (const p of profile.patches) {
      const key = p.cmyk.join(','), e = m.get(key);
      if (e) { e.n++; e.lab = e.lab.map((v, i) => v + (p.lab[i] - v) / e.n); } else m.set(key, { n: 1, lab: p.lab.slice() });
    }
    const get = (c, mm, y, k) => (m.get([c, mm, y, k].join(',')) || {}).lab;
    const L5 = [0, 25, 50, 75, 100], L3 = [0, 50, 100], KR = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    let ok = true;
    for (const c of L5) for (const mm of L5) for (const y of L5) if (!get(c, mm, y, 0)) ok = false;
    for (const k of [40, 70]) for (const c of L3) for (const mm of L3) for (const y of L3) if (!get(c, mm, y, k)) ok = false;
    for (const k of KR) if (!get(0, 0, 0, k)) ok = false;
    const g = ok ? { get, L5, L3, KR } : null;
    gridCache.set(profile, g);
    return g;
  }
  const seg = (G, v) => { let i = 0; while (i < G.length - 2 && v > G[i + 1]) i++; return [i, (v - G[i]) / (G[i + 1] - G[i])]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function tri(g, levels, k, c, m, y) {
    const [i, tc] = seg(levels, c), [j, tm] = seg(levels, m), [l, ty] = seg(levels, y), V = levels;
    const at = (a, b, d) => g.get(V[i + a], V[j + b], V[l + d], k);
    const x00 = mix(at(0, 0, 0), at(1, 0, 0), tc), x10 = mix(at(0, 1, 0), at(1, 1, 0), tc);
    const x01 = mix(at(0, 0, 1), at(1, 0, 1), tc), x11 = mix(at(0, 1, 1), at(1, 1, 1), tc);
    return mix(mix(x00, x10, tm), mix(x01, x11, tm), ty);
  }
  function forward(profile, cmyk) {
    const g = gridOf(profile);
    if (!g) return forwardIdw(profile, cmyk);
    const [c, m, y, k] = cmyk.map(v => clamp(v, 0, 100));
    const layer = kk => (kk === 0 ? tri(g, g.L5, 0, c, m, y) : tri(g, g.L3, kk, c, m, y));
    const ramp = kk => { const [i, t] = seg(g.KR, kk); return mix(g.get(0, 0, 0, g.KR[i]), g.get(0, 0, 0, g.KR[i + 1]), t); };
    // K 방향: 0-40-70 층 사이 보간, 70 이상은 70층에서 순수 K 변화만큼 이동
    let base, base0;
    if (k <= 40) { base = mix(layer(0), layer(40), k / 40); base0 = mix(ramp(0), ramp(40), k / 40); }
    else if (k <= 70) { base = mix(layer(40), layer(70), (k - 40) / 30); base0 = mix(ramp(40), ramp(70), (k - 40) / 30); }
    else { base = layer(70); base0 = ramp(70); }
    const r = ramp(k);
    const out = base.map((v, i) => v + (r[i] - base0[i]) * (k > 70 ? Math.max(0, 1 - c / 300 - m / 300 - y / 300) : 1));
    return out;
  }

  // 격자가 없는 프로파일용: 가까운 패치들의 가중 평균
  function forwardIdw(profile, cmyk) {
    const P = profile.patches, d = [];
    for (let i = 0; i < P.length; i++) {
      const q = P[i].cmyk;
      const s = (cmyk[0] - q[0]) ** 2 + (cmyk[1] - q[1]) ** 2 + (cmyk[2] - q[2]) ** 2 + 1.4 * (cmyk[3] - q[3]) ** 2;
      if (s < 1e-6) return P[i].lab.slice();
      d.push([s, i]);
    }
    d.sort((a, b) => a[0] - b[0]);
    let L = 0, A = 0, B = 0, W = 0;
    for (let j = 0; j < Math.min(8, d.length); j++) {
      const w = 1 / d[j][0] ** 1.5, lab = P[d[j][1]].lab;
      L += w * lab[0]; A += w * lab[1]; B += w * lab[2]; W += w;
    }
    return [L / W, A / W, B / W];
  }

  // Lab -> 이 기계용 CMYK (가장 비슷하게 나오는 값 찾기)
  function inverse(profile, lab, opt = {}) {
    const tac = opt.tac || 300, kw = opt.kWeight ?? 0.015;
    const cost = x => de2000(forward(profile, x), lab) + kw * x[3];
    const ok = x => x.every(v => v >= 0 && v <= 100) && x.reduce((s, v) => s + v, 0) <= tac;
    let starts;
    if (opt.start) starts = [opt.start.slice()];
    else starts = profile.patches.map(p => [de2000(p.lab, lab), p.cmyk])
      .sort((a, b) => a[0] - b[0]).slice(0, 3).map(s => s[1].slice());
    let best = null, bestC = Infinity;
    for (let x of starts) {
      x = x.map(v => clamp(v, 0, 100));
      while (!ok(x)) x = x.map(v => v * 0.95);
      let c = cost(x);
      for (const step of [12, 6, 3, 1.5, 0.75]) {
        let moved = true, guard = 0;
        while (moved && guard++ < 60) {
          moved = false;
          for (let i = 0; i < 4; i++) for (const s of [step, -step]) {
            const y = x.slice(); y[i] += s;
            if (!ok(y)) continue;
            const cy = cost(y);
            if (cy < c - 1e-4) { x = y; c = cy; moved = true; }
          }
        }
      }
      if (c < bestC) { bestC = c; best = x; }
    }
    const out = best.map(v => Math.round(v));
    return { cmyk: out, de: de2000(forward(profile, out), lab), predicted: forward(profile, out) };
  }

  // 일반 변환 경로: Lab -> sRGB -> CMYK
  const naiveFromLab = lab => naiveCmyk(labToRgb(lab));

  // 출력물을 찍어 비교한 뒤 다음 값 제안
  function refine(profile, used, target, printed, opt = {}) {
    if (de2000(target, printed) < 1) return used.slice();
    if (profile) {
      const aim = [clamp(target[0] + (target[0] - printed[0]), 0, 100), target[1] + (target[1] - printed[1]), target[2] + (target[2] - printed[2])];
      return inverse(profile, aim, { ...opt, start: used }).cmyk;
    }
    const a = naiveFromLab(target), b = naiveFromLab(printed);
    return used.map((v, i) => Math.round(clamp(v + (a[i] - b[i]), 0, 100)));
  }

  G.UVC = { rgbToLab, labToRgb, hex, naiveCmyk, naiveFromLab, cmykPreview, de2000, makeChart, chartEps, homography, forward, inverse, refine, clamp };
})(typeof window !== 'undefined' ? window : globalThis);
