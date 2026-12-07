// 학부모 방문 QR: 페이지들이 함께 쓰는 도우미
(function () {
  const CFG = window.SV_CONFIG || {};
  const ERR = {
    BAD_PW: '비밀번호가 맞지 않아요.',
    LOCKED: '비밀번호를 5번 틀려서 10분 동안 잠겼어요.',
    NO_RIGHT: '경비실 비밀번호로는 볼 수만 있어요. 관리자 비밀번호로 들어와 주세요.',
    BAD_PHONE: '전화번호를 다시 확인해 주세요.',
    NO_NAME: '학부모 이름을 넣어 주세요.',
    BAD_DATE: '방문 날짜를 다시 골라 주세요. (오늘부터 60일 안)',
    NOT_FOUND: '찾을 수 없어요.',
    BAD_KEY: '이 QR은 더 이상 쓰지 않아요. 경비실에 말씀해 주세요.',
    BUSY: '잠시 후 다시 시도해 주세요.',
    NET: '인터넷 연결을 확인하고 다시 시도해 주세요.',
    SETUP: '아직 설정이 끝나지 않았어요. (config.js / setup.sql)',
    NO_SCHOOL: '학교 이름을 넣어 주세요.',
    SHORT_ADMIN: '관리자 비밀번호는 6자 이상으로 정해 주세요.',
    SHORT_GUARD: '경비실 비밀번호는 4자 이상으로 정해 주세요.',
    SAME_PW: '관리자와 경비실 비밀번호는 서로 다르게 정해 주세요.',
    ALREADY: '이미 처음 설정이 끝났어요. 관리자 비밀번호로 들어가 주세요.',
    NO_STUDENT: '학생 학년·반·이름을 넣어 주세요.',
    NO_PURPOSE: '방문 목적을 골라 주세요.',
    TOO_MANY: '이 번호로 신청한 방문이 너무 많아요. 지난 신청을 확인해 주세요.',
    BAD_LAST4: '뒷자리 숫자 4개를 넣어 주세요.'
  };
  async function api(fn, args) {
    if (!CFG.url || !CFG.key) return { ok: false, error: 'SETUP' };
    const headers = { apikey: CFG.key, 'Content-Type': 'application/json' };
    if (/^eyJ/.test(CFG.key)) headers.Authorization = 'Bearer ' + CFG.key;
    try {
      const res = await fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn,
        { method: 'POST', headers, body: JSON.stringify(args) });
      const j = await res.json().catch(() => null);
      if (res.status === 404) return { ok: false, error: 'SETUP' };
      if (!res.ok || !j) return { ok: false, error: 'NET' };
      return j;
    } catch (e) { return { ok: false, error: 'NET' }; }
  }
  const digits = (s) => String(s || '').replace(/\D/g, '');
  function prettyPhone(s) {
    const d = digits(s);
    if (/^02/.test(d)) return d.replace(/^(02)(\d{0,4}?)(\d{0,4})$/, (m, a, b, c) => [a, b, c].filter(Boolean).join('-'));
    if (d.length <= 3) return d;
    if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
    if (d.length <= 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7, 11);
  }
  const phoneOk = (s) => /^(01\d{8,9}|02\d{7,8}|0[3-9]\d{8,9}|050\d{8,9})$/.test(digits(s));
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  function dateKo(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return `${m}월 ${d}일 (${WD[dt.getDay()]})`;
  }
  function seoulToday(offset) {
    const t = new Date(Date.now() + 9 * 3600e3 + (offset || 0) * 86400e3);
    return t.toISOString().slice(0, 10);
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const errText = (r) => ERR[r && r.error] || '잠시 후 다시 시도해 주세요.';
  // 휴대폰 번호 입력칸: 치는 대로 010-1234-5678 모양으로
  function phoneInput(el) {
    el.addEventListener('input', () => { el.value = prettyPhone(el.value); });
  }
  const store = {
    get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} },
    sget(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } },
    sset(k, v) { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch (e) {} }
  };
  window.SV = { api, digits, prettyPhone, phoneOk, dateKo, seoulToday, esc, errText, phoneInput, store,
    $: (id) => document.getElementById(id) };
})();
