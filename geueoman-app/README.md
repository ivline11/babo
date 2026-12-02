# 그어만 — 그래서 어디서 만남?

출발역만 넣으면 모두에게 공평한 만날 동네를 추천하고, 그 동네에서 먹고·마시고·놀 곳을 지도로 보여주고, "식사 → 방탈출 → 카페" 같은 동선을 골라 단톡방에 공유하는 웹앱. 만날 동네를 이미 정했으면 바로 그 동네 화면으로 갈 수도 있다.

- 배포: https://babo-six.vercel.app
- 스택: Next.js 15 (App Router) · TypeScript · pnpm · Supabase · Vercel

## 로컬 실행

필요: Node 20 이상, pnpm.

```bash
cd geueoman-app
pnpm install
cp .env.example .env.local   # 아래 "환경변수"를 보고 값 채우기
pnpm dev                     # http://localhost:3000
```

키가 하나도 없어도 앱은 뜬다. 키가 없는 기능은 추정값으로 대신하거나 숨는다. 예: 혼잡도 → "추정", 동네 목록 → 비어 있음, 🔥 → 없음.

## 환경변수

`.env.local`(로컬)과 Vercel → Settings → Environment Variables(배포) **두 곳 모두**에 넣는다. 키 값은 절대 커밋하지 않는다. `.env.example`에는 이름만 둔다.

