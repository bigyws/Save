"""아침 뉴스 브리핑: 종합·경제·국제 헤드라인을 모아 텔레그램으로 글과 음성(남성 목소리)을 보냅니다.

사용법
  python briefing.py              # 뉴스를 모아 텔레그램으로 보내기 (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID 필요)
  python briefing.py --dry-run    # 보내지 않고 out/ 폴더에 briefing.mp3, message.html 만 만들기
  python briefing.py --chat-id    # 봇에게 말을 건 사람들의 채팅 ID 알려주기 (처음 설정할 때)

환경 변수
  WAIT_UNTIL=07:00  이 시각(한국 시간)보다 일찍 시작하면 그때까지 기다렸다가 보냅니다.
"""

import asyncio
import html
import json
import os
import re
import sys
import time
import urllib.request
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

KST = timezone(timedelta(hours=9))
VOICE = "ko-KR-InJoonNeural"  # 한국어 남성 목소리
RATE = "+5%"                  # 말하기 속도 (조금 빠르게)
PER_SECTION = 5               # 분야마다 기사 수
MAX_AGE_HOURS = 20            # 이보다 오래된 기사는 빼기

# 분야마다 앞의 주소부터 쓰고, 기사가 모자라면 다음 주소로 채웁니다.
SECTIONS = [
    ("종합", [
        # 구글 뉴스 한국 '주요 뉴스': 여러 언론사 기사 중 중요한 순서, 같은 사건은 하나로 묶임
        "https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko",
        "https://www.yna.co.kr/rss/news.xml",
    ]),
    ("경제", [
        "https://www.yna.co.kr/rss/economy.xml",
        "https://news.sbs.co.kr/news/SectionRssFeed.do?sectionId=02&plink=RSSREADER",
    ]),
    ("국제", [
        "https://www.yna.co.kr/rss/international.xml",
        "https://news.sbs.co.kr/news/SectionRssFeed.do?sectionId=07&plink=RSSREADER",
    ]),
]

# 브리핑에 어울리지 않는 기사 (사진, 인사, 부고, 게시판 등)
SKIP_WORDS = ["[포토]", "[사진]", "[인사]", "[부고]", "[게시판]", "[화촉]", "[모멘트]",
              "[그래픽]", "[영상]", "[날씨]", "[오늘의 운세]", "[표]", "[전국 주요",
              "헤드라인", "[일지]", "주요 일정", "이시각", "이 시각", "[모음]", "[주요뉴스]"]

ORDINALS = ["첫 번째", "두 번째", "세 번째", "네 번째", "다섯 번째",
            "여섯 번째", "일곱 번째", "여덟 번째", "아홉 번째", "열 번째"]
WEEKDAYS = "월화수목금토일"

# 뉴스 제목에 자주 나오는 한자 → 읽는 말
HANJA = {"美": "미국 ", "中": "중국 ", "日": "일본 ", "北": "북한 ", "南": "남한 ", "韓": "한국 ",
         "英": "영국 ", "獨": "독일 ", "佛": "프랑스 ", "露": "러시아 ", "印": "인도 ", "伊": "이탈리아 ",
         "與": "여당 ", "野": "야당 ", "檢": "검찰 ", "警": "경찰 ", "軍": "군 ", "靑": "청와대 ",
         "前": "전 ", "現": "현 ", "新": "신 ", "故": "고 ", "對": "대 ", "株": "주식 ", "反": "반 ",
         "親": "친 ", "非": "비 ", "女": "여성 ", "男": "남성 ", "高": "고 ", "低": "저 ", "總": "총 ", "戰": "전쟁 "}


# ---------------------------------------------------------------- 뉴스 모으기

def fetch(url, tries=3):
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (morning news briefing)",
        "Accept": "application/rss+xml, application/xml, text/xml, */*",
    })
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print(f"  ! {url} 가져오기 실패 ({i + 1}/{tries}): {e}")
            time.sleep(3)
    return None


def clean_text(s):
    s = html.unescape(s or "")
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def child_text(el, *names):
    for n in names:
        for c in el:
            tag = c.tag.split("}")[-1]
            if tag == n:
                if n == "link" and c.get("href"):
                    return c.get("href")
                return c.text or ""
    return ""


