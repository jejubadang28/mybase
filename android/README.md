# MY BASE 위젯 (안드로이드)

홈 화면에 오늘의 문제, 오늘의 단어, 오늘의 우리말, 메모를 보여 주는 작은 앱이에요. 위젯만 있어요.

- 만들기: `android/` 를 바꿔 main 에 올리면 GitHub Actions "위젯 앱 만들기"가 APK 를 만들어 릴리스 `widget` 에 올려요.
- 받기: https://github.com/jejubadang28/mybase/releases/download/widget/mybase-widget.apk
- 연결: 설치한 뒤 MY BASE 앱 → 나 → 위젯 연결. 사이트가 드라이브 주소와 열쇠를 이 앱에 넘겨줘요(폰 안에만 저장, 저장소에는 없음).
- 자료: 사이트와 같이 Apps Script 의 `load`(메모, 문제집 기록, 본 단어)와 `readings`(최근 읽기 4일 치, 바뀐 날만)를 불러요. Code.gs 는 고치지 않아요.
- 새로 고침: 한 시간쯤마다(폰이 정해요), 위젯의 ↻, 앱의 '지금 새로 고치기'.
- 서명 열쇠: `signing.enc` (DRIVE_KEY 로 잠금). 지우거나 바꾸면 폰에서 업데이트가 안 되고 지웠다 다시 깔아야 해요.
- 코드: Java, 안드로이드 기본 기능만 써요(라이브러리 없음). minSdk 26.
