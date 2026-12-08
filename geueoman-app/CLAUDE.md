# CLAUDE.md — Geueoman (그어만, "So where do we meet?")

This is the single source of truth for building the Geueoman app from scratch.
Read it fully before writing code. When a decision changes, update this file first, then the code.
Code, comments, commits and this file are in English. **All user-facing UI text is Korean.**

---

## 0. Product in one paragraph

> **Current product = v2–V6 (2026-11-26), see §14.** Sections 3–4 and 7.3 below describe v1; where they disagree, §14 wins.

Geueoman is a mobile-first web app that **picks where to go and what to do** for a group.
Users drop in everyone's starting station, a time and a vibe (date, drinks, cafe…) on one screen and tap one button.
The app returns **3 places**, each with a ready-made **content plan** (restaurant → cafe → activity) and **what's special there today** (festivals, pop-ups, events).
The user picks the candidates they like and **shares one card/link** to the group chat. Every shared result is added, anonymised, to a public **Meet Map** that shows where people from different neighbourhoods actually meet.

**The point is not the midpoint.** Everyone can find a midpoint on a map. The value is deciding *the place and the plan* so nobody has to.
Guiding principle: **fewer choices, not more** (choice overload). Show 3 places, 1 plan each, and a "dart" button that just decides.

Goal: a product real people use and that can later be sold. Monetisation path: **sponsored places and events** (clearly labelled ads / partnerships).

---

## 1. What we already know (validated)

- Mid-term landing test (2026-11-03): 47 unique visitors from public posts (Instagram, DC Inside), **22 tapped the demo button**, 17 left an email (36.2%).
- **People tap before they read.** More users tried the button than left an email → the first screen must be a working tool, not an explanation.
- Pain points users wrote: everyone lives far apart, "what do we even do", "always the same place", waiting lines, too many station exits.
- The old landing page's data (`EDGES`: 24 lines, 640 stations; `AREAS`: 104 hotspots) was ported to `data/` on 2026-11-20. The landing page itself was removed on 2026-11-21 (still in git history, commit `71eb2e7`). `data/` is now the source.

---

## 2. Decisions (confirmed with the owner, 2026-11-19)

| Topic | Decision |
|---|---|
| Platform | **Mobile web first** (PWA-installable). Native app later. |
| Main mode | **Group meetup** (2+ starting points). Solo still works with 1 origin. |
| Coverage | **Whole Seoul metropolitan area** (Seoul, Gyeonggi, Incheon) for both origins and destinations. Live crowd data only exists for Seoul hotspots. |
| Real-time data | v1 uses **live data at the moment of the query only** ("지금 기준"). No forecasts or historical patterns in v1. |
| Events / festivals | **Public APIs + web search summarised by an LLM** (daily batch). No scraping of Instagram/Threads/X. |
| LLM usage | **Only for event collection and summarisation** (server-side daily job). Recommendations and plans are rule-based (fast, free, deterministic). |
| Login | **None in v1.** Anonymous device id in localStorage. |
| Sharing | No group-room flow. User builds everything on the main screen, then **shares the result** (chosen candidates) as a link + image card. |
| Meet Map | **Public, anonymised, district-level aggregates** only (e.g. "Sinchon · Jamsil → Seongsu"). Never raw GPS or individual pins. |
| Monetisation | **Sponsored places & events**, always labelled "광고". Start only after ~1k recommendations/week, outside the decision screens first (place/share pages → reservation links → group-dining and event sponsors). Order in `checklist.md` M. |
| First public release | **Within 1 week.** Week 2 adds events + Meet Map polish. |

---

## 3. Core features (priority order)

| ID | Feature | Why it is core |
|---|---|---|
| **F1** | **Place recommendation** — 3 places for the group | The decision users hate making. Fair travel time is an *input constraint*, not the product. |
| **F2** | **Area screen + routes** — map and lists of what is there, suggested routes per content ("식사 → 방탈출 → 카페"), the group's own route (§14) | Users said "even after picking an area we still have to search". |
| **F3** | **Today's events** — festivals, pop-ups, exhibitions, performances near each place | Gives a *reason* to go somewhere new ("늘 같은 곳" pain). Differentiator vs. midpoint apps. |
| **F4** | **Pick & share** — select candidates, share card/link, friends open it with no install | Viral loop. The output is visual and social by nature. |
| **F5** | **Meet Map** — public anonymised map of where neighbourhoods meet | Content that brings people back and makes the product feel alive. Data asset for ads later. |
| **F6** | **Dart** — "그냥 정해줘": random pick among the good options, with animation | Fun, shareable, matches "fewer choices". |

**Won't:** login, in-app booking/payment (outbound reservation links are allowed later, checklist "나중에 · 수익"), KTX routing, nationwide coverage, crowd forecasts, native app, group chat rooms, ratings/reviews (we have no licensed source — never invent them).
**Allowed since 2026-11-23:** a lightweight vote on a share link (no accounts, one vote per device/IP hash) — checklist "나중에".

### 3.1 Release plan

Shipped: v1 → v2–V6 (§14). What is left, in order, lives in `checklist.md` (open work only; finished work is in `git log` and §12). Launch and promotion come after the feature/design pass.

---

## 4. UX principles (the most important section)

The UI must be **simple and obvious**. No problem/solution copy like "약속 장소 정하기 불편하셨죠? 이렇게 해결해요". The first screen *is* the tool.

### 4.1 Rules

1. **Zero explanation above the fold.** Only inputs and one button. Labels are nouns, not sentences.
2. **One screen to input, one tap to result.** No wizard, no multi-step onboarding, no sign-up.
3. **Defaults that work**: time = now, vibe = 아무거나, budget = 상관없음. A user can type two stations and tap.
4. **Chips over forms.** Vibe/time/budget are tappable chips, never dropdowns.
5. **Results visible in < 2 s** (rule-based engine, crowd fetched in parallel with a 2.5 s cap and filled in later if slow).
6. **Every result is shareable as a picture.** The result card must look good as a screenshot and as a link preview (OG image).
7. **Thumb zone.** Primary button fixed at the bottom, ≥ 48 px tall. One primary action per screen.
8. **Show, don't tell.** Travel time = bars per person; crowd = coloured badge; events = small "오늘" tag.
9. **Honest data labels**: tiny source tags (실시간 / 추정, 공공데이터). Never fake numbers.
10. **Korean copy is short, 해요체, verbs on buttons** ("장소 추천", "다트 던지기", "공유하기").

### 4.2 Main screen (single screen)

