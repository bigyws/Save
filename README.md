# Save

## 말씀 키링

NFC 키링을 휴대폰에 대면 하루 한 구절 말씀 카드가 열리는 앱입니다 (한국어·English·日本語·中文, 읽어주기, 보관함, 교회소식).

| 폴더 | 내용 | 주소 |
|---|---|---|
| `bible-keyring-original/` | **원본** (다른 교회용으로 복사하는 틀) | https://bigyws.github.io/Save/bible-keyring-original/ |
| `churches/pungsunghan/` | 풍성한교회용 | https://bigyws.github.io/Save/churches/pungsunghan/ |
| `bible-keyring/` | 작업용 복사본, 말씀 데이터 만드는 도구 | https://bigyws.github.io/Save/bible-keyring/ |

- 풍성한교회 NFC 키링에 넣을 주소: `https://bigyws.github.io/Save/churches/pungsunghan/?tag=1`
- 키링을 나눠 준 뒤에는 저장소 이름(Save)과 폴더 이름을 바꾸지 마세요. 바꾸면 키링이 열리지 않습니다.
- 키링 인쇄 파일: `churches/pungsunghan/keyring/`

## 직장인 아침저녁 명언카드

NFC 키링을 대면 직장인을 위한 명언 카드가 하루 두 장(아침 카드, 오후 3시부터 저녁 카드) 열립니다. 읽어주기, 카드 그림 공유, 보관함, 선물용, 회사 로고 버전. 자세한 내용은 `morning-keyring/README.md`.

- 기본 키링 주소: `https://bigyws.github.io/Save/morning-keyring/?tag=1`
- 회사 버전 예시: `https://bigyws.github.io/Save/morning-keyring/company/sample/?tag=1`
- 선물 키링 만들기: https://bigyws.github.io/Save/morning-keyring/gift/

## 우리들의 추억 앨범

폰으로 사진·동영상을 올려 폴라로이드·필름·금빛 액자로 함께 걸어두는 앨범입니다. 앨범 비밀번호로 우리끼리만 봅니다.

- 주소: https://bigyws.github.io/Save/memory-album/
- 저장소: 무료 Supabase 프로젝트. 처음 한 번 `memory-album/setup.sql`을 SQL Editor에서 실행하고, 프로젝트 주소와 공개(anon) 키를 `memory-album/config.js`에 넣습니다.
- 동영상은 하나에 50MB까지.

## 잠시 주차 QR

앞유리에 둔 QR을 찍은 사람이 **자기 전화번호**를 남기면, 차주의 **텔레그램**으로 "차 빼주세요 + 그 사람 번호" 알림이 옵니다. 알림의 **전화하기·문자하기** 버튼으로 바로 연락합니다. 차주 번호는 어디에도 보이지 않습니다.

- QR 만들기: https://bigyws.github.io/Save/parking/
- 처음 한 번: 텔레그램 BotFather로 봇 만들기 → 토큰 붙여넣기 → 내 봇에서 시작(START) → 연결 확인 → 차량번호 넣고 QR 만들기 → **주차카드 저장** 후 인쇄.
- 서버가 없습니다. 페이지가 텔레그램으로 바로 알림을 보냅니다(무료). 봇 토큰은 QR 주소 안에 들어 있으니 이 용도로만 쓰는 봇을 따로 만드세요. 장난 알림이 오면 BotFather에서 `/revoke`로 토큰을 바꾸고 QR을 새로 만드세요.
- 같은 폰에서는 60초에 한 번만 알릴 수 있습니다.
- 선택: 차량 정보에 **내 전화번호**를 넣으면, 상대가 자기 번호를 남긴 뒤에 나에게 바로 전화·문자할 수 있습니다. 이 번호는 QR 주소 안에 들어가니 원하면 안심번호(050…)를 쓰세요.
- 폰 앱처럼 쓰기: 위 주소를 열고 홈 화면에 추가(안드로이드는 **홈 화면에 앱 추가** 버튼, 아이폰은 Safari 공유 → 홈 화면에 추가).
- `parking-original/`: 차량번호를 입력하면 연락처가 보이는 첫 버전 **원본** (https://bigyws.github.io/Save/parking-original/). 첫 버전으로 인쇄한 QR은 자동으로 원본 페이지로 열립니다.

## 선물용 주차카드

빈 카드를 먼저 인쇄해 선물하고, 받은 분이 QR을 처음 찍을 때 차량번호·전화번호를 등록합니다. 알림은 봇 하나로 모두에게 갑니다. 자세한 설정은 `parking-gift/README.md`.

- 카드 인쇄: https://bigyws.github.io/Save/parking-gift/print.html
- 처음 한 번: Supabase에서 `parking-gift/setup.sql` 실행, 주소와 공개 키를 `parking-gift/config.js` 에 넣기

## 학부모 방문 QR

전날 학교에서 학부모 방문(이름·휴대폰 번호·학생·만날 분)을 등록해 두면, 당일 학부모가 경비실 QR을 찍고 번호를 넣었을 때 초록색 **방문 승인** 화면이 뜹니다. 경비실 화면에서는 오늘 방문과 입실 여부가 실시간으로 보입니다. 자세한 내용은 `school-visit/README.md`.

- 방문 관리(관리자·경비실): https://bigyws.github.io/Save/school-visit/admin.html
- 처음 한 번: Supabase SQL Editor에서 `school-visit/setup.sql` 실행 (학교 이름·관리자 비밀번호·경비실 비밀번호 넣기) → 관리자 화면에서 **경비실 QR 인쇄**

## 오늘 밥 한끼 술 한잔 키링

키링에 폰을 대면 고른 동네(또는 지금 위치) 근처 밥집이나 술집을 카카오 지도에서 찾아 캡슐 뽑기 기계로 오늘 갈 곳을 뽑아 줍니다. 자세한 내용은 `lunch-keyring/README.md`.

- 키링 주소: `https://bigyws.github.io/Save/lunch-keyring/?tag=1` (동네를 넣으려면 `&place=신림동`)
- 카카오 JavaScript 키는 `lunch-keyring/config.js`에 들어 있습니다 (`bigyws.github.io` 전용). 카카오 개발자 콘솔에서 카카오맵 사용이 켜져 있어야 합니다.

## 자전거 속도계

블루투스 센서(속도/케이던스 센서, 파워미터, 심박계)를 연결해 검은 화면에 속도·케이던스·파워·심박·거리·주행 시간·평균 속도를 크게 보여 줍니다. GPS를 쓰지 않고 바퀴 회전수로 속도와 거리를 계산하며, 배터리를 아끼도록 순수 검정 배경, 얇은 숫자, 1초에 한 번 갱신, 초절전(속도만) 화면을 씁니다. 화면을 꺼 두었다 켜도 그 사이 거리를 이어서 더합니다.

- 주소: https://bigyws.github.io/Save/bike-speedometer/ (안드로이드 크롬. 아이폰 사파리는 블루투스 연결을 지원하지 않습니다)
- 센서 없이 미리 보기: https://bigyws.github.io/Save/bike-speedometer/?demo=1
- 처음 한 번: 설정에서 바퀴 둘레(타이어 크기)를 고르세요.