| 이름 | 꼭 필요? | 어디서 받나 | 쓰는 곳 |
|---|---|---|---|
| `KAKAO_REST_API_KEY` | 필수 | [카카오 개발자](https://developers.kakao.com) → 내 애플리케이션 → 앱 키 → REST API 키 | 동네 화면 가게 목록, 자동 코스, 역 좌표 |
| `NEXT_PUBLIC_KAKAO_JS_KEY` | 필수 | 같은 앱의 JavaScript 키. **플랫폼 → Web → 사이트 도메인**에 `http://localhost:3000`, `https://babo-six.vercel.app` 등록 | 지도 |
| `NEXT_PUBLIC_SUPABASE_URL` | 필수 | [Supabase](https://supabase.com) → Project Settings → API → Project URL | 공유 링크, 만남 지도, 통계, API 사용량 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 필수 | 같은 화면의 `anon` 키 | 〃 |
| `SUPABASE_SERVICE_ROLE_KEY` | 필수 | 같은 화면의 `service_role` 키 (서버에서만 씀) | 〃 |
| `NEXT_PUBLIC_SITE_URL` | 필수 | 로컬 `http://localhost:3000`, 배포 `https://babo-six.vercel.app` (**https 포함**) | 공유 링크, 카톡 미리보기 이미지 |
| `CRON_SECRET` | 필수 | 아무 긴 무작위 문자열 (예: `openssl rand -hex 32`) | 행사 수집 크론 인증, 결과 ID 서명 |
| `ADMIN_SECRET` | 권장 | 긴 무작위 문자열. `/admin/login`에서 입력하는 관리자 비밀번호 (없으면 `CRON_SECRET`을 씀) | 지표·번화가 확인 화면 |
| `QUERY_SIGNING_SECRET` | 선택 | 긴 무작위 문자열. 없으면 `CRON_SECRET`을 씀 | 결과 ID 서명 (공유 위조 방지) |
| `SEOUL_OPENAPI_KEY` | 권장 | [서울 열린데이터광장](https://data.seoul.go.kr) → 인증키 신청 | 실시간 혼잡·연령 비율, 서울 문화행사 |
| `DATA_GO_KR_KEY` | 권장 | [공공데이터포털](https://www.data.go.kr) 일반 인증키 (계정당 하나). 아래 데이터셋마다 **활용 신청**을 해야 그 키로 열림 | 행사·날씨·공휴일·상권 |
| `NAVER_CLIENT_ID` | 선택 | [네이버 개발자](https://developers.naver.com) → Application 등록 → 사용 API **검색**, WEB 설정에 두 주소 등록 | 동네 목록 🔥 (블로그 글 수) |
| `NAVER_CLIENT_SECRET` | 선택 | 같은 앱의 Client Secret | 〃 |
| `HOT_MARKS` | 선택 | `on`이면 동네 목록의 🔥를 켬. **기본은 꺼짐** (2026-11-26: 네이버 하루 한도 초과로 일단 끔, 기능은 남아 있음) | 🔥 표시, 핫플만 칩, 핫플 동선 |
| `ODSAY_API_KEY` | 선택 | [ODsay LAB](https://lab.odsay.com) → **Web 키** (도메인 등록) | 동네 화면 "가는 길" 실제 경로·요금 |
| `ODSAY_PROXY_URL` | 선택 | 고정 IP 프록시를 쓸 때만 (Server 키는 IP 등록이 필요해 Vercel과 안 맞음) | 〃 |
| `ANTHROPIC_API_KEY` | 선택 | [Anthropic Console](https://console.anthropic.com) | 매일 행사 수집 중 웹 팝업 정리 |
| `EVENTS_LLM_MODEL` | 선택 | 기본 `claude-sonnet-5-5` | 〃 |
| `DISABLE_EXTERNAL_APIS` | 테스트용 | `1`이면 모든 외부 API를 끄고 대체 동작 확인 | — |
| `GSHEET_WEBHOOK_URL` | 선택 | 기말 XyZ 검정용 공개 구글 시트의 Apps Script 웹 앱 주소 (`…/exec`) | Apps Script → 배포 → 웹 앱 |
| `GSHEET_TOKEN` | 선택 | 위 스크립트의 스크립트 속성 `TOKEN`과 같은 아무 문자열 | 직접 정함 |

`DATA_GO_KR_KEY`로 활용 신청할 데이터셋:
- 한국관광공사 국문 관광정보 서비스 (`KorService2`)
- 한국문화정보원 한눈에보는문화정보
- 소상공인시장진흥공단 상가(상권)정보
- 기상청 단기예보
- 한국천문연구원 특일 정보

예전 이름 `TOUR_API_KEY`도 아직 읽지만 `DATA_GO_KR_KEY`로 바꾸는 걸 권장한다.

하루 호출 상한(넘으면 대체 동작)은 기본값이 있다. 바꿀 때만 `BUDGET_KAKAO`(90000), `BUDGET_NAVER`(20000), `BUDGET_ODSAY`(900), `BUDGET_SEOUL`(20000), `BUDGET_KCISA`(5000)를 넣는다.

## 공개 지표 시트 (기말 XyZ 검정)

버튼 기록 중 다섯 단계만 공개 구글 시트 `final_log` 탭에 한 줄씩 복사된다 (Supabase `analytics`에는 전부 남음).

| 시트 단계 | 앱 이벤트 | 언제 |
|---|---|---|
| `visit` | `view` | 첫 화면을 열 때 |
| `find` | `find_click` | "만날 곳 찾기"를 누를 때 |
| `browse` | `area_browse` | "만날 곳 정했어" → 둘러보기 |
| `route` | `card_open` | 결과 카드의 "추천 동선 보기" |
| `share` | `share_create` · `route_share` | 공유 링크를 만들 때 |

칸: 시각(KST) · 익명 기기 ID 앞 12자 · 단계 · 유입 채널(`?src=` 첫 방문 값, 없으면 `direct`) · 장소 ID. 이름·출발역·좌표는 보내지 않는다.
`final_summary` 탭이 홍보 링크(`src`가 `direct`가 아닌 기기)만 모아 정확 이항검정 p값을 수식으로 계산한다. 스크립트는 저장소 밖에서 관리 (설정: 편집기에서 `setup()` 한 번 실행, 스크립트 속성 `TOKEN` 설정, 웹 앱 배포).

## 데이터베이스 (Supabase)

1. Supabase에서 프로젝트를 만든다.
2. **SQL Editor**에서 아래 파일을 순서대로 붙여넣고 실행한다.
   1. `supabase/migrations/0001_init.sql`: 공유, 만남 지도, 행사, 통계 테이블
   2. `supabase/migrations/0002_abuse_guards.sql`: API 하루 상한, 중복 방지
   3. `supabase/migrations/0003_api_cache.sql`: 동네 목록을 서버끼리 같이 쓰는 저장소 (없어도 동작하지만 느림)
3. Project URL과 키 3개를 환경변수에 넣는다.

## 배포 (Vercel)

1. Vercel에서 GitHub 저장소를 Import 한다.
2. **Root Directory**를 `geueoman-app`으로 지정한다. Framework는 Next.js가 자동으로 잡힌다.
3. 위 환경변수를 Production과 Preview에 넣는다.
4. 배포한다. 이후에는 `main`에 푸시하면 자동 배포된다.
5. 크론(`vercel.json`) 두 개:
   - 매일 05:00(KST) `/api/cron/events`: 행사 수집, 90일 지난 통계 삭제
   - 매일 04:00(KST) `/api/cron/warm`: 1등급 동네 목록 미리 채우기
   첫 수집은 손으로 한 번 실행한다.
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://babo-six.vercel.app/api/cron/events
   ```
6. 권장: Vercel → Firewall에서 `/api/*`를 IP당 분당 60회로 제한한다.
7. 도메인을 바꾸면 세 곳을 함께 고친다.
   - `NEXT_PUBLIC_SITE_URL`
   - 카카오 JS 키 사이트 도메인
   - 네이버·ODsay에 등록한 주소

## 명령어

| 명령 | 하는 일 |
|---|---|
| `pnpm dev` | 개발 서버 |
| `pnpm test` | 단위 테스트 (엔진, 평가 세트) |
| `pnpm test:e2e` | Playwright E2E (운영용 빌드를 따로 만들어 띄움, 개발 서버와 안 겹침) |
| `pnpm typecheck` · `pnpm lint` | 타입 검사 · 린트 |
| `pnpm eval` | 추천 평가 세트 30개 실행 → `tests/golden/results.md` |
| `pnpm check:apis` | 외부 API 키가 실제로 응답하는지 확인 |
| `pnpm data:*` | 역·동네 데이터 다시 만들기 (`scripts/`, 보통은 필요 없음). `data:content`는 V6-6에서 기준을 고칠 때까지 쓰지 않음 |
| `pnpm data:metro-cities` | 부산·대구·광주·대전 노선·역 다시 만들기 (카카오 약 400회). 그 뒤 `data:profiles` → `tsx scripts/build-auto-hotspots.ts --add-cities` → `data:commerce` → `data:price` → `tsx scripts/add-city-places.ts` → `data:districts` → `data:strips` → `data:hubs` → `data:hub-names` |
| `pnpm data:refresh` | **분기마다 한 번**: 번화가 중심·묶음·역에서 먼 번화가와 그 이름(동네 별명 "신불당" 포함)을 새 상권 데이터로 다시 계산 (공공데이터 약 2,000회, 카카오 약 3,000회, 네이버 수십 회). 끝나면 `pnpm eval`로 추천 결과를 확인하고, `data/hubs.json` 이름 바뀐 것을 훑어본 뒤 커밋. 이상한 이름은 `data/hub-names.json`에 `{ "hub-번호": "이름" }` |

## 문서

- `HOW-IT-WORKS.md`: 추천·동네 화면·동선이 어떻게 계산되는지
- `checklist.md`: 진행 상황과 남은 일
- `CLAUDE.md`: 설계 원칙과 결정 기록 (Claude Code 작업 지침)