def parse_feed(data):
    try:
        root = ET.fromstring(data)
    except ET.ParseError as e:
        print(f"  ! 읽기 실패: {e}")
        return []
    items = []
    for el in root.iter():
        if el.tag.split("}")[-1] not in ("item", "entry"):
            continue
        title = clean_text(child_text(el, "title"))
        link = (child_text(el, "link") or "").strip()
        desc = clean_text(child_text(el, "description", "summary", "content"))
        date_s = child_text(el, "pubDate", "published", "updated", "date").strip()
        when = None
        if date_s:
            try:
                when = parsedate_to_datetime(date_s)
            except (TypeError, ValueError):
                try:
                    when = datetime.fromisoformat(date_s.replace("Z", "+00:00"))
                except ValueError:
                    when = None
            if when and when.tzinfo is None:
                when = when.replace(tzinfo=KST)
        source = ""
        m = re.match(r"^(.*\S)\s+-\s+([^-]{1,25})$", title)
        if m and "news.google." in link:
            title, source = m.group(1), m.group(2).strip()
        if "news.google." in link:
            desc = ""  # 구글 뉴스 설명은 제목 반복이라 쓰지 않음
        if title:
            items.append({"title": title, "link": link, "desc": desc, "when": when, "source": source})
    return items


def norm_title(t):
    t = re.sub(r"\[[^\]]*\]|\([^)]*\)", "", t)
    return re.sub(r"[^0-9A-Za-z가-힣]", "", t)[:30]


def short_summary(desc, title):
    s = desc
    # "(서울=연합뉴스) 홍길동 기자 = " 같은 기사 머리 지우기
    s = re.sub(r"^\s*\([^)]*=[^)]*\)\s*([^=]{0,30}?(기자|특파원|논설위원)[^=]{0,10}=)?\s*", "", s)
    s = re.sub(r"^\s*\[[^\]]*\]\s*", "", s)
    s = re.sub(r"^[가-힣]{2,4}\s*(기자|특파원)\s*=?\s*", "", s)
    if not s or norm_title(s)[:15] == norm_title(title)[:15]:
        return "", False
    m = re.search(r"^(.{20,140}?(다|요|음|함)\.)", s)
    if m:
        return m.group(1), True
    if len(s) > 110:
        s = s[:110].rsplit(" ", 1)[0]
    if not s.endswith((".", "…", "다", "요")):
        s += "…"
    return s, False


def collect(now):
    seen = set()
    result = []
    for name, urls in SECTIONS:
        picked = []
        for url in urls:
            if len(picked) >= PER_SECTION:
                break
            print(f"- {name}: {url}")
            data = fetch(url)
            if not data:
                continue
            items = parse_feed(data)
            print(f"  기사 {len(items)}개")
            for it in items:
                if len(picked) >= PER_SECTION:
                    break
                if any(w in it["title"] for w in SKIP_WORDS):
                    continue
                if it["when"] and now - it["when"] > timedelta(hours=MAX_AGE_HOURS):
                    continue
                key = norm_title(it["title"])
                if len(re.findall(r"[가-힣]", it["title"])) < 6 or key in seen:
                    continue
                seen.add(key)
                it["summary"], it["whole"] = short_summary(it["desc"], it["title"])
                picked.append(it)
        result.append((name, picked))
    return result


# ---------------------------------------------------------------- 글·음성 만들기

def date_label(now):
    return f"{now.month}월 {now.day}일 {WEEKDAYS[now.weekday()]}요일"


def build_message(sections, now):
    parts = [f"🗞 <b>{date_label(now)} 아침 뉴스</b>"]
    for name, items in sections:
        if not items:
            continue
        parts.append(f"\n<b>■ {name}</b>")
        for i, it in enumerate(items, 1):
            title = html.escape(it["title"])
            line = f'{i}. <a href="{html.escape(it["link"], quote=True)}">{title}</a>' if it["link"] else f"{i}. {title}"
            if it["source"]:
                line += f" <i>({html.escape(it['source'])})</i>"
            if it["summary"]:
                line += f"\n   <i>{html.escape(it['summary'])}</i>"
            parts.append(line)
    parts.append("\n🔊 아래 음성 브리핑을 눌러 들어 보세요.")
    return "\n".join(parts)


