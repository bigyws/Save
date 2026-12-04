# 선물용 주차카드 6가지 문구를 EPS(벡터)로: 흰 글씨는 뚫어서 투명하게
import sys, os, secrets, segno
from fontTools.ttLib import TTCollection
from fontTools.pens.basePen import BasePen

OUT = sys.argv[1]
GLOW = len(sys.argv) > 2 and sys.argv[2] == 'glow'
W, H = 1200, 1700
SCALE = 595.2756 / W           # A4 폭 210mm 에 맞춤
BASE = 'https://bigyws.github.io/Save/parking-gift/?c='
ABC = 'abcdefghjkmnpqrstuvwxyz23456789'
DESIGNS = [
    (1, ['차주 호출벨'], 'QR이 초인종이에요. 찍으면 달려갑니다'),
    (2, ['부르면 달려가요'], '막혔다면 QR 한 번이면 출동합니다'),
    (3, ['길막 죄송해요'], 'QR 찍어 주시면 바로 빼드릴게요'),
    (4, ['5분 대기조'], 'QR 찍으면 차주가 바로 출동합니다'),
    (5, ['금방 와요'], '급하시면 QR, 번개처럼 갈게요'),
    (6, ['죄송합니다.', '금방 달려갈게요.'], 'QR 찍어 주시면 바로 빼드릴게요'),
]

def load(weight):
    col = TTCollection(f'/usr/share/fonts/opentype/noto/NotoSansCJK-{weight}.ttc')
    f = [x for x in col.fonts if 'KR' in x['name'].getDebugName(4)][0]
    return {'font': f, 'cmap': f.getBestCmap(), 'gs': f.getGlyphSet(), 'hmtx': f['hmtx'], 'upm': f['head'].unitsPerEm}
FONTS = {900: load('Black'), 700: load('Bold'), 500: load('Medium')}
CAP = 733

def width(text, weight, size):
    F = FONTS[weight]
    return sum(F['hmtx'][F['cmap'][ord(ch)]][0] for ch in text) * size / F['upm']

def fit(lines, start, weight, maxw, minimum):
    s = start
    while max(width(t, weight, s) for t in lines) > maxw and s - 4 > minimum:
        s -= 4
    return s

class PSPen(BasePen):
    def __init__(self, gs, ox, oy, k, out):
        super().__init__(gs); self.ox, self.oy, self.k, self.o = ox, oy, k, out
    def p(self, pt): return f'{self.ox + pt[0]*self.k:.2f} {self.oy + pt[1]*self.k:.2f}'
    def _moveTo(self, pt): self.o.append(self.p(pt) + ' m')
    def _lineTo(self, pt): self.o.append(self.p(pt) + ' l')
    def _curveToOne(self, a, b, c): self.o.append(f'{self.p(a)} {self.p(b)} {self.p(c)} c')
    def _closePath(self): self.o.append('h')

def text_path(text, weight, size, x, y_base):
    """화면 좌표(위가 0)의 기준선 위치에 글자 외곽선 경로"""
    F = FONTS[weight]; k = size / F['upm']; out = []; cx = x
    for ch in text:
        g = F['cmap'][ord(ch)]
        F['gs'][g].draw(PSPen(F['gs'], cx, H - y_base, k, out))
        cx += F['hmtx'][g][0] * k
    return out


RING = 0.09   # 동그라미 링 굵기: 글자 굵기(약 0.18)의 절반
def circled_line(text, weight, size, x, y_base):
    """'① QR 찍기' 처럼 맨 앞 동그라미 숫자를 굵은 링으로 직접 그림"""
    F = FONTS[weight]; k = size / F['upm']
    first, rest = text[0], text[1:]
    adv = F['hmtx'][F['cmap'][ord(first)]][0] * k
    digit = str(ord(first) - 0x245F)
    cx, cy = x + adv / 2, (H - y_base) + 0.38 * size     # PS 좌표 (위가 +)
    ro = 0.45 * size; ri = ro - RING * size
    out = [f'{cx+ro:.2f} {cy:.2f} m', f'{cx:.2f} {cy:.2f} {ro:.2f} 0 360 arc', 'h',
           f'{cx+ri:.2f} {cy:.2f} m', f'{cx:.2f} {cy:.2f} {ri:.2f} 360 0 arcn', 'h']
    ds = size * 0.62
    dw = width(digit, 900, ds)
    out += text_path(digit, 900, ds, cx - dw / 2, H - (cy - CAP * ds / 1000 / 2))
    out += text_path(rest, weight, size, x + adv, y_base)
    return out

def rrect(x, y, w, h, r):
    X, Y = x, H - y - h   # 아래 왼쪽
    return [f'{X+r:.2f} {Y:.2f} m', f'{X+w:.2f} {Y:.2f} {X+w:.2f} {Y+h:.2f} {r:.2f} arct',
            f'{X+w:.2f} {Y+h:.2f} {X:.2f} {Y+h:.2f} {r:.2f} arct', f'{X:.2f} {Y+h:.2f} {X:.2f} {Y:.2f} {r:.2f} arct',
            f'{X:.2f} {Y:.2f} {X+w:.2f} {Y:.2f} {r:.2f} arct', 'h']

