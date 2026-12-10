# 선물용 주차카드

빈 카드를 먼저 인쇄해서 선물하고, 받은 분이 QR을 처음 찍을 때 차량번호·전화번호를 등록하는 방식입니다.

- 카드 인쇄: https://bigyws.github.io/Save/parking-gift/print.html (문구 6가지 중 골라 개수 정하기, A4 한 장에 1개 또는 4개)
- 카드 QR 주소: `https://bigyws.github.io/Save/parking-gift/?c=카드번호`
- 받은 분: 등록(차량번호, 전화번호 선택, 한마디, 비밀번호 4자리) → 텔레그램에서 시작(START) → 끝
- 카드 주인: 카드 화면 아래 **카드 주인이세요? 카드 관리** → 비밀번호 → 차량번호·전화번호 고치기, 테스트 알림, 비밀번호 바꾸기, 카드 초기화
- 알림은 봇 **하나**로 모두에게 갑니다. 받은 분이 봇을 만들 필요가 없습니다.
- 같은 카드는 30초에 한 번만 알림, 비밀번호 5번 틀리면 10분 잠금.

## 처음 한 번 설정 (카드 주신 분)

1. **알림 봇 만들기**: 텔레그램 BotFather → `/newbot` → 이름(예: 주차 알림) → 아이디(끝이 bot) → 토큰 복사.
2. **Supabase 가입**: https://supabase.com → Start your project → GitHub나 이메일로 가입 → New project (이름 아무거나, 비밀번호 아무거나, Region은 Seoul).
3. **설정 실행**: 왼쪽 **SQL Editor** → New query → `setup.sql` 내용을 통째로 붙여넣기 → 맨 위 `'여기에-봇-토큰'` 을 1번 토큰으로 바꾸기 → **Run**.
4. **주소와 키 넣기**: Project Settings → API (또는 Data API / API Keys)에서 **Project URL** 과 **anon public**(또는 publishable) 키를 복사해 `config.js` 에 넣기.

봇 토큰은 데이터베이스 안에만 저장되고 페이지에는 나오지 않습니다. 봇을 바꾸려면 `setup.sql` 을 새 토큰으로 다시 Run 하면 됩니다(등록된 카드는 그대로, 텔레그램 연결은 다시 해야 함).