def speakable(s):
    s = re.sub(r"^\s*(\[[^\]]*\]\s*)+", "", s)        # 앞머리 [속보] [종합] 등
    s = re.sub(r"\[[^\]]*\]", " ", s)
    s = re.sub(r"\([^)]*\)", "", s)                  # (현지시간), (영어) 등
    s = s.replace("…", ", ").replace("...", ", ").replace("·", ", ")
    s = re.sub(r"[‘’“”\"'「」『』<>《》〈〉]", "", s)
    s = s.replace("→", ", ").replace("↑", " 상승").replace("↓", " 하락").replace("↔", " 대 ")
    for k, v in HANJA.items():
        s = s.replace(k, v)
    s = s.replace("%", " 퍼센트").replace("&", " 앤 ").replace("vs", " 대 ")
    s = re.sub(r"\s+,", ",", s)
    s = re.sub(r",(\s*,)+", ",", s)
    s = re.sub(r"\s+", " ", s).strip(" ,")
    return s


def build_script(sections, now):
    lines = [f"좋은 아침입니다. {date_label(now)}, 아침 뉴스 브리핑입니다."]
    first = True
    for name, items in sections:
        if not items:
            continue
        lines.append(f"{'먼저' if first else '이어서'} {name} 뉴스입니다.")
        first = False
        for i, it in enumerate(items):
            text = f"{ORDINALS[i]}. {speakable(it['title'])}."
            if it["summary"] and it["whole"]:
                text += f" {speakable(it['summary'])}"
            lines.append(text)
    lines.append("오늘 아침 뉴스 브리핑이었습니다. 안전 운전하시고, 좋은 하루 보내세요.")
    return "\n".join(lines)


async def _tts(text, path):
    import edge_tts
    await edge_tts.Communicate(text, VOICE, rate=RATE).save(path)


def make_audio(text, path):
    for i in range(3):
        try:
            asyncio.run(_tts(text, path))
            if os.path.getsize(path) > 1000:
                return True
        except Exception as e:  # noqa: BLE001
            print(f"  ! 음성 만들기 실패 ({i + 1}/3): {e}")
            time.sleep(5)
    return False


# ---------------------------------------------------------------- 텔레그램

