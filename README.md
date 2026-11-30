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

앞유리에 둔 QR을 찍으면 차량번호 입력창이 나오고, **내 차량번호를 정확히 입력해야만** 차주 전화번호가 보입니다 (전화하기·문자하기 버튼).

- QR 만들기: https://bigyws.github.io/Save/parking/
- `parking-original/`: 차량번호로 연락처를 여는 첫 버전을 그대로 보관한 **원본** (https://bigyws.github.io/Save/parking-original/)
- 차량번호와 전화번호를 넣고 **저장하고 QR 만들기** → **주차카드 저장**으로 인쇄용 그림을 받습니다.
- 전화번호는 차량번호를 열쇠로 암호화(AES)되어 QR 주소 안에만 들어 있습니다. 서버나 데이터베이스에 저장되지 않습니다.
- 번호를 바꾸려면 새로 만들어 QR을 다시 인쇄하세요.
- 폰 앱처럼 쓰기: 위 주소를 열고 홈 화면에 추가(안드로이드는 **홈 화면에 앱 추가** 버튼, 아이폰은 Safari 공유 → 홈 화면에 추가). 한 번 열면 인터넷이 약해도 열립니다.
