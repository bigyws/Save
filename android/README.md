# 자전거속도계 안드로이드 앱

웹 속도계(`bike-speedometer/`)를 그대로 보여 주는 앱입니다. 화면은 https://bigyws.github.io/Save/bike-speedometer/ 를 열고(한 번 열면 인터넷 없이도 열림), 웹으로는 안 되는 것만 앱이 맡습니다.

- **벨**: 알람 소리로, 폰 스피커를 지정해서 울립니다. 블루투스 이어폰이 연결돼 있어도 폰 스피커로 나옵니다. 울리는 동안 알람 볼륨을 최대로 올렸다가 되돌립니다. (`Bell.java`)
- **블루투스 센서**: 앱 안 웹 화면은 웹 블루투스를 못 써서 앱이 직접 연결하고 값을 넘깁니다. 지난번 센서는 앱을 열면 자동으로 다시 연결합니다. (`Ble.java`, 웹 쪽 `bike-speedometer/native.js`)
- 음악 파일 고르기, 화면 켜 두기, 폰 배터리, 블루투스 설정 열기 (`MainActivity.java`)

## 만들기

`android/` 가 바뀌면 GitHub Actions(`.github/workflows/android-app.yml`)가 APK를 만들어 릴리스 `bike-speedometer-app` 에 올립니다.

- 받기: https://github.com/bigyws/Save/releases/download/bike-speedometer-app/bike-speedometer.apk
- 서명 키는 빌드할 때마다 새로 만들어집니다. 새 APK를 설치할 때 "앱이 설치되지 않음"이 나오면 예전 앱을 지우고 설치하세요. 화면 변경은 웹에서 바로 반영되므로 앱을 다시 설치할 일은 드뭅니다.