def tg(token, method, fields=None, files=None):
    url = f"https://api.telegram.org/bot{token}/{method}"
    if files:
        boundary = uuid.uuid4().hex
        body = b""
        for k, v in (fields or {}).items():
            body += (f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n").encode()
        for k, (fname, content, ctype) in files.items():
            body += (f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"; filename=\"{fname}\"\r\n"
                     f"Content-Type: {ctype}\r\n\r\n").encode() + content + b"\r\n"
        body += f"--{boundary}--\r\n".encode()
        req = urllib.request.Request(url, data=body, headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    else:
        req = urllib.request.Request(url, data=json.dumps(fields or {}).encode(),
                                     headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b"{}") or {"ok": False, "description": str(e)}


def split_message(text, limit=4000):
    chunks, cur = [], ""
    for block in text.split("\n\n"):
        if cur and len(cur) + len(block) + 2 > limit:
            chunks.append(cur)
            cur = block
        else:
            cur = f"{cur}\n\n{block}" if cur else block
    if cur:
        chunks.append(cur)
    return chunks


def latest_chat_id(token):
    res = tg(token, "getUpdates")
    for u in reversed(res.get("result", []) if res.get("ok") else []):
        chat = (u.get("message") or {}).get("chat")
        if chat:
            return str(chat["id"])
    return ""


def show_chat_ids(token):
    res = tg(token, "getUpdates")
    if not res.get("ok"):
        sys.exit(f"봇 토큰이 맞지 않아요: {res.get('description')}")
    chats = {}
    for u in res.get("result", []):
        msg = u.get("message") or u.get("channel_post") or u.get("my_chat_member") or {}
        chat = msg.get("chat")
        if chat:
            name = chat.get("title") or " ".join(filter(None, [chat.get("first_name"), chat.get("last_name")]))
            chats[chat["id"]] = name
    if not chats:
        print("아직 봇에게 온 메시지가 없어요. 텔레그램에서 내 봇을 열고 아무 말이나 보낸 뒤 다시 실행하세요.")
        return
    print("아래 숫자를 TELEGRAM_CHAT_ID 비밀값으로 넣으세요:")
    for cid, name in chats.items():
        print(f"  {cid}   ({name})")


# ---------------------------------------------------------------- 실행

def wait_until(hhmm):
    h, m = map(int, hhmm.split(":"))
    now = datetime.now(KST)
    target = now.replace(hour=h, minute=m, second=0, microsecond=0)
    secs = (target - now).total_seconds()
    if 0 < secs < 3 * 3600:
        print(f"{hhmm}까지 {int(secs // 60)}분 기다립니다.")
        time.sleep(secs)


def main():
    args = sys.argv[1:]
    dry = "--dry-run" in args
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

    if "--chat-id" in args:
        if not token:
            sys.exit("TELEGRAM_BOT_TOKEN 비밀값이 없어요.")
        show_chat_ids(token)
        return

    if not dry and token and not chat_id:
        chat_id = latest_chat_id(token)
        if chat_id:
            print(f"TELEGRAM_CHAT_ID 비밀값이 없어 봇에게 최근 말을 건 채팅({chat_id})으로 보냅니다.")
            print(f"매일 받으려면 이 숫자 {chat_id} 를 TELEGRAM_CHAT_ID 비밀값으로 넣어 주세요.")

    if not dry and not (token and chat_id):
        sys.exit("TELEGRAM_BOT_TOKEN 과 TELEGRAM_CHAT_ID 비밀값을 먼저 넣어 주세요. (news-briefing/README.md 참고)")

    now = datetime.now(KST)
    sections = collect(now)
    total = sum(len(items) for _, items in sections)
    print(f"모은 기사: {total}개 " + ", ".join(f"{n} {len(i)}" for n, i in sections))
    if total == 0:
        if not dry:
            tg(token, "sendMessage", {"chat_id": chat_id, "text": "⚠️ 오늘은 뉴스를 가져오지 못했어요. 잠시 뒤 다시 확인해 주세요."})
        sys.exit("뉴스를 하나도 가져오지 못했어요.")

    message = build_message(sections, now)
    script = build_script(sections, now)
    os.makedirs("out", exist_ok=True)
    with open("out/message.html", "w", encoding="utf-8") as f:
        f.write(message)
    with open("out/script.txt", "w", encoding="utf-8") as f:
        f.write(script)
    audio_path = "out/briefing.mp3"
    has_audio = make_audio(script, audio_path)
    print("음성:", f"{os.path.getsize(audio_path) // 1024}KB" if has_audio else "실패")
    print("\n" + script + "\n")

    if dry:
        print("--dry-run: 텔레그램으로 보내지 않았습니다. out/ 폴더를 확인하세요.")
        return

    if os.environ.get("WAIT_UNTIL"):
        wait_until(os.environ["WAIT_UNTIL"])

    for chunk in split_message(message):
        res = tg(token, "sendMessage", {"chat_id": chat_id, "text": chunk, "parse_mode": "HTML",
                                        "disable_web_page_preview": True})
        if not res.get("ok"):
            sys.exit(f"글 보내기 실패: {res.get('description')}")

    if has_audio:
        with open(audio_path, "rb") as f:
            audio = f.read()
        title = f"{now.month}월 {now.day}일 아침 뉴스"
        res = tg(token, "sendAudio",
                 {"chat_id": chat_id, "title": title, "performer": "아침 뉴스 브리핑", "caption": "🔊 " + title},
                 {"audio": (f"news-{now:%Y%m%d}.mp3", audio, "audio/mpeg")})
        if not res.get("ok"):
            sys.exit(f"음성 보내기 실패: {res.get('description')}")
    else:
        tg(token, "sendMessage", {"chat_id": chat_id, "text": "⚠️ 오늘은 음성을 만들지 못해 글로만 보냈어요."})
    print("텔레그램으로 보냈습니다.")


if __name__ == "__main__":
    main()
