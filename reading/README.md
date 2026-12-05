# 아침 읽기 → MY BASE 형식 안내

매일 아침 만들어지는 영어 읽기는 구글 드라이브 "MY BASE 읽기 기록" 폴더에 `reading-YYYY-MM-DD.json` 파일로 올라가요.
사이트는 열 때마다 드라이브에서 새 파일을 받아 와요(바뀐 날만). 파일 하나에 하루치 읽기와 함께 `wordbook`, `tests`, `streak` 을 넣어요.
이 저장소의 `reading/` 폴더는 드라이브가 안 될 때 쓰는 예비 자료예요. 형식은 아래와 같아요.
사이트는 이 파일들을 읽어서 읽기 목록, 읽기 화면(단어 뜻, 핵심 질문, 뜻 고르기, 떠올리기, 단어 조각, 한국어 모드), 반복 테스트, 단어 조각 퀴즈, 주간 점검, 학습 현황, 오늘의 문제, 홈의 오늘의 단어 메모와 오늘의 우리말 카드를 그려요.

## 1. 폴더 구성

```
reading/
  index.json          목록과 연속으로 읽은 날
  2026-11-10.json     하루치 읽기 (날짜마다 파일 하나, 한국 시간 기준 날짜)
  wordbook.json       단어장 전체
  tests.json          일요일 주간 점검 결과
  roots.json          지금까지 배운 단어 조각(영어 어근, 예전 한자어) 전체
```

- 사이트는 `index.json`의 `days`에 적힌 날짜 파일만 불러와요.
- 새 날을 넣을 때는 ① 날짜 파일을 만들고 ② `days` 맨 앞에 그 날짜를 넣어요.
- 모두 **JSON**이에요. 큰따옴표만 쓰고, 마지막 항목 뒤에 쉼표를 붙이지 마세요.

## 2. index.json

```json
{
  "streak": 12,
  "days": ["2026-11-10", "2026-11-09", "2026-11-06"]
}
```

| 이름 | 뜻 |
|---|---|
| `streak` | 연속으로 읽은 날 수 |
| `days` | 사이트에 보여 줄 날짜들. 순서는 상관없어요(사이트가 최신순으로 정렬해요) |

## 3. 하루치 파일 (YYYY-MM-DD.json)

| 이름 | 뜻 |
|---|---|
| `date` | 날짜 `"2026-11-19"` |
| `wordCount`, `minutes` | 전체 단어 수, 읽는 데 걸리는 시간(분) |
| `articles` | 글 목록 (아래 표) |
| `gloss` | 본문에 나온 모든 기본형 단어의 뜻. `{ "기본형": { "ko", "parts", "isNew", "note", "choices", "answer" } }`. `choices` 는 반복 테스트의 보기로 써요 |
| `quiz` | 뜻 고르기 문제 |
| `recall` | 떠올리기 문제 (`cloze`, `ko2en`, `pattern` 세 종류) |
| `roots` | 오늘의 단어 조각. `en`(영어 어근). `ko`(한자어)는 2026-12-03부터 만들지 않아요(예전 날 것만 보여요) |
| `kowords` | 홈의 "오늘의 우리말" 카드 3개. 뜻을 잘못 알기 쉬운 우리말을 글자 뜻으로 나눠 보여 줘요(아래 표) |
| `book` | 문제집 "오늘의 문제". 평일에는 추천 문항, 일요일에는 그 주에 틀린 문항(아래 표) |
| `rootQuiz` | 단어 조각 퀴즈. `{ "en": [문제…], "ko": [문제…] }` — quizzes, hquizzes 문서의 `questions` 그대로 |
| `test` | 일요일에만. 주간 점검 `{ "title", "passage": { "paragraphs" }, "items": [문항…] }` — tests 문서 그대로 |
| `result` | 처음에는 `null`. 사이트에서 다 풀면 결과가 들어가요 |

**글 하나 (`articles` 안)**

