# 영어 포켓몬 · 8비트 DMG (English Pokémon 8-bit Quest)

1989년 게임보이(DMG-01) 4색 LCD 감성의 **초등 5~6학년 영어 배틀 미니앱**입니다.
정답을 맞히면 야생 포켓몬 HP가 줄고, 틀리면 내 HP가 줄어요. 포켓몬을 잡아 15종 도감을 완성하고, 모은 코인으로 게임 아이템·현실 보상을 교환합니다.

- **라이브**: https://ppplxd.github.io/english-pokemon-8bit/
- **스프라이트**: `sprites/` 15종 × 앞/뒤 = 30장 (150% 확대, DMG 그레이스케일 필터)
- **문제 은행**: 초등 5~6학년 영어 120문제 내장 + 이모부관리에서 추가문제 등록 가능
- **저장**: 기본은 브라우저 `localStorage`. Apps Script 웹 앱을 연결하면 **Google Sheets와 양방향 동기화**

## 파일 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 앱 본체 (CSS·JS 포함 단일 파일) |
| `sprites/*.png` | 포켓몬 스프라이트 30장 (`{id}_f.png` 앞모습, `{id}_b.png` 뒷모습) |
| `Code.gs` | Google Sheets 연동용 Apps Script 백엔드 (시트에 붙여넣어 웹 앱으로 배포) |
| `.nojekyll` | GitHub Pages에서 Jekyll 처리 없이 정적 파일 그대로 서빙 |

## 게임 구성

- **배틀**: 야생 포켓몬 레벨에 따라 문제 수(HP)가 달라짐 — 약함 5문제 / 비슷함 8~10문제 / 강함 15~18문제. 내 HP는 5.
  - 정답: 상대 HP -1, 코인·XP 획득 (재시도 정답은 절반 보상)
  - 오답: 내 HP -1, 틀린 단어는 '최근 오답 단어'에 기록
  - 5번 틀리면 도망 → 포켓몬센터에서 회복 후 재도전
- **포획**: 상대 HP를 0으로 만들면 몬스터볼(기본 확률) / 슈퍼볼(+25%) / 마스터볼(100%)로 포획
- **도감·센터**: 파티 6마리, 센터 보관함, 같은 포켓몬 3마리 → 진화 (5계열 × 3단계 = 15종)
- **도감 모달**: 카드를 누르면 분류·키·몸무게·진화 정보·설명 표시
- **그림 보드**: 캔버스에 그림을 그려 저장 (하루 첫 저장 +10코인, 이모부 화면에 표시)
- **프렌들리숍**: 힌트권·슈퍼볼·마스터볼 / 현실 보상 교환 요청(달콤 간식 쿠폰 300C · 스티커·그림 도구 500C · 로벅스 기프트카드 1000C)
- **이모부관리** (비밀번호 관리자 비밀번호): 학습 현황 KPI, 보상 승인/보류, 칭찬 보너스(+30/+50/+100), 최근 오답 단어, 최신 그림, 새 문제 추가, 구글 시트 동기화 패널

## Google Sheets 연동

배포된 Apps Script 웹 앱 URL이 `index.html`의 `DEFAULT_API_URL`로 내장되어 있어, **https://ppplxd.github.io/english-pokemon-8bit/** 를 그냥 열면 설정 없이 자동으로 Google Sheets와 동기화됩니다. 연결이 안 되는 환경(오프라인 등)에서는 기존과 똑같이 로컬 저장으로 동작합니다. 연결하면 여러 기기에서 학습 기록·코인·보상 요청이 이어집니다.

### 1) 스프레드시트

Google 계정(`properplxd@gmail.com`)의 비공개 스프레드시트 **「영어 포켓몬 8비트 · 학습·보상 기록」**에 아래 4개 탭이 있습니다 (이모부관리 탭의 `구글 시트 열기` 버튼으로 바로 열 수 있음).

| 탭 | 헤더 | 용도 |
| --- | --- | --- |
| `상태` | `key`, `value`, `updated_at` | 클라우드 동기화용 JSON 상태 (`pk8_profile`, `pk8_inv`, `pk8_dex`, `pk8_weak`, `pk8_doodle_day`, `pk8_doodle`) |
| `학습기록` | `날짜`, `시각`, `구분`, `내용`, `결과`, `코인변동`, `레벨` | 문제 풀이·포획·진화·상점·보상·그림·칭찬 로그 (추가 전용) |
| `보상요청` | `요청ID`, `시각`, `보상명`, `가격`, `상태`, `메모` | 현실 보상 교환 요청. `상태`를 시트에서 직접 `승인`/`보류`/`대기`로 고쳐도 앱의 다음 동기화 때 반영됨 |
| `추가문제` | `d`, `cat`, `q`, `sub`, `ans`, `opt1`, `opt2`, `opt3`, `opt4`, `hint` | 이모부관리에서 추가한 문제. 시트에 행을 직접 추가해도 앱이 불러옴 (`d`=1 초급 / 2 중급 / 3 상급) |

### 2) Apps Script 배포 (처음 한 번, 약 1분)

