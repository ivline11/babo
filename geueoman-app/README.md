# 그어만 — 그래서 어디서 만남?

친구들 출발역만 넣으면 **모두에게 공평한 만날 동네**를 골라 주고, 그 동네에서 **먹고·마시고·놀 곳과 동선**("식사 → 방탈출 → 카페")까지 짜서 **단톡방에 링크 하나로 공유**하는 모바일 웹앱.

- 배포: https://www.geueoman.xyz (Vercel 기본 주소 https://babo-six.vercel.app)
- 스택: Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · pnpm · Supabase(Postgres) · Vercel
- 지역: 수도권 · 부산 · 대구 · 광주 · 대전 지하철 (지역끼리는 섞어서 찾지 않음)
- 로그인 없음. 기기마다 익명 ID 하나만 쓴다.

---

## 목차

1. [무엇을 하나 (화면별)](#1-무엇을-하나-화면별)
2. [빠른 시작](#2-빠른-시작)
3. [환경변수](#3-환경변수)
4. [데이터베이스 (Supabase)](#4-데이터베이스-supabase)
5. [배포 (Vercel)](#5-배포-vercel)
6. [관리자 화면과 지표](#6-관리자-화면과-지표)
7. [공개 지표 시트 (기말 검정용)](#7-공개-지표-시트-기말-검정용)
8. [폴더 구조](#8-폴더-구조)
9. [API 목록](#9-api-목록)
10. [데이터 파일과 다시 만들기](#10-데이터-파일과-다시-만들기)
11. [명령어](#11-명령어)
12. [테스트](#12-테스트)
13. [개인정보·보안 원칙](#13-개인정보보안-원칙)
14. [문제 해결](#14-문제-해결)
15. [문서](#15-문서)

---

## 1. 무엇을 하나 (화면별)

| 주소 | 화면 | 하는 일 |
|---|---|---|
| `/` | 첫 화면 | **어디서 만날까**: 지역(수도권 ▾) → 출발지 2~8개(역·장소·주소, 📍 내 위치) → 누구랑·뭐할까·언제 → "만날 곳 찾기". **만날 곳 정했어**: 동네를 검색하거나 인기·번화가·지하철역 목록에서 바로 고름 |
| `/r?o=…` | 추천 결과 | 공평한 동네 3곳(사람별 이동 시간 막대, 혼잡도, 오늘 행사) + 각자 출발점. 다트 던지기, 공유하기. 주소에 조건이 다 들어 있어 새로고침해도 같은 결과 |
| `/place/[id]` | 동네 화면 | 지도 + 추천 동선(줄마다 "식사 ─ 카페 ─ 옷가게") + 분류 탭(찜·식사·카페·쇼핑·문화·체험·놀거리·야외·술·운동·숙박) + 가게 검색 + 가는 길. 담기로 내 동선을 만들어 공유 |
| `/s/[shareId]` | 공유 링크 | 친구가 보는 화면. 고른 곳·동선, 👍 반응, "나도 만날 곳 찾기" |
| `/saved` | 찜 | ♡ 누른 가게를 동네별로 모아 봄 (기기에만 저장) |
| `/map` | 만남 지도 | 공유된 결과를 구 단위로 익명 집계. 3기기 이상 모인 것만 보임 |
| `/privacy` | 개인정보 안내 | |
| `/admin` | 관리자 | 지표, 번화가 확인 (로그인 필요, [6장](#6-관리자-화면과-지표)) |

추천 방식, 동선 만드는 규칙, 점수 숫자는 `HOW-IT-WORKS.md`에 있다.

---

## 2. 빠른 시작

필요: **Node 20 이상**, **pnpm**.

```bash
git clone https://github.com/ivline11/babo.git
cd babo/geueoman-app
pnpm install
cp .env.example .env.local   # 3장을 보고 값 채우기
pnpm dev                     # http://localhost:3000
```

- 키가 하나도 없어도 앱은 뜬다. 키가 없는 기능은 꺼지거나 추정값으로 대신한다.
  - 예: 혼잡도 → "추정", 동네 가게 목록 → 비어 있음, 공유 → 서버에 저장하지 않는 임시 링크
- 최소한으로 제대로 쓰려면 `KAKAO_REST_API_KEY`, `NEXT_PUBLIC_KAKAO_JS_KEY`, `NEXT_PUBLIC_SITE_URL` 세 개를 넣는다.
- 같은 폴더에서 개발 서버를 두 개 띄우지 않는다 (`.next` 폴더가 꼬인다). E2E는 별도 폴더(`.next-e2e`)를 써서 괜찮다.

---

## 3. 환경변수

`.env.local`(로컬)과 Vercel → Settings → Environment Variables(배포) **두 곳 모두**에 넣는다.

- 키 값은 절대 커밋하지 않는다. `.env.example`에는 이름만 둔다.
- `NEXT_PUBLIC_`으로 시작하는 값은 브라우저에 그대로 보인다. 비밀 키에는 절대 붙이지 않는다.

### 3.1 기본

| 이름 | 필요도 | 어디서 받나 | 쓰는 곳 |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | 필수 | 로컬 `http://localhost:3000`, 배포 `https://babo-six.vercel.app` (**https 포함**, 끝에 `/` 없이) | 공유 링크, 카톡 미리보기, ODsay Referer |
| `KAKAO_REST_API_KEY` | 필수 | [카카오 개발자](https://developers.kakao.com) → 내 애플리케이션 → 앱 키 → **REST API 키** | 가게 목록·검색, 장소·주소로 출발, 역 좌표 |
| `NEXT_PUBLIC_KAKAO_JS_KEY` | 필수 | 같은 앱의 **JavaScript 키**. 플랫폼 → Web → 사이트 도메인에 `http://localhost:3000`과 배포 주소 등록 | 지도, 카카오톡 공유 |
| `NEXT_PUBLIC_SUPABASE_URL` | 권장 | [Supabase](https://supabase.com) → Project Settings → API → Project URL | 공유 저장, 만남 지도, 통계, 캐시, 호출 상한 |
| `SUPABASE_SERVICE_ROLE_KEY` | 권장 | 같은 화면의 `service_role` 키 (**서버에서만** 씀) | 〃 |

카카오톡 공유는 카카오 개발자 → 제품 링크 관리 → **웹 도메인**에도 배포 주소를 등록해야 PC 카톡에서 열린다.

### 3.2 직접 만드는 비밀값

아무 긴 무작위 문자열을 쓴다. 예: `openssl rand -hex 32`.

| 이름 | 필요도 | 쓰는 곳 |
|---|---|---|
| `CRON_SECRET` | 필수(배포) | 크론 인증. 아래 두 값이 없을 때 대신 쓰임 |
| `ADMIN_SECRET` | 권장 | `/admin/login`에서 입력하는 관리자 비밀번호. 없으면 `CRON_SECRET` |
| `QUERY_SIGNING_SECRET` | 권장 | 결과 ID 서명(공유·만남 지도 위조 방지), 기기 해시 소금. 없으면 `CRON_SECRET` |

### 3.3 데이터 출처

| 이름 | 필요도 | 어디서 받나 | 쓰는 곳 |
|---|---|---|---|
| `SEOUL_OPENAPI_KEY` | 권장 | [서울 열린데이터광장](https://data.seoul.go.kr) → 인증키 신청 | 서울 실시간 혼잡도·연령 비율, 서울 문화행사, 막차 |
| `DATA_GO_KR_KEY` | 권장 | [공공데이터포털](https://www.data.go.kr) 일반 인증키 (계정당 하나) | 행사·날씨·공휴일·상권·운영시간 |
| `ODSAY_API_KEY` | 권장 | [ODsay LAB](https://lab.odsay.com) → **Web 키**, 사용 도메인에 배포 주소 등록 | 버스 포함 실제 경로·시간 (가는 길, 내 위치에서 출발) |
| `ANTHROPIC_API_KEY` | 선택 | [Anthropic Console](https://console.anthropic.com) | 매일 행사 수집 중 웹 팝업·행사 정리 |
| `EVENTS_LLM_MODEL` | 선택 | 기본 `claude-sonnet-5-5` | 〃 |

`DATA_GO_KR_KEY` 하나로 아래 데이터셋마다 **활용 신청**을 해야 그 키로 열린다.

- 한국관광공사 국문 관광정보 서비스 (`KorService2`): 축제, 운영시간
- 한국문화정보원 한눈에보는문화정보: 공연·전시
- 소상공인시장진흥공단 상가(상권)정보: 번화가 중심·가격대 (스크립트에서만 씀)
- 기상청 단기예보: 비 오면 실내 위주
- 한국천문연구원 특일 정보: 공휴일

### 3.4 선택 기능

| 이름 | 기본 | 설명 |
|---|---|---|
| `NAVER_CLIENT_ID` · `NAVER_CLIENT_SECRET` | 없음 | [네이버 개발자](https://developers.naver.com) → 검색 API. 동네 목록 🔥(블로그 글 수), 번화가 별명 확인 스크립트 |
| `HOT_MARKS` | 꺼짐 | `on`이면 동네 목록에 🔥 표시. 네이버 하루 한도 때문에 2026-11-26부터 꺼 둠 (기능은 남아 있음) |
| `GSHEET_WEBHOOK_URL` · `GSHEET_TOKEN` | 없음 | 공개 지표 시트로 단계 기록 복사 ([7장](#7-공개-지표-시트-기말-검정용)) |
| `NEXT_PUBLIC_SHEET_SCRIPT_URL` | 랜딩 때 주소 | 브라우저가 `tab_master`·`tab_event`에 쓰는 Apps Script 주소 ([7장](#7-공개-지표-시트-기말-검정용)) |
| `DISABLE_EXTERNAL_APIS` | 비어 있음 | `1`이면 모든 외부 API를 끄고 대체 동작만 확인 (테스트용) |
| `BUDGET_KAKAO` 등 | 코드 기본값 | 외부 API 하루 호출 상한. 넘으면 대체 동작. `BUDGET_KAKAO`(90000) · `BUDGET_NAVER`(20000) · `BUDGET_ODSAY`(900) · `BUDGET_SEOUL`(20000) · `BUDGET_KCISA`(5000). 바꿀 때만 넣는다 |

### 3.5 정리된 변수 (2026-12-02)

코드가 읽지 않아 지웠다. `.env.local`과 **Vercel에 남아 있으면 지워도 된다**.

| 이름 | 이유 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 앱은 서버에서 `service_role` 키로만 Supabase를 쓴다 |
| `ODSAY_PROXY_URL` | 고정 IP 프록시 대신 Web 키를 쓰기로 함 |
| `TOUR_API_KEY` | `DATA_GO_KR_KEY`의 옛 이름 |
| `TOUR_API_BASE` | 축제 API 주소 덮어쓰기용. 쓰지 않음 |

---

## 4. 데이터베이스 (Supabase)

1. Supabase에서 프로젝트를 만든다.
2. **SQL Editor**에서 아래 파일을 순서대로 붙여넣고 실행한다.

   | 파일 | 만드는 것 |
   |---|---|
   | `supabase/migrations/0001_init.sql` | `shares`(공유), `share_reactions`(👍), `meet_edges`, `events`(행사), `sponsored_slots`, `analytics`(통계) |
   | `supabase/migrations/0002_abuse_guards.sql` | API 하루 호출 상한, 중복 반응 방지 |
   | `supabase/migrations/0003_api_cache.sql` | `api_cache`: 동네 가게 목록을 서버끼리 같이 쓰는 캐시 (20시간, 카카오 정책상 24시간 이내) |

3. Project URL과 `service_role` 키를 환경변수에 넣는다.

- Supabase가 없어도 앱은 돈다. 이때 공유 링크는 서버에 저장하지 않는 `x…` 링크가 되고, 통계·만남 지도는 비어 있다.
- **DB 데이터 삭제는 신중하게.** 공유 링크가 깨지고 지표가 사라진다.

---

## 5. 배포 (Vercel)

1. Vercel에서 GitHub 저장소를 Import 한다.
2. **Root Directory**를 `geueoman-app`으로 지정한다. Framework는 Next.js가 자동으로 잡힌다.
3. 3장의 환경변수를 Production과 Preview에 넣는다.
4. 배포한다. 이후 `main`에 푸시하면 자동 배포된다.
5. 크론(`vercel.json`) 두 개가 자동으로 돈다.

   | 시각 (KST) | 주소 | 하는 일 |
   |---|---|---|
   | 매일 04:00 | `/api/cron/warm` | 1등급 동네 가게 목록 미리 채우기 (첫 방문이 빠르게) |
   | 매일 05:00 | `/api/cron/events` | 행사 수집(공공 API + 웹), 90일 지난 통계 삭제 |

   처음 배포한 뒤에는 행사를 손으로 한 번 모은다.

   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://babo-six.vercel.app/api/cron/events
   ```

6. 권장: Vercel → Firewall에서 `/api/*`를 IP당 분당 60회로 제한한다. 앱 안에도 `/api/start` 30회/분, `/api/route/from` 20회/분 제한이 있다.
7. 도메인을 바꾸면 함께 고칠 곳:
   - `NEXT_PUBLIC_SITE_URL`
   - 카카오: JS 키 사이트 도메인, 제품 링크 관리 → 웹 도메인
   - ODsay Web 키 사용 도메인
   - 네이버 검색 API WEB 설정 (쓰는 경우)

---

## 6. 관리자 화면과 지표

- `/admin/login`에서 `ADMIN_SECRET`(없으면 `CRON_SECRET`)을 입력한다. 로그인은 HttpOnly 쿠키로 유지되고, 15분에 5번 틀리면 잠긴다. 비밀값을 주소에 넣는 방식은 쓰지 않는다.
- `/admin`: 첫 화면 → 찾기 → 동네 화면 → 동선 담기 → 공유 → 공유 링크 열림 → "나도 만날 곳 찾기" 흐름의 숫자, 재방문, API 사용량
- `/admin/districts`: 번화가 중심·이름 확인용 지도

통계 이벤트(`analytics` 테이블)는 익명 기기 ID와 이벤트 이름, 짧은 속성만 남긴다. 주요 이벤트: `view`, `recommend`, `find_click`, `area_browse`, `card_open`, `area_tab`, `route_add`, `save`, `directions`, `select`, `dart`, `share_create`, `route_share`, `share_open`, `share_cta_click`, `share_react`, `map_open`, `gps_allow`, `gps_deny`.

홍보 링크에 `?src=insta`처럼 붙이면 첫 방문 유입 경로로 기록된다 (영문·숫자·`_`·`-`, 20자까지).

---

## 7. 공개 지표 시트 (기말 검정용)

시트에 쓰는 길은 두 가지다.

| 탭 | 누가 보내나 | 설정 |
|---|---|---|
| `tab_master` (방문), `tab_event` (버튼 기록) | **방문자 브라우저**가 중간발표 랜딩과 같은 방식(`?action=insert&table=…&data=…`)으로 직접 | `NEXT_PUBLIC_SHEET_SCRIPT_URL` (비우면 랜딩 때 Apps Script 주소). 로그인 없이 열리는 배포여야 함 |
| `final_log` (검정용 단계) | **Vercel 서버**가 토큰과 함께 POST | `GSHEET_WEBHOOK_URL` · `GSHEET_TOKEN`. 웹 앱 액세스 권한이 **모든 사용자**여야 함 (서버는 구글 로그인이 없음) |

- `tab_master` 칸: `id`(익명 기기 ID 앞 12자) · `landingUrl`(경로와 `?src`·`?utm`만, 공유 링크 ID는 `/s/:id`로 가림) · `ip`(방문자 공인 IP의 앞 두 자리만, `165.132.*.*`. 중간발표 기록과 같은 형식. api.ipify.org로 확인, 실패하면 `unknown`) · `referer`(다른 사이트에서 왔을 때 그 사이트 주소만) · `time_stamp`(KST) · `utm`(`?utm` 또는 `?src`) · `device`(mobile/desktop). 첫 화면을 열 때와 공유 링크를 열 때 한 줄.
- `tab_event` 칸: `id` · `event`(앱 이벤트 이름) · `detail`(동네 ID 등) · `time_stamp`.
- 자동화 브라우저(E2E)와 localhost에서는 보내지 않는다.
- **시트 공유는 "제한됨"으로 둔다** (`tab_master`에 방문자 IP가 있음). 발표 때는 `final_summary`만 보여준다.

### 7.1 `final_log` (서버 → 시트)

`GSHEET_WEBHOOK_URL`과 `GSHEET_TOKEN`이 있으면, 통계 중 다섯 단계만 공개 구글 시트 `final_log` 탭에 한 줄씩 복사된다. Supabase `analytics`에는 전부 남는다.

| 시트 단계 | 앱 이벤트 | 언제 |
|---|---|---|
| `visit` | `view` | 첫 화면을 열 때 |
| `find` | `find_click` | "만날 곳 찾기"를 누를 때 |
| `browse` | `area_browse` | "만날 곳 정했어" → 둘러보기 |
| `route` | `card_open` | 결과 카드의 "추천 동선 보기" |
| `share` | `share_create` · `route_share` | 공유 링크를 만들 때 |

- **칸**: 시각(KST), 익명 기기 ID 앞 12자, 단계, 유입 채널(`?src=` 첫 방문 값, 없으면 `direct`), 장소 ID
- **보내지 않는 것**: 이름, 출발역, 좌표
- **수식 방지**: 시트가 공개라 모든 값은 id 형식 글자만 남기고, 수식이 될 수 있는 값은 앞에 `'`를 붙여 글자로만 들어간다 (`src/lib/funnelSheet.ts`)
- **`final_summary` 탭**: 홍보 링크로 들어온 기기(`src`가 `direct`가 아닌 기기)만 모아 정확 이항검정 p값을 수식으로 계산한다
- **Apps Script**: 저장소 밖에서 관리한다. 설정 순서:
  1. 편집기에서 `setup()`을 한 번 실행
  2. 스크립트 속성 `TOKEN`을 `GSHEET_TOKEN`과 같게 설정
  3. 웹 앱으로 배포하고, 그 `…/exec` 주소를 `GSHEET_WEBHOOK_URL`에 넣기

---

## 8. 폴더 구조

```
geueoman-app/
├─ src/
│  ├─ app/          화면(page.tsx)과 API(route.ts). 아이콘: icon.svg(브라우저 탭), apple-icon, icon-192/512
│  ├─ components/   화면 조각 (MainForm, StationInput, Results, AreaView, AreaMap, RouteSheet …)
│  ├─ engine/       순수 함수만: 지하철 그래프, 추천 점수, 동선, 시간 계산 (fetch·Date.now·Math.random 없음)
│  ├─ services/     엔진 + 외부 API를 묶는 기능 단위 (recommend, area, routes, share, events …)
│  ├─ adapters/     외부 API 호출은 여기만 (카카오, 서울, ODsay, 공공데이터, 네이버, 캐시, 호출 상한)
│  └─ lib/          공용 도구 (env, 스키마(zod), 폼↔주소, 찜·동선 저장, 통계, 공유 이미지 …)
├─ data/            버전 관리되는 데이터 (역·노선, 동네, 번화가, 상권 요약 …) — 10장
├─ scripts/         데이터 만들기·점검 스크립트 (tsx로 실행)
├─ supabase/        DB 마이그레이션
├─ tests/           engine/*.test.ts(단위), golden/(추천 평가 세트), e2e/(Playwright)
└─ public/icons/    장소 아이콘 PNG
```

의존 방향: `app → services → (engine, adapters)`. `engine`은 다른 폴더를 가져오지 않는다. API를 바꿔도 엔진 테스트는 그대로다.

---

## 9. API 목록

모든 입력은 zod로 검사하고, 오류는 짧은 한국어 메시지와 4xx로 돌려준다.

| 메서드 · 주소 | 하는 일 |
|---|---|
| `POST /api/recommend` | 출발지·조건 → 추천 3곳 + 각자 출발점 (`phase=fast` 그래프만, `full` 실시간 혼잡·버스 보정) |
| `GET /api/stations` | 역 자동완성 (화면은 브라우저 안 목록으로 검색) |
| `GET /api/start` | 장소·주소 검색 → 가까운 역과 걸어서 N분 (저장 안 함, 30회/분) |
| `GET /api/nearest` | 내 위치 → 가까운 역 (좌표는 저장 안 함) |
| `GET /api/route/from` | 실제 출발점 → 목적지 ODsay 경로 (저장 안 함, 20회/분) |
| `GET /api/route-detail` | 추천 카드의 사람별 경로 |
| `GET /api/areas` · `/api/areas/browse` | 만날 동네 검색 · 지역별 인기/번화가/지하철역 목록 |
| `GET /api/area` | 동네의 탭·칩별 가게 목록 (캐시 20시간) |
| `GET /api/area/search` | 동네 안 가게 이름 검색 (3km) |
| `GET /api/area/routes` | 추천 동선 줄 (`phase=fast|full`) |
| `GET /api/area/around` | 고른 곳 기준 추천 동선 |
| `GET /api/events` | 날짜·위치 근처 행사 |
| `GET /api/plan` | 옛 v1 코스 (화면에서는 안 씀) |
| `POST /api/share` · `POST /api/share/[id]/react` | 공유 링크 만들기 · 👍 |
| `GET /api/meetmap` | 만남 지도 집계 |
| `POST /api/track` | 통계 이벤트 (+ 공개 시트 복사) |
| `GET /api/cron/events` · `/api/cron/warm` | 크론 (`CRON_SECRET` 필요) |
| `POST /api/admin/login` | 관리자 로그인 |

---

## 10. 데이터 파일과 다시 만들기

| 파일 | 내용 | 만드는 명령 |
|---|---|---|
| `data/subway/edges.json` · `stations.json` | 노선별 역 연결·분, 역 좌표 (수도권 + 부산·대구·광주·대전) | `data:stations`, `data:metro-cities` |
| `data/hotspots.json` | 손으로 고른 동네 (이름, 역, 분위기, 등급) | 직접 편집 |
| `data/hotspots.auto.json` | 역 주변 가게 수로 자동 만든 동네 (손대지 말 것) | `data:auto-hotspots` |
| `data/dest-tiers.json` | 동네 등급 1·2 | 직접 편집 |
| `data/districts.json` · `strips.json` | 번화가 중심·반경, 붙어 있는 번화가 묶음 | `data:districts`, `data:strips` |
| `data/hubs.json` · `hub-names.json` | 역에서 먼 번화가와 그 이름 (이름 덮어쓰기는 `hub-names.json`) | `data:hubs`, `data:hub-names` |
| `data/station-profile.json` · `station-commerce.json` · `station-price.json` | 역 주변 가게 수, 상권 구성, 가격대·연령 | `data:profiles`, `data:commerce`, `data:price` |
| `data/holidays.json` · `hotspot-hours.json` · `last-trains.json` | 공휴일, 운영시간, 막차 | `data:holidays`, `data:hours`, `data:last-trains` |

규칙:
- 카카오 검색 결과 원본은 저장하지 않는다. **개수와 요약만** `data/`에 둔다 (카카오 정책: 24시간 이내 캐시만).
- 상권 데이터는 스크립트에서만 부르고, 앱 실행 중에는 부르지 않는다 (하루 호출 제한).
- **분기마다 한 번** `pnpm data:refresh`를 돌린다.
  - 번화가 중심, 묶음, 역에서 먼 번화가와 그 이름(동네 별명 "신불당" 포함)을 새 상권 데이터로 다시 계산한다.
  - 호출량: 공공데이터 약 2,000회, 카카오 약 3,000회, 네이버 수십 회.
  - 끝나면 `pnpm eval`로 추천 결과를 확인하고, `data/hubs.json`에서 바뀐 이름을 훑어본 뒤 커밋한다.
  - 이상한 이름은 `data/hub-names.json`에 `{ "hub-번호": "이름" }`으로 고친다.
- 지방 도시 노선을 다시 만들 때는 이 순서로 돌린다 (`pnpm data:metro-cities`, 카카오 약 400회):
  `data:metro-cities` → `data:profiles` → `tsx scripts/build-auto-hotspots.ts --add-cities` → `data:commerce` → `data:price` → `tsx scripts/add-city-places.ts` → `data:districts` → `data:strips` → `data:hubs` → `data:hub-names`.
- `data:content`(동네별 컨텐츠 개수)는 번화가 경계 기준이 정해질 때까지 쓰지 않는다.

---

## 11. 명령어

| 명령 | 하는 일 |
|---|---|
| `pnpm dev` | 개발 서버 (http://localhost:3000) |
| `pnpm build` · `pnpm start` | 운영용 빌드 · 실행 (빌드 전에 장소 아이콘 목록을 자동 갱신) |
| `pnpm test` | 단위 테스트 (엔진, 추천 평가 세트, 공개 시트 등) |
| `pnpm test:e2e` | Playwright E2E. 운영용 빌드를 `.next-e2e`에 따로 만들어 3100번 포트로 띄움 |
| `pnpm typecheck` · `pnpm lint` | 타입 검사 · 린트 |
| `pnpm eval` | 추천 평가 세트 30개 실행 → `tests/golden/results.md` |
| `pnpm check:apis` | 외부 API 키가 실제로 응답하는지 확인 |
| `pnpm icons:list` | 장소 아이콘 PNG 목록 갱신 (`public/icons/places/`) |
| `pnpm format` | Prettier |
| `pnpm data:*` | 10장 참고 |

---

## 12. 테스트

- **단위**(`tests/engine/`): 엔진은 순수 함수라 시계·난수를 넣어 주고 결과를 고정해서 본다. `golden.test.ts`가 추천 규칙(공평성 관문, 등급, 다양성)을 지킨다.
- **E2E**(`tests/e2e/main-flow.spec.ts`): 메인 → 결과 → 다트 → 분위기 바꾸기 → 만날 곳 정했어 → 동네 화면 → 담기 → 동선 시트 흐름.
  - Supabase를 끈 채 돌아서 실제 데이터를 쓰지 않는다.
  - 개발 서버와 폴더·포트가 달라 같이 돌려도 된다.
- 커밋 전 기본 점검: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`

---

## 13. 개인정보·보안 원칙

- **좌표를 저장하지 않는다.** 내 위치나 주소는 서버에서 가까운 역으로 바꾼 뒤 버린다.
  - 주소창·공유·DB에는 역 이름과 걷는 분만 들어간다 (`신촌+6`).
  - 실제 출발점은 그 탭의 `sessionStorage`에만 약 100m 단위로 둔다.
- **찜과 내 동선은 기기에만 저장한다** (`localStorage`).
- **만남 지도는 구 단위 익명 집계다.** 3기기 이상 모인 것만 보인다.
- **결과 ID는 서명한다.** 위조된 조건으로 만남 지도나 👍를 오염시킬 수 없다.
- **비밀값 위치**: 서버 환경변수에만 둔다. 주소, 로그, 커밋에는 절대 넣지 않는다.
- **평점·리뷰·혼잡도를 지어내지 않는다.** 출처가 없으면 "정보 없음"이나 "추정"으로 표시한다.
- **광고 표시**: 나중에 광고를 넣으면 항상 "광고"라고 표시하고, 추천 순서를 몰래 바꾸지 않는다.

---

## 14. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 지도가 회색이거나 안 뜸 | `NEXT_PUBLIC_KAKAO_JS_KEY`, 카카오 플랫폼 → Web 사이트 도메인에 지금 주소가 있는지 |
| PC 카톡 공유가 "잘못된 요청" | 카카오 제품 링크 관리 → 웹 도메인에 배포 주소 등록 |
| 동네 가게 목록이 비어 있음 | `KAKAO_REST_API_KEY`, `/admin`의 카카오 하루 사용량 |
| 가는 길이 "지하철 기준"만 나옴 | `ODSAY_API_KEY`, ODsay 사용 도메인, 하루 1,000회 무료 한도 |
| 공유 링크가 `x…`로 시작 | Supabase 환경변수가 없음 (저장하지 않는 임시 링크) |
| 행사가 안 보임 | 크론 실행 여부, `DATA_GO_KR_KEY` 데이터셋별 활용 신청 |
| 카톡 미리보기 이미지가 안 뜸 | `NEXT_PUBLIC_SITE_URL`이 https 배포 주소인지 |
| 로컬 빌드가 이상함 | 개발 서버가 두 개 떠 있지 않은지, `.next` 지우고 다시 |

---

## 15. 문서

| 파일 | 내용 |
|---|---|
| `HOW-IT-WORKS.md` | 추천·동네 화면·동선이 어떻게 계산되는지 (숫자 포함) |
| `checklist.md` | 지금 단계(출시·홍보)와 남은 일 |
| `CLAUDE.md` | 설계 원칙, 기술 결정, 결정 기록 (Claude Code 작업 지침) |