| 이름 | 뜻 |
|---|---|
| `id` | `"a1"`, `"a2"` … |
| `tag` | `AI`, `수학`, `물리`, `화학`, `생명`, `우주`, `역사`, `인물`, `자연`, `심리`, `게임`, `말`, `스포츠`, `지리`, `예술`, `생활` 중 하나 |
| `title`, `source` | 제목, 출처(주소나 글) |
| `paragraphs` | 문단 목록. 목표 단어는 `{{보이는 형태|기본형}}` 으로 표시 (예: `{{adapted|adapt}}`) |
| `ko`, `titleKo` | 한국어 모드(글 해석 보기)에 쓰는 문단별 해석과 제목 해석. `ko` 는 `paragraphs` 와 개수·순서가 같아요. 있으면 읽기 화면에 "영어 · 같이 보기 · 한국어" 버튼이 나와요 |
| `keyQ` | 핵심 질문 `{ "question", "choices"(4개), "answer", "explain" }` |

**오늘의 우리말 (`kowords` 안, 3개)**

`{ "word": "작위적이다", "parts": [{ "s": "작", "m": "지을" }, { "s": "위", "m": "할" }, { "s": "적", "m": "~의" }], "meaning": "자연스럽지 않고 일부러 꾸민 티가 나다", "trap": "헷갈리기 쉬운 점", "example": "예문", "en": "contrived" }`
- 글자는 한글 소리와 뜻만 써요(한자는 쓰지 않아요). `parts` 대신 `"split": "작(지을) + 위(할) + 적"` 도 돼요.

**오늘의 문제 (`book`)**

`{ "mode": "new" | "review", "stage": "어휘·요약·장문", "book": "기출정식 고2 문제편", "imgKey": "…", "note": "", "items": [문항…], "bonus": [문항…], "more": [{ "day": 5, "stage": "어휘·요약·장문", "items": [문항…] }, …], "write": {…} }`
- 문항: `{ "key": "3-01", "ch": 3, "n": "01", "label": "3장 01번", "page": 46, "slot": 30, "kind": "choice" | "self", "answer": "③", "why": "한 줄 해설", "choices": "(7장만) 보기 글", "words": [{ "w": "empathy", "ko": "공감" }] }`
- 지문은 책에 있어요. 앱에서는 ①~⑤만 누르고, 바로 정답과 `why` 가 나와요. 틀리면 이유(단어 뜻, 흐름 방향, 바꿔 말하기, 시간)를 하나 골라요.
- `kind: "self"` 는 "기출에 적용하기"처럼 정답이 책에 있는 부분이에요. "다 했어요 / 어려웠어요"만 눌러요.
- **더 풀기**: `bonus`(다음 묶음)와 `more`(그다음 묶음들)를 "더 풀기" 버튼을 누를 때마다 한 묶음씩 열어요. `more` 문항에는 `words` 가 없어도 돼요. 푼 묶음은 다음 날 아침 진도 정리에서 next 를 그만큼 넘겨요.
- **주제문 요약 서술형 (`write`)**: 하루 한 지문. `{ "key": "3-01", "label": "3장 01번", "words": [{ "w": "empathy", "ko": "공감" }, …4~5개], "min": 12, "max": 20, "model": "모범 요약문(직접 쓴 문장)", "ko": "주제 한 줄(한국어)" }`. 학생은 핵심 어휘를 모두 넣어 한 문장으로 영작하고, 제출하면 자동 점검(핵심 어휘·단어 수·한 문장·대문자)과 모범 답안이 나와요. 지문 글자는 넣지 않아요.
- 홈 메모와 알림창에 "📒 오늘의 문제 2개 · 46·153쪽"이 다 풀고 영작할 때까지 떠 있어요.

**떠올리기 (`recall` 안)**

- `cloze`: `{ "id", "type": "cloze", "word", "prompt", "hint", "answer", "accept": [허용 철자], "explain" }`
- `ko2en`: `{ "id", "type": "ko2en", "word", "prompt"(한국어 뜻), "hint", "answer", "accept", "explain" }`
- `pattern`(예문 따라 쓰기): `{ "id", "type": "pattern", "word", "example", "exampleKo", "prompt"(한국어 문장), "hint", "model"(모범 답안) }`