```
┌──────────────────────────────┐
│ 그어만                    🗺 │  ← Meet Map icon (only nav)
│ [어디서 만날까][만날 곳 정했어] │
│ 출발                         │
│ [● 신촌        ][📍]         │  ← station autocomplete; 📍 = use my GPS
│ [● 잠실        ]  [+ 추가]   │
│ 뭐할까                        │
│ [아무거나][데이트][맛집·카페]  │  ← big buttons (V6-1)
│ [술]    [놀거리][더보기 ▾]    │  ← 더보기: 쇼핑·문화·운동·체험·야외
│ (방탈출)(보드게임)(노래방)…   │  ← optional detail chips, up to 3
│ [지금 · 예산 상관없음 · 누구나 ›]│  ← one line → bottom sheet (언제·예산·나잇대)
│ ┌──────────────────────────┐ │
│ │       만날 곳 찾기        │ │  ← fixed bottom primary button
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### 4.3 Results screen

- Top: 3 place cards in a vertical list (not a carousel — easier to compare).
  - Place name + area photo/illustration, crowd badge, **per-person travel bars**, 1-line reason, up to 2 tags (`오늘 행사`, `덜 붐빔`).
  - Checkbox on each card → selects it for sharing.
- Card button **"추천 동선 보기"** opens the area screen (§14.2). Card minutes and the area screen's 가는 길 use the same subway-only basis.
- Below the 3 cards: **각자 출발점** (a 1등급 place at someone's own station) and "다른 동네 직접 고르기".
- Bottom bar: **[다트 던지기]** (secondary) and **[공유하기 (n)]** (primary, n = selected cards; if none selected, shares the top card).

### 4.4 Shared page (`/s/[shareId]`)

- What friends see from KakaoTalk/Instagram DM: the selected places as cards, plans, and **"나도 장소 추천받기"** CTA back to the main screen with their own station pre-filled slot.
- Optional reaction buttons per card (👍 count, anonymous) — cheap social proof, no accounts.
- Share failure (Web Share rejected, clipboard blocked, API error) never shows a raw/English error: show a short Korean message plus a read-only field with the link selected for manual copy.
- OG image: title "우리 여기서 만나요?" + up to 3 place names + origin stations + travel bars.

### 4.5 Meet Map page (`/map`)

- Full-screen Kakao map. Lines/arcs from origin **districts** (구/시 level) to the chosen place, thickness = count. Heat dots at destinations.
- Filters: 이번 주 / 이번 달 / 전체, and vibe.
- Top list: "이번 주 가장 많이 만난 곳" and "신촌 사람들은 주로 ○○에서 만나요" style insights (computed, never invented).
- Every Meet Map item links to "여기로 추천받기".

### 4.6 Viral mechanics (from research on consumer AI app growth)

Patterns that drive organic sharing in consumer AI apps: output that is **visible and worth showing**, **low learning curve** so no friend has to explain it, **shared/collaborative use**, and **"I made this for you"** personalised artefacts rather than discounts. Apply them as:

| Pattern | Geueoman implementation |
|---|---|
| Visible, screenshot-worthy output | Result card + OG image designed as the hero asset; dart animation result card |
| Personal "made for us" artefact | Share card names everyone's stations and shows each person's minutes |
| Built-in collaboration | Shared link lets friends react and get their own recommendation in one tap |
| Zero learning curve | Working tool on first paint, defaults, no sign-up |
| Return loop | Meet Map "what's hot this week" + "오늘 행사" freshness |
| Emotional/fun hook | Dart button, playful empty/loading states, weekly "this week's meet spot" |

Track the loop: `share_create → share_open → share_cta_click → recommend` (k-factor proxy, §9).

---

## 5. Tech stack

| Area | Choice | Reason |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | One repo for UI and server routes; keys stay server-side; OG images built in |
| Styling | Tailwind CSS + shadcn/ui primitives, mobile-first | Fast, consistent, small |
| Map | **Kakao Maps JavaScript SDK** | Best Korean POI coverage, same vendor as Local API |
| DB | **Supabase Postgres** | Shares, Meet Map aggregates, events, analytics, cache |
| Validation | zod | Inputs and every external API response |
| Tests | Vitest (engine), Playwright (1–2 E2E) | Engine is pure and deterministic |
| Hosting | Vercel (+ Vercel Cron) | Native Next.js, preview deploys |
| LLM | Anthropic API, small model, server-only daily job | Event extraction/summarisation only |
| Package manager | pnpm, Node ≥ 20 | |

---

## 6. Data sources and external APIs

> All keys are server-side env vars except the Kakao Maps JS key (domain-restricted).
> Quotas and prices change — re-check each official page before implementing.

### 6.1 Own subway graph (core asset, no external calls)

- `data/subway/edges.json` (line → "A,B,minutes;…"), 24 lines, 640 stations — ported from the old landing page; edit this file directly.
- Add station coordinates → `data/subway/stations.json` via `scripts/build-stations.ts` (Kakao Local category `SW8` per station name; print misses for manual fix).
- Transfer penalty (same station name, different line): 4 min walk + 3 min wait, in `src/engine/config.ts`.
- Used to score **all** candidate places for **all** origins instantly (Dijkstra, 640 nodes).

### 6.2 Candidate places ("hotspots")

- Start from `AREAS` (104) + all **121 Seoul real-time city-data places**, de-duplicated → `data/hotspots.json`. Target ~150–200 places across the metro area.
- Schema:
  ```ts
  type Hotspot = {
    id: string; name: string; label: string;
    stations: string[];            // graph keys
    lat: number; lng: number;
    region: "seoul" | "gyeonggi" | "incheon" | "other"; // other = reachable by metro rail outside the metro area (Cheonan, Chuncheon)
    district: string;              // 구/시 — used by Meet Map
    seoulCitydataName?: string;    // present → live crowd available
    vibes: Vibe[];                 // food cafe drink date walk culture shop
    priceLevel: 1 | 2 | 3;
    ageBias: Record<AgeGroup, number>; // 0..1, curated
    baseCrowd: 1 | 2 | 3 | 4;      // fallback when no live data
    alternatives: string[];        // nearby hotspot ids
  };
  ```
- Curated tags are product IP: keep them in JSON under version control and review them.

### 6.3 Seoul real-time city data (crowd) — verified

- Seoul Open Data Plaza, **121 major places**, live population & congestion (plus roads, parking, subway arrivals, weather, cultural events).
- Population-only service `citydata_ppltn`, full service `citydata`. Request shape (confirm in the manual PDF): `http://openapi.seoul.go.kr:8088/{KEY}/json/citydata_ppltn/1/5/{placeName|placeCode}`.
- Constraints: **one place per call**; sample key only returns 광화문·덕수궁 → real key required; **no historical data**.
- Fields to use (confirm names from a real response, then lock the zod schema): congestion level (여유/보통/약간 붐빔/붐빔), message, population range, updated-at.
- Strategy: after graph scoring, fetch crowd for the **top 10** candidates in parallel, 2.5 s timeout, 5-min cache. On failure → `baseCrowd`, `source: "estimate"`.
- Non-Seoul places (checklist stage 21): estimate from **Korail metropolitan-rail hourly boardings/alightings** (file data, **2023 only**) used as a weekday×hour *pattern*, labelled "추정 (2023 승하차 통계)". Stations opened after 2023 have no data → "혼잡 정보 없음", or the value of a station in the same area (measure the effect on the ≤ 10 % exit criterion). Never presented as live.
- Refs: [OA-21285](https://data.seoul.go.kr/dataList/OA-21285/A/1/datasetView.do), [real-time population 15146353](https://www.data.go.kr/data/15146353/openapi.do)

### 6.4 Kakao Developers — verified

- **Local REST API (server only)**, header `Authorization: KakaoAK {REST_KEY}`:
  - Keyword search `GET https://dapi.kakao.com/v2/local/search/keyword.json` — station/place autocomplete, keyword-specific stops (e.g. "이자카야").
  - Category search `GET https://dapi.kakao.com/v2/local/search/category.json` — plan stops. Codes: `FD6` restaurant, `CE7` cafe, `AT4` attraction, `CT1` culture, `SW8` subway station.
  - Coord → address `GET https://dapi.kakao.com/v2/local/geo/coord2address.json` — GPS origin label and district for Meet Map.
  - 15 results/page, max 3 pages. Params `x` (lng), `y` (lat), `radius` (m), `sort=distance|accuracy`.
- **Kakao Maps JS SDK** for maps (register the deploy domain).
- Quota: 3M calls/month free per app overall; map keyword search 100k/day; free map quota only for the account's first app. ([quota](https://developers.kakao.com/docs/ko/getting-started/quota))
- **Policy:** do not store Local API results permanently. Cache ≤ 24 h. Shares store only place id, name, coordinates and `place_url` needed to render the share. Re-read the [Local API guide](https://developers.kakao.com/docs/latest/ko/local/common) and terms before launch.
- No ratings/reviews in the API → we don't show any. Link to Kakao Map `place_url` instead.

### 6.5 ODsay public transit — verified

- `GET https://api.odsay.com/v1/api/searchPubTransPathT?SX=&SY=&EX=&EY=&OPT=0&apiKey=` → total time, transfers, fare, `subPath[]`.
- Free Basic plan: **1,000 calls/day for 6 months**. Server key requires an **IP allow-list** → incompatible with Vercel's dynamic IPs. Day-1 task: decide between the Web key (domain allow-list) or a small fixed-IP proxy.
- Use only for the **plan sheet of the opened place** (lazy, per person). Recommendation scoring never calls ODsay.
- Fallback: graph minutes + walking estimate, `source: "estimate"`.

### 6.6 Events, festivals, pop-ups (v1.1)

Collected by a **daily server job**, stored in `events`, matched to places by distance and date.

| Source | What | Notes |
|---|---|---|
| Korea Tourism Organization **TourAPI** (한국관광공사_국문 관광정보 서비스_GW, `KorService2`) — `searchFestival2` | Festivals with dates, coordinates | Filter by **`lDongRegnCd`** (서울 11, 경기 41, 인천 28). `areaCode` returns 0 rows (area-code lookup is being retired). Verified: Seoul → 27 rows |
| **한국문화정보원_한눈에보는문화정보조회서비스** (data.go.kr) | Performances and exhibitions by period/region, nationwide | Replaces the planned per-province adapters for 경기·인천 (stage 22) |
| **Seoul cultural events** (Seoul Open Data, OA-15486) | Exhibitions, performances, festivals with dates, place, lat/lng, fee, homepage | Updated daily |
| Seoul city-data `citydata` cultural-event block | Events near each of the 121 places | Already in §6.3 response |
| **Web search + LLM extraction** | Pop-ups, brand events, seasonal markets that public APIs miss | Search queries per area/date (e.g. "성수 팝업 11월"), LLM extracts `{title, place, dates, url}` as JSON; keep source URL; drop anything without a date and a source |

**Dropped:** "경기도 문화행사" (data.go.kr 15062536) — it is actually 경상남도 data. Separate 경기/인천 culture adapters are replaced by 한국문화정보원 + TourAPI `lDongRegnCd` 41·28.

**Not used:** Instagram/Threads/X scraping (terms risk). Official options exist but need review and are tightly limited — Instagram Hashtag Search requires a Business/Creator account, App Review, and allows **30 unique hashtags per 7 days**; Threads keyword search needs the `threads_keyword_search` permission (App Review) and is limited to 2,200 queries/24 h. Revisit after launch if events become a key retention driver.

Event rules: show only events whose date range includes the meet date, within ~800 m of the place; show source label and link; LLM-extracted items are tagged "웹 수집" and must have a source URL.

### 6.7 Environment variables

In use (`.env.example` lists the same names; all are needed for the full service):

```
NEXT_PUBLIC_SITE_URL=
KAKAO_REST_API_KEY=
NEXT_PUBLIC_KAKAO_JS_KEY=
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=    # server only; the app never uses the anon key
CRON_SECRET=                  # crons, and admin login / queryId signing while ADMIN_SECRET / QUERY_SIGNING_SECRET are unset
SEOUL_OPENAPI_KEY=
DATA_GO_KR_KEY=               # one 공공데이터포털 key for every data.go.kr dataset (apply for each dataset)
ODSAY_API_KEY=                # Web key (domain allow-list)
GSHEET_WEBHOOK_URL=           # final_log sheet, Vercel only
GSHEET_TOKEN=
```

Still read by the code but not in `.env.example` (switched off, or the default is used): `ANTHROPIC_API_KEY` (web pop-up search, off since 2026-12-08), `ADMIN_SECRET`, `QUERY_SIGNING_SECRET`, `NAVER_CLIENT_ID` / `NAVER_CLIENT_SECRET` (🔥 and the quarterly `pnpm data:refresh`), `HOT_MARKS=on`, `EVENTS_LLM_MODEL`, `NEXT_PUBLIC_SHEET_SCRIPT_URL`, `DISABLE_EXTERNAL_APIS=1`, `BUDGET_KAKAO|NAVER|ODSAY|SEOUL|KCISA`.

Verified endpoints (2026-11-21): TourAPI `KorService2/searchFestival2?lDongRegnCd=`, KCISA `B553457/cultureinfo/period2` (page size param `numOfrows`, XML; link only in `detail2`), SEMAS `B553077/api/open/sdsc2/storeListInRadius`, 기상청 `1360000/VilageFcstInfoService_2.0/getVilageFcst`, 특일 `B090041/openapi/service/SpcdeInfoService/getRestDeInfo`.

### 6.8 Additional public data (same `DATA_GO_KR_KEY` unless noted)

| Dataset | Use | Rule |
|---|---|---|
| 소상공인시장진흥공단 상가(상권)정보 API | Price level 1..5 and age bias per station area (stage 20) | **Collect once by script into `data/`; never call at runtime** (daily quota). Re-collect quarterly |
| TourAPI `detailIntro2` | Rest days and opening hours of attractions/venues (stage 18) | Collected by script, stored as hours per place id |
| 한국천문연구원_특일 정보 | Public holidays and substitute holidays (stage 18) | A holiday is never treated as a weekday in `resolveTarget` / crowd estimates |
| 기상청_단기예보 조회서비스 | Weather for the meeting time (stage 26) | Rain → prefer indoor slots |
| 지하철 역별 열차 시간표 (서울 열린데이터) | Last train per person (stage 19) | Check whether the existing `SEOUL_OPENAPI_KEY` covers it |
| 한국철도공사 광역철도 승하차 (file, 2023) | Non-Seoul crowd pattern (stage 21) | See §6.3 |

---

## 7. Recommendation engine (`src/engine/`, pure functions)

### 7.1 Input

```ts
type Origin =
  | { kind: "station"; station: string }
  | { kind: "gps"; lat: number; lng: number }
  | { kind: "near"; stops: { station: string; walk: number }[] }; // V5-1: home/work/GPS → up to 3 stations + walk minutes
// URL/share/stored token per origin: "신촌" | "신촌+6/이대+11" (src/lib/origin.ts). Never coordinates or the typed address.

type Query = {
  origins: Origin[];                  // 1..8
  when: "now" | "weekday_day" | "weekday_eve" | "weekend_day" | "weekend_eve" | "custom"; // resolved by engine/time.ts
  at?: string;                        // "YYYY-MM-DDTHH:mm" KST when when = "custom"
  vibe: "any" | "date" | "drink" | "cafe" | "food" | "walk" | "culture" | "shop" | "play" | "sport" | "exp"; // play/sport/exp score as any until V6-6 counts exist
  budget: "any" | 2 | 3 | 4 | 5;      // per person: 2~5만, 5~10만, 10~20만, 20만+ (1 = old ≤2만 links, read as 2)
  age?: "10" | "20" | "30" | "40+";
  exclude?: string[];                 // hotspot ids (e.g. "늘 가던 곳")
  seed?: number;                      // dart reproducibility
};
```

### 7.2 Pipeline

Since 2026-11-23 (checklist R): **fairness is a gate, the destination decides the order.** Weights live in `config.ts` (`gate`, `travel`, `dest`).

1. **Resolve origins** — GPS → 3 nearest stations by haversine; cost = walk (distance / 80 m·min⁻¹ × 1.3) + graph time, take min.
2. **Travel matrix** — one Dijkstra per origin → `t[o][h]` minutes to each hotspot's best station.
3. **Hard filters** — vibe, budget (area price level within ±1 of the chosen band; both 1..5), exclude, max travel cap (90 min). Teens (10대): drinking areas are always filtered (never relaxed) and 술 becomes 아무거나.
4. **Fairness gate** — `worst ≤ bestWorst + 15` and `max − min ≤ 25`, where bestWorst is the smallest worst among the filtered places. Fewer than 5 pass → widen to +20 / 35. Still fewer than 3 → drop the gate, then the cap, then budget, then vibe.
5. **Destination score (points, higher = better)**:
   ```
   dest = tier (destTier 1: 12, 2: 5, generated: 0)
        + 2 × min(3, log2(placeCount / 80))            // area size
        + 8 × vibeStrength[vibe]                        // percentile of the defining count; 아무거나: 6 × share of strong everyday vibes
        + 9 × ageFit                                    // live Seoul age share, else area bias; 0 when no age chosen
        + priceMatch                                    // budget chosen: 6 − 2·|level − band|
        + min(4, 2 × eventsToday)
        − 8 if crowd is 붐빔                             // 보통 / 약간 붐빔 are neutral
   score (lower = better) = 0.2 × (worst − bestWorst) + 0.15 × (max − min) + timeFit + rain + teenLate − dest − novelty
   ```
6. **Two phases** — `phase=fast`: graph + events + novelty (no live data) for the first paint; `phase=full`: live crowd for the top 10 ("now" only) + forecast, rescored. The client swaps in the full result unless the user already acted (then only crowd/reasons/tags update).
7. **Diversify** — MMR over the top 15 (different main stations, −6 same district, −4 near-identical vibes), **at most 1 generated place**, and **at least 1 open tier-1 place** when one passed the gate. With novelty data: the safe pick is the best *usual* spot + 2 new places.
8. **Alternative** — if #1 is 붐빔, attach the least crowded `alternatives` entry.
9. **Reasons & tags** — rule-based one-liners from the numbers. Generated places state counts ("카페 160곳 · 술집 50곳"), never a judgement. Separately every card has a `blurb` (one line on the area: hand-written, else from counts; `src/lib/blurbs.ts`). Card minutes = graph + 4 min ("약 N분"). Tag `덜 붐빔` only for live 여유; `새로운 곳` only when novelty is active.
10. **Dart** — weighted random among top 10 (weight ∝ 1/rank²), seeded.

Golden set: `tests/golden/queries.json` (30 queries), `pnpm eval` → `results.md`; `tests/engine/golden.test.ts` locks the rules above.

### 7.3 Routes

Replaced by the area screen's suggested routes (`src/engine/contentRoutes.ts`, §14.3). The v1 slot plan (`src/engine/plan.ts`, `/api/plan`) is legacy and not shown in the UI.

### 7.4 Output

```ts
type Recommendation = {
  hotspot: Hotspot; rank: 1 | 2 | 3; score: number;
  travel: { originLabel: string; minutes: number; source: "graph" | "odsay" | "estimate" }[];
  crowd: { level: 1 | 2 | 3 | 4 | null; label: string; source: "live" | "estimate" | "none"; updatedAt?: string };
  reasons: string[];
  tags: ("오늘 행사" | "덜 붐빔" | "새로운 곳")[];
  sponsored?: SponsoredSlot;            // v1.1, always labelled "광고"
  alternative?: { hotspotId: string; crowdLevel: number };
};
```

---

## 8. Architecture

```
geueoman-app/
├─ CLAUDE.md
├─ data/
│  ├─ subway/edges.json  subway/stations.json
│  ├─ hotspots.json              # curated (reviewed by hand)
│  ├─ hotspots.auto.json         # generated by scripts/build-auto-hotspots.ts — never hand-edit
│  └─ station-profile.json       # place counts within 500 m of each station (counts only, no Kakao records)
├─ scripts/
│  ├─ build-stations.ts         # station coordinates
│  ├─ fill-hotspot-coords.ts    # hotspot lat/lng from stations.json (build-hotspots.ts is one-time: it overwrites)
│  └─ check-apis.ts             # live check of every key/quota/IP rule
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                       # main screen (tool)
│  │  ├─ r/page.tsx                     # results (query in URL params → refresh-safe)
│  │  ├─ s/[shareId]/page.tsx           # shared result
│  │  ├─ s/[shareId]/opengraph-image.tsx
│  │  ├─ map/page.tsx                   # Meet Map
│  │  └─ api/
│  │     ├─ recommend/route.ts          # POST Query → Recommendation[]
│  │     ├─ plan/route.ts               # GET hotspot+vibe+budget → Plan
│  │     ├─ route-detail/route.ts       # GET ODsay legs for opened place
│  │     ├─ stations/route.ts           # GET autocomplete (API; the UI searches locally via src/lib/lines.ts)
│  │     ├─ share/route.ts              # POST selected cards → shareId
│  │     ├─ share/[id]/react/route.ts   # POST 👍
│  │     ├─ meetmap/route.ts            # GET aggregates
│  │     ├─ events/route.ts             # GET events near place/date
│  │     ├─ track/route.ts              # POST analytics
│  │     └─ cron/events/route.ts        # daily events job (CRON_SECRET)
│  ├─ engine/      # pure: graph, dijkstra, nearest, score, diversify, dart, plan, reasons, config, types
│  ├─ adapters/    # the ONLY place with fetch: seoulCitydata, kakaoLocal, odsay, tourApi, seoulCulture, webSearch, llm, cache
│  ├─ services/    # use-cases composing engine + adapters: recommend, plan, share, meetmap, events
│  ├─ components/  # Chip, StationInput, PlaceCard, TravelBars, CrowdBadge, PlanSheet, ShareBar, DartOverlay, MeetMap
│  └─ lib/         # supabase, zod schemas, analytics, ids
└─ tests/
   ├─ engine/*.test.ts
   └─ e2e/main-flow.spec.ts
```

Dependency rule: `app → services → (engine, adapters)`. **`engine` imports nothing but its own types/config.** Swapping an API must not change engine tests.

### 8.1 Database (Supabase)

```sql
shares(
  id text primary key,                 -- 8-char random
  created_at timestamptz default now(),
  anon_id text,
  query jsonb,                         -- vibe, when, budget, origin STATION NAMES only
  origin_districts text[],             -- e.g. {서대문구, 송파구}
  items jsonb,                         -- selected hotspots + plan stop ids/names/coords/place_url
  decided_hotspot text,                -- first selected, or dart result
  via_dart boolean default false
);
share_reactions(share_id text, hotspot_id text, anon_id text, primary key(share_id, hotspot_id, anon_id));
meet_edges(                            -- Meet Map aggregate, written on share
  week date, origin_district text, hotspot_id text, vibe text, count int,
  primary key(week, origin_district, hotspot_id, vibe)
);
events(id text primary key, source text, title text, starts_on date, ends_on date,
       lat double precision, lng double precision, place_name text, url text,
       category text, summary text, fetched_at timestamptz);
sponsored_slots(id uuid primary key, hotspot_id text, kakao_place_id text, event_id text,
       starts_on date, ends_on date, label text default '광고', active boolean);
api_cache(key text primary key, value jsonb, expires_at timestamptz);
analytics(id bigserial primary key, anon_id text, event text, props jsonb, created_at timestamptz default now());
```

Privacy rules:
- **Never store raw GPS.** GPS is resolved to a station + district on the server and discarded.
- Meet Map shows a district→place edge only when its count ≥ 3 (k-anonymity threshold, in config).
- Shares contain station names (user chose to share them) but are unlisted (random id).
- Privacy notice link on the main screen footer; analytics without PII.

### 8.2 API contracts

| Method | Path | In | Out |
|---|---|---|---|
| POST | `/api/recommend` | `Query` | `{ recommendations: Recommendation[], queryId }` |
| GET | `/api/plan` | `hotspotId, vibe, budget, date` | `Plan` |
| GET | `/api/route-detail` | `hotspotId, origins` | per-origin legs |
| GET | `/api/stations?q=` | — | `{ name, lines, lat, lng }[]` (local JSON, Kakao fallback) |
| POST | `/api/share` | `queryId, selectedHotspotIds, viaDart` | `{ shareId, url }` |
| POST | `/api/share/:id/react` | `hotspotId` | `{ counts }` |
| GET | `/api/meetmap` | `range, vibe` | `{ edges, topPlaces, insights }` |
| GET | `/api/events` | `lat, lng, date` | `Event[]` |
| POST | `/api/track` | `event, props` | 204 |

All inputs validated with zod; errors return 4xx with a short Korean message.

---

## 9. Analytics (product metrics, not class metrics)

Event names (keep consistent with the landing page where they overlap):
`view, recommend, card_open, plan_open, stop_swap, place_click, event_click, dart, select, share_create, share_open, share_cta_click, share_react, map_open, map_item_click, gps_allow, gps_deny`.

Dashboards (`/admin` behind `CRON_SECRET`-style key):
- Activation: view → recommend (target ≥ 50%; landing was 46.8%).
- Engagement: recommend → plan_open.
- **Viral loop**: share_create / recommend, share_open per share, share_cta_click → recommend (k-factor proxy).
- Retention: returning anon_ids at D1/D7.
- Novelty: share of recommendations outside last week's top-10 places.

---

## 10. Build plan

Finished work: `git log` and §12. Open work, in order: `checklist.md`. Every item there has its reason; finished items are deleted from it.

---

## 11. Engineering rules for Claude

1. **Engine is pure.** No fetch, no `Date.now()`, no `Math.random()` inside `engine/` — inject clock and seeded RNG.
2. **Every external response goes through zod.** On failure: fallback + log, never a blank screen.
3. **Every number carries a source** (`live/estimate/none`, `graph/odsay/estimate`) and the UI shows it.
4. **Never invent data**: no fake ratings, reviews, crowd levels, events or counts. Unknown → "정보 없음".
5. **No secrets or raw GPS** in logs, commits, client bundles or the DB.
6. **Sponsored content is always labelled "광고"** and never changes the ranking of organic results silently.
7. **Respect Kakao storage policy** (≤ 24 h cache; shares keep minimal fields).
8. **UI copy**: Korean, short, 해요체, no problem/solution marketing text on the main screen.
9. Check §2 and §3 before adding features; Won't items stay out.
10. Small commits with prefixes `feat: fix: data: test: docs: chore:`; update this file's checkboxes and §12.

---

## 12. Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-11-19 | Focus = place + content recommendation, midpoint is only a constraint | Midpoints are easy; deciding the place and plan is the pain |
| 2026-11-19 | Mobile web first, no login | Link-only use maximises virality; landing showed people tap before reading |
| 2026-11-19 | Main-screen flow + share results; no group rooms | Simpler UX; sharing the result is the viral moment |
| 2026-11-19 | Own subway graph for scoring, ODsay only for opened place | ODsay 1,000/day free quota |
| 2026-11-19 | Live crowd at query time only | Seoul API has no history; forecasts deferred |
| 2026-11-19 | Events from public APIs + web search/LLM, no SNS scraping | Terms risk; IG/Threads official APIs need review and are tightly limited |
| 2026-11-19 | Meet Map = district-level anonymous aggregates, k ≥ 3 | Privacy |
| 2026-11-19 | Monetisation via labelled sponsored places/events | Owner's choice; data model built now |
| 2026-11-19 | Coverage = whole metro area | Mid-term users entered Cheonan/Pyeongtaek/Incheon origins |
| 2026-11-21 | Visual direction: subway signage (softened 2026-11-27, see below). Platform grey `#f1f2f4`, ink `#17191d`, one signal yellow `#ffcc00`; official line colours for station nodes, badges and travel bars; origins drawn as a route-map track | Owner asked for line colours; replaces the provisional warm-paper/coral look, which read as a generic AI palette |
| 2026-11-20 | GPS → nearest station via `/api/nearest`; only the station name enters URLs/queries | Raw GPS never reaches URLs, logs or the DB |
| 2026-11-20 | `queryId` = base64url of the station-only query (stateless); shares fall back to a stateless `x…` id when Supabase is off | App works end-to-end before keys exist |
| 2026-11-20 | Events web search = Claude API server-side `web_search` + structured output (no separate search provider). Model `claude-sonnet-5-5` via `EVENTS_LLM_MODEL` | Smallest current model with the dynamic-filter web search tool; one key instead of two. Only URLs that appear in real search results are kept |
| 2026-11-20 | ODsay = Web key (domain allow-list, `Referer` header); no fixed-IP proxy | Verified working from localhost; add the production domain in ODsay before launch |
| 2026-11-21 | `queryId` is HMAC-signed; Meet Map counts a device+place once per week; 👍 only for places on the share | Security review: forged queries could poison Meet Map and reactions. Rate limiting (per IP) still to add at launch |
| 2026-11-21 | Old landing page (`index.html`, `css/`, `js/`) removed from the repo root | Its data lives in `data/`; deployments served the landing instead of the app |
| 2026-11-21 | 언제 = 지금(live clock) / 평일·주말 × 낮(14시)·저녁(19시) / custom date-time; budget per person in 5 bands; 나잇대 always visible; empty station field browses by line | Owner request. Meeting time drives crowd estimates and the events date; live crowd only for "now". Legacy `tonight`/`weekend` URLs still open |
| 2026-11-21 | Metro expansion plan: auto-tag all 640 station areas from counts (not raw Kakao records), ridership-based crowd estimates outside Seoul | 260 of 332 non-Seoul stations have no candidate; no public live crowd data outside Seoul |
| 2026-11-21 | One data.go.kr key `DATA_GO_KR_KEY` for every portal dataset; no per-dataset key names | The portal issues one key per account; each dataset only needs 활용신청 |
| 2026-11-21 | TourAPI (KorService2) filters by `lDongRegnCd` (11/41/28), not `areaCode`; `detailIntro2` used for opening hours | `areaCode` returns 0 rows and its lookup is being retired; Seoul via `lDongRegnCd` returned 27 rows |
| 2026-11-21 | Non-Seoul events = 한국문화정보원 문화정보 + TourAPI 41·28; "경기도 문화행사" (15062536) dropped | That dataset is actually 경상남도 data |
| 2026-11-21 | Non-Seoul crowd = Korail 2023 boardings as a weekday×hour pattern, labelled "추정 (2023 승하차 통계)"; post-2023 stations → 정보 없음 or a same-area station | The file only covers up to 2023 |
| 2026-11-21 | 상권정보 is collected once by script into `data/` (quarterly refresh), never called at runtime | Daily call quota |
| 2026-11-21 | Extra datasets: 기상청 단기예보 (weather), 한국천문연구원 특일 (holidays), 지하철 열차 시간표 (last train) | Stages 26, 18, 19 |
| 2026-11-21 | localhost test fixes: card and plan sheet both subway-only minutes; `덜 붐빔` only for live 여유; `새로운 곳` only with enough data, picks = 1 safe + 2 new; `timeFit` against evening markets/museums; 먹자골목 allowed in 구경; share errors in Korean + manual copy field | Card 25 min vs sheet 42 min (bus) confused users; tags appeared on almost every card |
| 2026-11-22 | Area price level 1..5 from 상권정보 restaurant mix (relative bands 20/45/70/90 %), curated levels blended 50/50; budget filter ±1 band + up to 6 min fit | Budget bands 3–5 returned identical results with a 3-level price scale |
| 2026-11-22 | Age matters: live Seoul age share (PPLTN_RATE_*) or 상권-based bias, weight up to 9 min, age-specific plan keywords; teens never get drinking areas or bar slots (filter, not score) | Owner test: age changed nothing (151/200 flat biases, 4-min weight) |
| 2026-11-23 | Recommendation redesign is the top priority: fairness = gate, rank by destination score with curated `destTier`; golden set of 30 queries + owner 1–5 ratings before tuning | Hands-on test: 6 of 7 combos returned "a station in the middle" (상왕십리, 봉천, 의왕). Shared results are the product's ad |
| 2026-11-23 | Card minutes = graph + ~4 min (station access + wait), shown as "약 N분" (single number, bars unchanged) | Card 10 min vs real 21 min looked wrong; a range would clutter the per-person bars |
| 2026-11-23 | Show graph results first, fill crowd/weather when they arrive (target first result 1.5 s) | 5.3 s first result; §4.1 rule 5 |
| 2026-11-23 | Meet Map before k ≥ 3: show "이번 주 많이 추천된 동네" from real recommendation counts instead of an empty screen | An empty menu signals an unused app; the data is real |
| 2026-11-23 | Growth order: launch before December → vote link + friends add origins → year-end group mode → saved groups; monetisation only after ~1k recs/week, never inside the decision screens | The receiver of a link must have something to do; December is the peak season for group meetups; trust in results drives sharing |
| 2026-11-23 | R implemented: tier list of 60 (`data/dest-tiers.json`), percentile auto tags, gate +15/25 widened to +20/35 below 5 candidates, two-phase response | Golden set: generated #1 6 → 0, tier-1 in results 0 → 28/30; first result 0.2 s warm |
| 2026-11-23 | Docs slimmed: `checklist.md` (plan with reasons), `FEATURES.md` (what users see), `HOW-IT-WORKS.md` (how it computes), `FEEDBACK.md` (findings + decisions) | Finished work was repeated across files |
| 2026-11-25 | v2 shipped: area screen (tabs, icon map, Kakao lists, 🔥 via Naver blog counts), route builder with timeline and share, "만날 동네 정했어" entry for any station. `FEATURES.md` and `FEEDBACK.md` removed (stale v1; regressions live in `tests/engine/golden.test.ts`). Setup and deploy steps moved to `README.md` | Product now answers both "where" and "what there" |
| 2026-11-25 | V3/V4: 번화가 centres (460), strips (62), hubs away from stations (199) with human names; Meet Map counted from shares (k ≥ 3 devices); admin login by HttpOnly cookie | "○○역 반경" mixed in station kiosks and missed 신부동-type 번화가; admin secret in a URL was a security finding |
| 2026-11-25 | V6: 6 big vibe buttons + optional detail chips; when/budget/age in one line; suggested routes = flow-only rows per content (picks first, each alone + combined), seeded order, age/time/budget applied internally, no prices shown | Owner: first screen had too many choices; one "기본 동선" card ignored what people actually want to do; prices would be guesses |
| 2026-11-26 | 번화가 nicknames from chain branch names + blog check (신불당 먹자골목, 가로수길) | Admin-dong names ("불당동 · …") are not what locals say; branch names follow local usage and are cheap to count |
| 2026-11-26 | V8: one dark button per screen; the area map draws the first suggested route on arrival (numbered stops + line); route rows grouped by kind and drawn as small line maps; "예약 필요" on book-ahead kinds; routes load in two rounds (asked-for rows ~1 s, then all) | Self-review: every button was black, the map opened empty, titles repeated, 방탈출 suggested without a booking hint, cold areas took up to 7 s |
| 2026-11-26 | Owner phone test: wide 담기 pill and Kakao link only on the selected row; add from a map pin card; mouse/touch drag sensors split; place search (3 km, any Kakao place, tab from its category; share check widened to the same 3 km); 숙박 tab on the map only, never in routes; route order mixed (~40 % start with 식사); route share card drawn as a line map | Mis-taps opened Kakao Map; decided places were missing from the lists; the shared link preview was empty text; every route began with 식사 |
| 2026-11-26 | KakaoTalk share = scrap message (page OG) instead of a feed card with buttons | PC KakaoTalk showed "모바일에서 확인해 주세요" for the feed card |
| 2026-11-26 | V6-6 scoring code in (content counts rank 놀거리·운동·체험 and picked chips; cards state counts), **data deferred**: counts must follow each 번화가's real boundary (big roads), wider than 1 km, refresh nightly in rotation, card numbers live | 놀거리 + 방탈출 put 서울숲 first; raw Kakao totals were loose; a 1 km circle is too small and mixes neighbours; shops open and close |
| 2026-11-26 | V6-6 data paused by the owner (boundary rule unclear); V5 done instead |  |
| 2026-11-26 | V5-1: start from a place or address. Kakao keyword + address search (`/api/start`, not cached: it can be a home address) → the closest stations within 1.5 km (max 3) with walking minutes as the origin token `신촌+6/이대+11`; GPS uses the same token. Only station names and minutes reach URLs, shares and the DB | People start from home or work; keeping names + minutes keeps the "no coordinates stored" rule |
| 2026-11-26 | V5-2: in the full phase only, the three picks get ODsay bus-inclusive routes for legs where the 번화가 is ≥ 6 min from its station or the rail trip is ≥ 30 min (max 12 calls, 4.5 s cap, 6 h cache, daily budget). Replace only when ≥ 4 min faster than the shown time; shown as "버스 N분" without the +4 access minutes. Order and scores unchanged | ODsay quota is 1,000/day, so the gate and ranking stay on the graph; buses only correct what people see |
| 2026-11-26 | V5-3: 번화가 away from stations (`hubs.json`) join the candidates (`candidates` in `src/lib/data.ts`) when the nearest station is ≤ 2.5 km and no existing candidate centre is within 700 m (68). Tier 3 + `auto` (≤ 1 per result), vibes food/cafe only, price/age from the nearest station; last stretch = walk up to 1 km, else min(walk, 7 min wait + 220 m/min bus estimate) | A fair comparison needs some bus time; the estimate gates and V5-2 corrects the picks with real routes |
| 2026-11-26 | N1 찜: ♡ on list rows, the map card and search results; a "찜" tab per area (add to the route from there) and a /saved page grouped by area. Device only (localStorage, ≤ 200), never on our server | Owner: collect what looks interesting first, build the route from that |
| 2026-11-26 | Security review of V5: signed/shared queries keep only the closest station + walk rounded up to 5 min; near stops must all resolve; /api/start rate-limited per client (30/min) with a 10-min in-memory cache | Exact multi-station walks could triangulate a home; unvalidated names reached signed data; an open proxy could drain the Kakao quota |
| 2026-11-26 | N2: the real start (GPS fix or picked place/address, rounded to ~100 m) lives in sessionStorage only (`src/lib/here.ts`), keyed by the origin token; `/api/route/from` (ODsay all modes, not stored, memory cache, 20/min/client) gives door-to-door minutes for the three picks' bars ("버스/실제 N분"), the area screen's 가는 길 and a "가는 길" sheet for any place (+ Kakao Map directions link). Ranking stays on the graph | People start from their own door, not a station; keeping coordinates out of URLs/shares/DB keeps the privacy rule |
| 2026-11-26 | N3: 부산·대구·광주·대전 subway (11 lines, 279 stations) in the same graph (`scripts/build-metro-cities.ts`: Kakao SW8 stations, MST order, 1.06 + 0.94 × km). Names that exist elsewhere carry the city ("시청(부산)"); far same-name stations stay apart; `도보환승` edges for walking transfers. Percentiles/price bands use capital stations as the reference pool (capital results unchanged). 16 city destinations (15 tier 1), hubs from 주요상권 26/27/30/12 within 5 km of a station, events by region. Origins in different networks → "다른 도시예요" | Owner: the same "where do we meet" outside the capital; KTX between cities stays a Won't |
| 2026-11-26 | 지역 = separate subway networks (수도권 · 부산 · 대구 · 광주 · 대전, `regionOfStation` in `src/lib/lines.ts`): inputs offer only the region of the other departures; mixed regions show a calm notice and lock the button ("같은 지역의 출발지를 골라주세요") | Owner: 신촌–대전 must not search; say it kindly, like a subway map's city tabs |
| 2026-11-26 | Smaller text: Tailwind text scale and fixed px sizes one step down; spacing/tap targets unchanged; inputs 16 px on touch (iOS zoom). Next: V9 design pass (type/spacing scale, one subway-map look, region picker) | Owner: "글씨가 너무 크다" |
| 2026-11-27 | Neutral look and order: soft palette (ground #f6f5f8, ink #2a2732, buttons #2e2a38, butter #ffd65c, radius 14 px), headings bold not extra-bold; tabs 식사·카페·쇼핑·문화·체험·놀거리·야외·술·운동·숙박; 뭐할까 술 after 놀거리, 더보기 쇼핑·문화·체험 first; chips lead with 디저트·브런치·와인바·팝업·소품샵·전시·공방; route rows 쇼핑·문화·체험 before 술·운동; 🍷 🎲 tab icons. Chip filing order (AREA_TABS subs) unchanged — display order only | Feedback: "남자가 만든 티가 난다" (near-black + signal yellow, 술·호프·당구 first) |
| 2026-11-27 | No black buttons: main actions in soft indigo `--primary #5b5fd6`; picked chips/tabs/big buttons as pale indigo `--pick` (#eeeffd, text #3d3fa8, border #c6c8f4); butter yellow stays for 담음 · 고정 · tags; toasts and map station markers stay dark. Settings sheet: handle, headings on top, 뭐할까 → 언제 → 나잇대 → 예산(1인 기준), 확인 pinned | Feedback: the sheet looked dull, black fills felt heavy |
| 2026-11-27 | Settings = 누구랑 (friends · couple · work · family + age 10…60+, `Query.companion`, `companionFit`) · 뭐할까 (9 contents with examples, none = 아무거나; 데이트 → companion couple, old `v=date` links mapped) · 언제 (date + time only). 예산 removed from the screen and links. Ages 40/50/60+ score as "40+" | Owner: "뭐할까" mixed who and what; buttons too big and uneven; presets (평일 낮…) and budget added little |
| 2026-12-02 | Region picker "수도권 ▾" above the departures (`RegionPicker`): switching clears departures from another network (with undo); a hand-picked region stays put and reads bare names as its own station ("시청" → "시청(부산)"); 만날 동네 browser opens on it. Placeholder "성수, 연남, 서면…". Final check passed (deploy, ODsay, phone flow); no more features — promotion next (checklist L); KTX/SRT and "other-region stations in search" parked | Owner: a capital station already filled made regional input confusing; time to launch |
| 2026-12-02 | Pre-launch polish: station rows pick on click (a touch that scrolls the list no longer picks); official logo = the header mark (two stops joined by a line, second one butter yellow) for the tab icon (`src/app/icon.svg`), home-screen and app icons; pointer cursor + hover fill for mouse users; disabled main buttons solid, not see-through; 320 px fixes (누구랑 row, 언제 date); "이 지역에서 다시 검색" only after the user moves the map | Owner phone test: scrolling the station list selected a station; the tab still showed the old "그" icon |
| 2026-12-02 | Class sheet: the browser writes `tab_master` (visit) and `tab_event` (every tracked event) to the mid-term landing's Apps Script with GET insert, like the course template (`src/lib/sheetLog.ts`, `NEXT_PUBLIC_SHEET_SCRIPT_URL`). `ip` = visitor's public IP masked to `a.b.*.*` (like the mid-term rows) via api.ipify.org (owner's call 2026-12-02, matches the course template; disclosed on /privacy), landing URL without result params, skipped for webdriver/localhost. `final_log` stays server → POST + token | Owner: the class dashboard reads tab_master; the new script deployment required a Google sign-in, so server rows were refused (401) |
| 2026-12-08 | Web pop-up search (Claude + web search) switched off by leaving `ANTHROPIC_API_KEY` unset; events come from public data only (Seoul culture, KCISA, TourAPI). Code stays in `src/adapters/webEvents.ts` | Measured: 4 searches, $0.53, 2 usable events (성수 1–2 per run, city-wide 0); about $0.6 a day at 4 areas |
| 2026-12-08 | Feedback M1: "가장 먼 사람도 N분" removed everywhere (cards, dart, ads); each card shows one line on what the area is like (`Recommendation.blurb`, `src/lib/blurbs.ts`): 73 hand-written lines in `data/area-blurbs.json`, else built from place counts (never opening hours). Header icons get labels (`IconTip`: hover/focus, long-press, 3 s on a phone's first visit) and a toast after 📍. Meet Map: no district section, no purpose filter, no footnote | Owner used the live app: the far-person line read as "it takes long"; icons were unclear; the map page had too much text |
| 2026-12-08 | 언제 (feedback 2.3, `src/components/WhenPicker.tsx`): one date field and, the same size, the time; tapping it floats a see-through 24-hour clock to drag (1-minute steps). A day row with 오늘/내일/이번 주말 was tried and dropped the same day (owner: too big). Times show as 24-hour everywhere ("19:30"). Settings sheet uses our icons (`PlaceIcon`, `WhoIcon`). Dart result: 다시 던지기 / 추천 동선 보기, no sharing there | Owner: 오전/오후 selects and the system date field felt dated; the dart should lead to the routes |
| 2026-12-08 | ODsay quota (1,000/day): E2E runs with `ODSAY_API_KEY` blank; station → area routes are shared through `api_cache` for 6 h (a person's own start stays in memory only); 가는 길 says when bus routes can't be loaded. The production domain `https://www.geueoman.xyz` must be registered on the ODsay Web key | Bus routes disappeared from the live site: first the www domain was not registered, then the daily quota was used up, E2E runs not being counted |

---

## 13. Open questions

- Domain name and app name in stores (그어만 / Geueoman)?
- Who issues each API key (must be the owner's accounts) and billing card for Anthropic/search provider.
- Legal: privacy policy text and location-information terms before public launch (위치정보법 — GPS is processed and discarded, but get the notice right).

## 14. Product v2–V6 (2026-11-24 → 26)

What changed after v1, in the order a user meets it. `checklist.md` has the reasons per item, `HOW-IT-WORKS.md` the numbers.

### 14.1 Two ways in (`src/components/MainForm.tsx`)
- Shared options (V6-1): **뭐할까** = 6 big buttons 아무거나 · 데이트 · 맛집·카페 · 술 · 놀거리 · 더보기 (쇼핑 · 문화 · 운동 · 체험 · 야외), optional detail chips under the chosen one (`k=indoor.escape,…`, up to 3, `src/components/MainOptions.tsx`); **언제 · 예산 · 나잇대** folded into one line that opens a bottom sheet. Budget bands start at 2~5만 (old `b=1` → 2). 놀거리·운동·체험 score as 아무거나 until V6-6 fills `data/content-counts.json` (the scoring code is in and switches on with the data).
- **어디서 만날까**: stations → 3 places (fairness gate + destination score, §7.2) + 각자 출발점. Card button **"추천 동선 보기"** opens the area screen.
- **만날 곳 정했어**: one search (`/api/areas`) over 📍 curated places, 🏙 번화가 away from stations (`data/hubs.json`) and 🚉 every station; departure stations optional.

### 14.2 Area screen (`/place/[id]`, `src/components/AreaView.tsx` + `AreaTabs`, `AreaPlaceRow`, `AreaSuggestions`, `RouteBar`, `RouteSheet`)
- Ids: curated/auto hotspot id, `역-{station}` (any station), `hub-{상권번호}` (번화가 away from stations). `areaById()` resolves all three.
- Opens with the first suggested route drawn on the map (V8); lists load when a tab is tapped. 10 tabs × ~105 chips (숙박 is map-only, `MAP_ONLY_TABS`) (`src/engine/area.ts` AREA_TABS), classified by Kakao category path; broad chips (한식·카페 …) only when no specific chip fits.
- Search centre = the area's **번화가** (`data/districts.json`), radius 2 km; distances "역에서" (hubs: "중심에서"); in-station kiosks dropped, underground malls kept.
- Map: tab-coloured dots, tapped place and route stops as icons; "이 지역에서 다시 검색"; 🔥 = Naver blog-count top 25 % (API HUB keys).
- Icons: 108 PNGs in `public/icons/places/` (2026-12-02, one line-icon set: ink outline + butter yellow); a missing file falls back to its tab icon, then the emoji (names: that folder's README; `pnpm icons:list`).
- Lists are cached as one row per area/tab/chip in Supabase `api_cache` for 20 h (Kakao ≤ 24 h), warmed nightly for 1등급 areas (`/api/cron/warm`).

### 14.3 Routes (`src/engine/area.ts`, `src/services/routes.ts`)
- The group's own lists per area (`src/lib/routeStore.ts`, device only, up to 5: 1안·2안 …). Order = theirs (drag); "순서 자동 정리" only on request. **No clock times or stay lengths**: walking minutes between stops + last trains.
- **추천 동선 (V6)**: short rows, flow only ("놀거리 동선 · 식사 → 방탈출 → 카페"), no names/prices/emoji; picks from the main screen (`k=indoor.escape,…`) first, each alone + all together, then one row per content group the area has (`src/engine/contentRoutes.ts`). Age/time/budget reorder and filter inside; the price guess is never shown. Tap = map preview, 담기 = real places.
- **고른 곳 기준 추천** (core): 📌 anchors stay; empty stages of the vibe template are filled with the place that adds the least walking between neighbouring stops (`planAround`), shown in the same rows: 가까운 곳으로, then one "○○ 더하기" row per content group (`contentRoutesAround`).
- Share without stations; the share page shows only where + what kind. "내 동선으로 가져오기" copies a shared route into the friend's lists. Shared stops are re-verified against Kakao / our events (never client text).

### 14.4 번화가 data (`scripts/`, quarterly `pnpm data:refresh`)
- `build-districts.ts`: densest 100 m-grid spot of 상권정보 food/café shops near the area's own named point (Kakao) → centre, radius, shop count (460 areas; parks/palaces excluded).
- `build-strips.ts`: centres within 350 m = one strip (shared stations, best tier, never twice in a result).
- `name-hubs.ts`: names people use — named street → landmark → road, then a **local nickname** replaces the 동 (불당동 → 신불당, 신사동 → 가로수길) when chain branch names within 400 m use it (≥ 5 and ≥ 25 %, "…신불당점") and Naver blogs do too ("신불당 맛집" ≥ 5,000); neighbours in the same 동 within 1 km share it. `data/hub-names.json` overrides everything.
- `build-hubs.ts`: 소상공인 주요상권 with ≥ 100 food/café shops not already covered → named 번화가 away from stations (199). Over 1.5 km from a station: no subway time shown.
- Recommendation uses them: area size = 번화가 shops; shown minutes add the station → 번화가 walk (fairness/ranking compare rail time only).

### 14.5 Meet Map v4 (`src/engine/meetmap.ts`)
- Counted from `shares`: one meetup per share, one per device per place per period, strips merged, places/districts shown only with ≥ 3 devices. "뜨는 동네" (NEW/▲/▼ vs previous period). The per-district section and the purpose filter were removed on 2026-12-08. `meet_edges` is no longer written.

### 14.6 Ops
- Admin: `/admin/login` (ADMIN_SECRET, else CRON_SECRET) → HttpOnly cookie; 5 failures / 15 min lockout. Never a secret in a URL.
- E2E runs against its own build with Supabase switched off (never writes test data).
- Next: V5 departure from an address / bus times (`checklist.md`).
