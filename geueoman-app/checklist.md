# 그어만 개발 체크리스트

- 위에서부터 순서대로 진행. 완료 `[x]`, 막힘 `[!]` + 이유 한 줄.
- 설계가 바뀌면 `CLAUDE.md`를 먼저 고친다. `§`는 `CLAUDE.md`의 절 번호.

---

## 1. 키 발급 (본인)
- [x] 서울 열린데이터광장 인증키 (실시간 도시데이터) — `.env.local`, 혼잡도·문화행사 둘 다 확인
- [!] 카카오 REST 키 · JavaScript 키 (`http://localhost:3000` 도메인 등록) — 키 입력됨, 앱에서 카카오맵 사용 설정 켜야 함 (403 OPEN_MAP_AND_LOCAL)
- [x] ODsay 키 (Server / Web 중 선택) — Web 키, localhost 동작 확인
- [!] Supabase 프로젝트 (URL, anon, service role) — 키 연결 확인, `0001_init.sql` 실행 필요
- [!] Vercel 계정 + GitHub 저장소 — 본인 계정 필요

## 2. 프로젝트 세팅
- [x] Next.js 15 + TypeScript + pnpm
- [x] Tailwind + shadcn/ui, ESLint + Prettier
- [x] Vitest, Playwright, zod
- [x] 폴더 구조 (§8)
- [x] `.env.example`, `.env.local` gitignore 확인
- [!] Vercel 미리보기 배포 — Vercel 계정 필요

## 3. API 연결 확인
- [!] `scripts/check-apis.ts`: 서울 혼잡도, 카카오 키워드·카테고리, ODsay 경로, Supabase — 스크립트 완료(`pnpm check:apis`), 키 발급 후 실행
- [x] 서울 API 응답 필드명 정리 — 실제 응답과 zod 스키마 일치 확인 (citydata_ppltn, culturalEventInfo)
- [x] ODsay 키 방식 결정 → §12 기록 — Web 키 (배포 도메인을 ODsay에 추가 등록)

## 4. 데이터
- [x] 랜딩 `EDGES` → `data/subway/edges.json` (노선 24, 역 640)
- [!] 역 좌표 → `data/subway/stations.json` — 스크립트 준비됨(`pnpm data:stations`), 카카오 REST 키 필요
- [x] 후보 장소 150~200곳 + 태그 → `data/hotspots.json` (§6.2) — 200곳, 실시간 119곳은 공식 121장소 목록과 일치(테스트). 검토 필요: 수도권 72곳 태그는 랜딩 기본값

## 5. 추천 엔진 (§7)
- [x] 그래프 + 다익스트라 (환승 7분)
- [x] GPS → 가까운 역 (실제 동작은 역 좌표 생성 후)
- [x] 점수 · 필터 · 상위 3곳 다양화 · 혼잡 시 대체 장소
- [x] 추천 이유 한 줄
- [x] 다트 (상위 10곳 가중 랜덤, 시드)
- [x] 코스 구성 (§7.3)
- [x] 엔진 테스트 전부 통과, 50ms 이하 (23개)

## 6. 서버
- [x] 어댑터: 캐시, 서울 혼잡도, 카카오, ODsay (실패 시 추정값)
- [x] 서비스: 추천, 코스
- [x] API: `/api/recommend`, `/api/plan`, `/api/stations`, `/api/route-detail`
- [x] Supabase 테이블 + RLS (§8.1) — `supabase/migrations/0001_init.sql`, 프로젝트 생성 후 SQL Editor에서 실행
- [x] 외부 API 다 꺼도 추천이 나오는지 확인 (`DISABLE_EXTERNAL_APIS=1` → 3곳, `estimate`)