1. 스프레드시트 → **확장 프로그램 → Apps Script**
2. 기본 `Code.gs` 내용을 지우고 이 저장소의 **`Code.gs` 전체를 붙여넣고 저장**
3. (선택) 함수 목록에서 `setup` 을 한 번 실행 → 탭/헤더가 없으면 만들어 줌 (여러 번 실행해도 안전)
4. **배포 → 새 배포 → 유형: 웹 앱**
   - 실행: **나**
   - 액세스 권한: **모든 사용자**
5. 권한 승인 후 나오는 **웹 앱 URL**(`https://script.google.com/macros/s/…/exec`)을 복사
6. **기본 URL 내장**: 배포된 웹 앱 URL은 `index.html`의 `DEFAULT_API_URL`에 들어 있어 따로 연결할 필요가 없습니다.
   - 새로 배포했거나 다른 시트에 연결할 때는 앱의 **이모부관리 탭 → `Apps Script 웹 앱 URL` 칸에 붙여넣기 → `웹 앱 연결`**
   - 또는 주소 끝에 `?api=<웹 앱 URL>` 을 붙여 한 번 열어도 됩니다: `https://ppplxd.github.io/english-pokemon-8bit/?api=<URL>` → `localStorage.pk8_api_url` 에 저장되어 기본값보다 우선 사용됩니다

> 코드를 고쳐 다시 배포할 때는 **배포 관리 → 수정 → 새 버전**을 선택하세요. URL은 그대로 유지됩니다.
> 웹 앱 액세스가 '모든 사용자'라서 URL을 아는 사람은 시트에 기록을 쓸 수 있습니다. 웹 앱 URL은 가족끼리만 공유하세요.

### 3) 동기화 동작

- **불러오기(JSONP GET)**: 앱을 열 때와 `지금 동기화` 버튼 → `상태`·`보상요청`·`추가문제` 탭을 읽어 로컬과 병합
  - `상태` 키는 `updated_at`(ms) 기준 최신 값이 이김: 클라우드가 더 새로우면 내려받고, 로컬이 더 새로우면 올림
  - `보상요청`·`추가문제` 탭이 기준. 로컬에만 있는 항목은 시트에 추가됨
- **올리기(POST `text/plain`)**: 문제 풀이·포획·진화·상점·보상·칭찬·그림·문제 추가·보상 승인/보류가 생기면 큐에 쌓였다가 순서대로 전송 (실패 시 15초 간격 자동 재시도, 큐는 `localStorage.pk8_queue`에 보존)
  - 서버는 같은 요청ID/같은 문제/같은 로그(최근 15행)의 중복 행을 만들지 않음
  - `상태` 값이 48,000자를 넘으면 건너뜀 (예: 그림 이미지가 큰 경우 `img`를 비우고 시각만 저장)
- 연결 상태는 이모부관리 탭의 **구글 시트 동기화** 박스에 표시됨 (마지막 동기화 시각, 전송 대기 건수)

### API 요약 (`Code.gs`)

| 호출 | 본문 / 파라미터 | 응답 |
| --- | --- | --- |
| `GET ?action=ping` | – | `{ok, service, time}` |
| `GET ?action=load` | `callback=함수명` (JSONP 선택) | `{ok, state:{key:{value, ts, updated_at}}, requests:[{id, at, name, price, status, statusKo, memo}], questions:[{d, cat, q, sub, ans, opts[], hint}], serverTime}` |
| `GET ?action=getLogs` | `limit` (최대 2000) | `{ok, logs:[…], total}` |
| `GET ?action=getState` | – | `{ok, state}` |
| `POST` | `{action:'setState', items:[{key, value, ts}]}` | `{ok, updated, skipped:[{key, reason}]}` |
| `POST` | `{action:'addLog', date, time, kind, content, result, coin, level}` | `{ok, deduped?}` |
| `POST` | `{action:'addRequest', id, at, name, price, status, memo}` | `{ok, id}` |
| `POST` | `{action:'updateRequest', id, status, memo?}` | `{ok, id, status}` |
| `POST` | `{action:'addQuestion', d, cat, q, sub, ans, opts[], hint}` | `{ok, deduped?}` |

- 클라이언트 POST는 `Content-Type: text/plain` 으로 보내 CORS 프리플라이트를 피하고, 응답을 읽지 못하면 `no-cors`로 한 번 더 보냅니다(서버 중복 방지 처리).
- GET 읽기는 JSONP(`callback=`)를 지원합니다.

## 로컬에서 열기

```bash
python3 -m http.server 8000   # 이 폴더에서 실행 후 http://localhost:8000
```

`file://` 로 열어도 동작하지만, 스프라이트 상대경로·폰트 CDN을 쓰므로 간단한 로컬 서버를 권장합니다.

## 디자인 규칙

- 색은 게임보이 4색만: `#0f380f`, `#306230`, `#8bac0f`, `#9bbc0f`
- 폰트: `Galmuri11`(jsDelivr CDN) · `Press Start 2P`(Google Fonts), 실패 시 `monospace` 폴백
- 캐릭터 150% 확대, 폰트 120%, 가로 1줄 헤더, 고대비 EXP 바, 플로팅 피드백 팝업, 갤럭시 Z 폴드8 외부 화면(약 412px) 반응형