**꼭 지킬 것**

1. 본문의 `{{…|기본형}}` 기본형은 모두 `gloss`에 있어야 해요. 없으면 단어를 눌렀을 때 뜻이 안 나와요.
2. `answer`는 `choices` 안의 글자와 **똑같아야** 해요.
3. `roots`의 `examples`는 `{ "word", "split", "ko" }`. `tip`은 있어도 되고 없어도 돼요.

## 4. wordbook.json

```json
[
  { "word": "adapt", "kind": "word", "ko": "적응하다", "parts": "ad + apt", "status": "learning", "box": 2, "encounters": 6, "due": "2026-11-20" }
]
```

`status`: `known`(외운 단어), `shaky`(거의 다 온), `learning`(배우는 중), `expose`(익히는 중)

## 5. tests.json

```json
[
  { "date": "2026-11-15", "pct": 75 }
]
```

## 5-1. roots.json

```json
{
  "en": [{ "date": "2026-11-23", "form": "tain", "part": "어근", "meaning": "붙잡다", "examples": [{ "word": "contain", "split": "con + tain", "ko": "담다" }], "tip": "" }],
  "ko": [{ "date": "2026-11-23", "form": "화", "part": "한자어", "meaning": "될 화", "examples": [{ "word": "화학", "split": "화(될) + 학(배울)", "ko": "물질의 변화를 연구하는 학문" }], "tip": "" }]
}
```

## 5-2. 사이트에서 푼 기록 (드라이브 "MY BASE 읽기 기록" 폴더의 readmarks-날짜.json)

| 이름 | 모양 | 옮길 곳 |
|---|---|---|
| `unknown`, `quiz`, `keyq`, `recall` | readmarks 문서와 같아요. status 는 `correct`, `wrong`, `unknown`(모르겠어요) | `readmarks/<날짜>` |
| `roots.en`, `roots.ko` | `{ "q1": { "status", "picked" } }`. status 에 `unsure`(맞혔지만 헷갈려요)도 있어요 | `marks/<날짜>`, `hmarks/<날짜>` 의 `results` |
| `test` | `{ "items": { "t1": { "section", "status", "picked" 또는 "typed" } }, "summary" }` | `testmarks/<날짜>` |
| `book` | `{ "3-01": { "label", "status", "picked", "reason", "bonus", "at" } }`. status 는 `correct`, `wrong`, `unknown`, 스스로 표시한 `done`, `hard`. reason 은 틀린 이유. 더 풀기로 푼 문항도 같은 모양(`bonus: true`) | `bookplan/main` (진도와 틀린 문항) |
| `write` | 주제문 요약 서술형 `{ "key", "label", "text"(학생이 쓴 문장), "check": { "used": "4/4", "n": 15, "one": true }, "self": "good" \| "close" \| "retry" \| null, "tries", "at" }` | `bookwrite/main` 의 `answers` (채팅 점검 때 첨삭을 함께 적어요) |
| `result`, `doneAt`, `gloss`, `at` | 사이트 안에서만 써요 | 옮기지 않아요 |

## 6. 지금 아침 읽기 자료에서 옮길 때

| 지금 있는 곳 | MY BASE |
|---|---|
| `readings/<날짜>` 문서의 `articles`, `gloss`, `quiz`, `recall` | 하루치 파일에 그대로 |
| `roots/<날짜>` (영어 어근) | `roots.en` (`form`, `part`, `meaning`, `origin`, `examples`, `tip`) |
| `hroots/<날짜>` (한자어) | `roots.ko` (같은 이름들) |
| `quizzes/<날짜>`, `hquizzes/<날짜>` 의 `questions` | `rootQuiz.en`, `rootQuiz.ko` |
| `tests/<날짜>` (일요일) | `test` |
| `wordbook/main`의 `words` | `wordbook.json` (`word`, `kind`, `ko`, `parts`, `status`, `box`, `encounters`, `due`). `stage`가 `expose`면 `status`를 `"expose"`로 |
| `wordbook/main`의 `testHistory` | `tests.json` (`date`, `pct`만) |
| `roots`, `hroots` 컬렉션 전체 | `roots.json` |