## 7. 메인 화면 (§4.2)
- [x] 디자인 방향 결정 (§13) — 잠정: 밝은 종이색 + 코랄 포인트, Pretendard (§12 기록, 바꾸려면 `globals.css` 토큰만 수정)
- [x] 출발역 입력 + 현재 위치 + 추가 (현재 위치는 역 좌표 생성 후 동작)
- [x] 칩: 언제 / 뭐 해 / 예산 / 나잇대
- [x] 추천 버튼

## 8. 결과 화면 (§4.3)
- [x] 장소 카드 3개 (혼잡, 이동시간, 이유, 태그, 선택 체크)
- [x] 코스 시트 (지도, 코스, 교체, 경로) — 지도·코스 장소는 카카오 키, 경로는 ODsay 키 넣으면 표시 (없으면 추정/카카오맵 링크)
- [x] 다트
- [x] 로딩 · 결과 없음 · 오류 상태

## 9. 공유 (§4.4)
- [x] `/api/share` + `/s/[shareId]` (Supabase 없으면 긴 상태없는 링크로 동작)
- [x] 미리보기 이미지 (OG) — 카톡·인스타 DM 실제 미리보기는 배포 후 확인
- [x] 공유창 + 링크 복사 + 👍 반응 (👍는 Supabase 연결 후 표시)
- [x] "나도 장소 추천받기" 버튼 (친구 출발역 칸 비워서 포커스)

## 10. 만남 지도 (§4.5)
- [x] 공유 시 `meet_edges` 기록 (GPS 원본 저장 금지) — 출발 구 정보는 역 좌표(`stations.json`) 생성 후 채워짐
- [x] `/api/meetmap` (3건 이상만 공개, 테스트 포함)
- [x] `/map` 화면 + 많이 만난 곳 목록

## 11. 출시 (v1)
- [x] 개인정보 안내, 404, PWA (manifest + 아이콘)
- [x] 이벤트 기록 (§9) — 17개 이벤트 전부 연결, Supabase 연결 시 `analytics` 테이블에 저장
- [x] E2E 테스트, Lighthouse 85+ (E2E 3개 통과, 모바일 성능 홈 100 · 결과 94)
- [!] 운영 배포 + 도메인 + 실기기 확인 — Vercel 계정·키·도메인 필요
- [!] 홍보 — 배포 후 본인 진행

## 12. 행사 추천 (§6.6)
- [x] TourAPI 축제, 서울 문화행사 연결 — 코드 완료, 키 넣고 `pnpm check:apis`로 응답 필드 확인 필요
- [x] 웹 검색 + AI 추출 (출처 없으면 버림) — Claude 웹 검색, 실제 검색 결과에 나온 URL만 저장
- [x] 하루 1회 자동 수집 (`vercel.json` cron 매일 05:00 KST, `CRON_SECRET` 필요)
- [x] 카드에 "오늘 행사" 태그, 코스에 근처 행사 (800m, 날짜 포함 시만)

## 13. 광고 · 지표
- [x] 광고 자리 ("광고" 표시 필수, 순위 조작 금지) — 추천 3곳 아래 별도 카드, `sponsored_slots`에 행이 있을 때만 표시
- [x] `/admin` 지표 (추천률, 공유율, 재방문) — `/admin?key=CRON_SECRET`
- [x] 만남 지도 주간 인사이트 ("○○ 사람들은 주로 △△에서 만나요", 3건 이상만)

## 14. 성장
- [!] 가설 검증: 공유율 30%, 공유 → 재추천 20% — 배포 후 실사용자 데이터 필요 (`/admin`에 두 지표 표시됨)
- [x] 9:16 스토리 이미지 저장 (공유 페이지 "스토리 이미지 저장")
- [x] 지역 페이지 (검색 유입) — `/place/[id]` 196곳 정적 생성 + sitemap·robots
- [!] 배너 광고 (메인 제외), 제휴 영업 — 사업 결정·영업 필요 (광고 데이터 구조는 준비됨)
- [!] 개인정보 처리방침, 위치정보법 확인 — 법률 검토 필요 (`/privacy`는 쉬운 말 초안)