def rgb(hexs): return ' '.join(f'{int(hexs[i:i+2],16)/255:.4f}' for i in (1, 3, 5))

def card(did, title, sub, code):
    ps = []
    holes = []
    # 큰 문구
    ts = fit(title, 112 if len(title) > 1 else 124, 900, W - 180, 60)
    lh = round(ts * 1.12)
    y = 375 if len(title) > 1 else 405
    for i, t in enumerate(title): holes += text_path(t, 900, ts, 90, y + i * lh)
    y += (len(title) - 1) * lh
    ss = fit([sub], 58, 500, W - 180, 36)
    holes += text_path(sub, 500, ss, 90, y + 76)
    # QR 자리
    qy = y + 140; qs = min(720, 1280 - qy); qx = (W - qs) / 2
    # 단계 안내
    steps = ['① QR 찍기', '② 내 번호 남기기']
    st = fit(steps, 116, 900, W - 160, 60)
    sw = max(width(t, 900, st) for t in steps)
    sy = qy + qs + 175
    for i, t in enumerate(steps): holes += circled_line(t, 900, st, (W - sw) / 2, sy + i * round(st * 1.15))

    if GLOW: holes += rrect(qx, qy, qs, qs, 44)   # QR 판도 투명
    # 1) 배경 그라데이션 (흰 글씨 자리는 뚫림)
    ps += ['gsave', f'0 0 m {W} 0 l {W} {H} l 0 {H} l h'] + holes + ['eoclip newpath',
           f'<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [0 {H} 0 0] /Extend [true true]',
           f'   /Function << /FunctionType 2 /Domain [0 1] /C0 [{rgb("#1d2230")}] /C1 [{rgb("#0d0f14")}] /N 1 >> >> shfill',
           'grestore']
    # 2) P 마크
    ps += [f'{rgb("#ffc83d")} setrgbcolor'] + rrect(90, 100, 120, 120, 28) + ['fill']
    pw = width('P', 900, 92)
    ps += [f'{rgb("#1a1400")} setrgbcolor'] + text_path('P', 900, 92, 150 - pw / 2, 164 + CAP * 92 / 1000 / 2) + ['fill']
    ps += [f'{rgb("#ffc83d")} setrgbcolor'] + text_path('PARKING CONTACT', 700, 40, 240, 162 + CAP * 40 / 1000 / 2) + ['fill']
    # 3) QR (흰 판 + 검은 칸)
    if not GLOW: ps += ['1 1 1 setrgbcolor'] + rrect(qx, qy, qs, qs, 44) + ['fill']
    q = segno.make(BASE + code, error='m', boost_error=False)
    m = [list(r) for r in q.matrix]; n = len(m)
    cell = int((qs - (130 if GLOW else 80)) // n); ox = qx + (qs - cell * n) / 2; oy = qy + (qs - cell * n) / 2
    ps.append('0 0 0 setrgbcolor')
    for r in range(n):
        c0 = None
        for c in range(n + 1):
            dark = c < n and m[r][c]
            if dark and c0 is None: c0 = c
            if not dark and c0 is not None:
                ps.append(f'{ox + c0*cell:.2f} {H - (oy + (r+1)*cell):.2f} {(c - c0)*cell:.2f} {cell:.2f} rectfill'); c0 = None
    # 4) 카드 번호 (작은 회색)
    label = 'No. ' + code.upper()
    ps += [f'{rgb("#4b5263")} setrgbcolor'] + text_path(label, 500, 26, W - 60 - width(label, 500, 26), H - 40) + ['fill']

    bw, bh = round(W * SCALE + .5), round(H * SCALE + .5)
    head = ['%!PS-Adobe-3.0 EPSF-3.0', f'%%BoundingBox: 0 0 {bw} {bh}', f'%%HiResBoundingBox: 0 0 {W*SCALE:.4f} {H*SCALE:.4f}',
            f'%%Title: 주차카드 {did}번 {code}', '%%Creator: parking-gift', '%%LanguageLevel: 3', '%%Pages: 1', '%%EndComments',
            'save', '/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def',
            f'{SCALE:.6f} dup scale']
    return '\n'.join(head + ps + ['restore', 'showpage', '%%EOF']) + '\n'

os.makedirs(OUT, exist_ok=True)
for did, title, sub in DESIGNS:
    code = ''.join(ABC[secrets.randbelow(len(ABC))] for _ in range(10))
    name = f'주차카드_{did}번_{code}' + ('_축광' if GLOW else '') + '.eps'
    with open(os.path.join(OUT, name), 'w', encoding='latin-1', errors='ignore') as f:
        f.write(card(did, title, sub, code))
    print(name)