## 7. 예시: 하루치 파일

```json
{
  "date": "2026-11-19",
  "wordCount": 150,
  "minutes": 2,
  "articles": [
    {
      "id": "a1",
      "tag": "자연",
      "title": "Why Cats Purr",
      "source": "예시 글",
      "paragraphs": [
        "Cats purr when they are relaxed, but they also purr when they are hurt. Scientists think purring may help cats {{recover|recover}} because the low sound can {{stimulate|stimulate}} healing."
      ],
      "keyQ": {
        "question": "고양이가 다쳤을 때도 가르랑거리는 까닭으로 알맞은 것은?",
        "choices": ["회복을 돕기 위해서", "배가 고파서", "주인을 부르려고", "잠이 와서"],
        "answer": "회복을 돕기 위해서",
        "explain": "recover(회복하다)를 알면 답이 보여요."
      }
    }
  ],
  "gloss": {
    "recover": { "ko": "회복하다", "parts": "re(다시) + cover(얻다)", "isNew": true, "note": "discover(발견하다)와 헷갈리지 마세요." },
    "stimulate": { "ko": "자극하다, 촉진하다", "parts": "", "isNew": true, "note": "" }
  },
  "quiz": [
    {
      "id": "q1",
      "word": "stimulate",
      "sentence": "The low sound can {{stimulate|stimulate}} healing.",
      "choices": ["자극하다, 촉진하다", "흉내 내다", "멈추게 하다", "숨기다"],
      "answer": "자극하다, 촉진하다",
      "explain": "simulate(흉내 내다)와 철자가 비슷해요."
    }
  ],
  "recall": [
    { "id": "r1", "type": "cloze", "word": "recover", "prompt": "It took a week to r______ from the cold.", "hint": "회복하다", "answer": "recover", "accept": ["recover"], "explain": "" },
    { "id": "r2", "type": "pattern", "word": "recover from", "example": "She recovered from the flu.", "exampleKo": "그녀는 독감에서 회복했다.", "prompt": "나는 감기에서 회복했다.", "hint": "from을 빼먹지 마세요.", "model": "I recovered from my cold." }
  ],
  "roots": {
    "en": { "form": "spect", "part": "어근", "meaning": "보다", "examples": [{ "word": "inspect", "split": "in(안을) + spect", "ko": "점검하다" }], "tip": "" },
    "ko": { "form": "관", "meaning": "볼 관, 보다", "examples": [{ "word": "관찰", "split": "관(볼) + 찰(살필)", "ko": "자세히 살펴봄" }] }
  },
  "result": null
}
```

## 8. 아침 예약 작업과의 연결

아침 예약 작업("아침 신기술 브리핑", 매일 7:21) 설명 안에 이미 들어 있어요(2026-12-03 개편).
- `[5. MY BASE 사이트와 연결]` 가) 사이트에서 푼 기록(readmarks-날짜.json)을 가져와 단어장·어근 복습·점검·문제집 진도에 반영해요. 나) 그날 읽기를 `reading-날짜.json` 으로 드라이브에 올려요(`kowords`, `book`, 글 해석 `ko` 포함).
- `[6. 문제집]` "아침 영어 읽기" 데이터베이스의 `bookplan/main`(61일 추천 순서, 진도 `next`, 틀린 문항 `wrong`)과 `bookkey/ch3·ch4·ch5·ch7·ch9`(정답과 한 줄 해설)로 평일 2문항을 골라요. 새 단어는 `vocabsource/gichul-go2-groups`(문항별 단어장 무리)에서 그날 문항의 단어부터 골라요.
- 아침 작업이 이 폴더에 파일을 올리려면 "MY BASE 읽기 기록" 폴더가 Claude 에 연결된 구글 계정과 **편집자**로 공유되어 있어야 해요.
