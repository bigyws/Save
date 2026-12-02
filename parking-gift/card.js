// 선물용 주차카드 그림 (1200 x 1700, A4 비율)
window.PARKING_DESIGNS = [
  { id: 1, title: ['차주 호출벨 🔔'], sub: 'QR이 초인종이에요. 찍으면 달려갑니다' },
  { id: 2, title: ['부르면 달려가요'], sub: '막혔다면 QR 한 번이면 출동합니다' },
  { id: 3, title: ['길막 죄송해요'], sub: 'QR 찍어 주시면 바로 빼드릴게요' },
  { id: 4, title: ['5분 대기조'], sub: 'QR 찍으면 차주가 바로 출동합니다' },
  { id: 5, title: ['금방 와요 🏃'], sub: '급하시면 QR, 번개처럼 갈게요' },
  { id: 6, title: ['죄송합니다.', '금방 달려갈게요.'], sub: 'QR 찍어 주시면 바로 빼드릴게요' }
];

(function () {
  const F = '"Noto Sans KR", "Apple SD Gothic Neo", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  function makeQr(text) { const qr = qrcode(0, 'M'); qr.addData(text); qr.make(); return qr; }
  function qrCanvas(qr, size) {
    const n = qr.getModuleCount();
    const cell = Math.floor(size / n);
    const c = document.createElement('canvas');
    c.width = c.height = cell * n;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (qr.isDark(r, col)) g.fillRect(col * cell, r * cell, cell, cell);
    return c;
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function fit(g, lines, start, weight, maxW, min) {
    let s = start;
    do { g.font = `${weight} ${s}px ${F}`; } while (Math.max(...lines.map((t) => g.measureText(t).width)) > maxW && (s -= 4) > min);
    return s;
  }

  let fontsReady = null;
  function loadFonts() {
    if (!fontsReady) {
      fontsReady = Promise.all([
        document.fonts.load('900 80px "Noto Sans KR"'),
        document.fonts.load('500 40px "Noto Sans KR"'),
        document.fonts.load('700 40px "Noto Sans KR"')
      ]).catch(() => {});
    }
    return fontsReady;
  }

  // design: { title: [줄...], sub }, code: 카드 번호 (작게 표시)
  window.drawParkingCard = async function (qrText, design, code) {
    await loadFonts();
    const W = 1200, H = 1700;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');

    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1d2230'); grad.addColorStop(1, '#0d0f14');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);

    // P 마크
    g.fillStyle = '#ffc83d'; roundRect(g, 90, 100, 120, 120, 28); g.fill();
    g.fillStyle = '#1a1400'; g.font = `900 92px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('P', 150, 164);
    g.textAlign = 'left'; g.fillStyle = '#ffc83d'; g.font = `700 40px ${F}`;
    g.fillText('PARKING CONTACT', 240, 162);

    // 큰 문구 (한 줄 또는 두 줄)
    const lines = design.title;
    g.textBaseline = 'alphabetic';
    const ts = fit(g, lines, lines.length > 1 ? 112 : 124, 900, W - 180, 60);
    const lh = Math.round(ts * 1.12);
    let y = lines.length > 1 ? 375 : 405;
    g.fillStyle = '#ffffff';
    lines.forEach((t, i) => g.fillText(t, 90, y + i * lh));
    y += (lines.length - 1) * lh;

    // 작은 문구
    g.fillStyle = '#c3c8d1';
    fit(g, [design.sub], 58, 500, W - 180, 36);
    g.fillText(design.sub, 90, y + 76);

    // QR
    const qy = y + 140;
    const qs = Math.min(720, 1280 - qy);
    const qx = (W - qs) / 2;
    g.fillStyle = '#ffffff'; roundRect(g, qx, qy, qs, qs, 44); g.fill();
    const qc = qrCanvas(makeQr(qrText), qs - 80);
    g.imageSmoothingEnabled = false;
    g.drawImage(qc, qx + (qs - qc.width) / 2, qy + (qs - qc.height) / 2);

    // 단계 안내: 큰 흰 글씨 두 줄
    const steps = ['① QR 찍기', '② 내 번호 남기기'];
    const ss = fit(g, steps, 116, 900, W - 160, 60);
    const sw = Math.max(...steps.map((t) => g.measureText(t).width));
    g.fillStyle = '#ffffff';
    const sy = qy + qs + 175;
    steps.forEach((t, i) => g.fillText(t, (W - sw) / 2, sy + i * Math.round(ss * 1.15)));

    if (code) {
      g.textAlign = 'right'; g.fillStyle = '#4b5263'; g.font = `500 26px ${F}`;
      g.fillText('No. ' + code.toUpperCase(), W - 60, H - 40);
    }
    return c;
  };
})();
