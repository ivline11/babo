# CLAUDE.md — Geueoman (그어만, "So where do we meet?")

This is the single source of truth for building the Geueoman app from scratch.
Read it fully before writing code. When a decision changes, update this file first, then the code.
Code, comments, commits and this file are in English. **All user-facing UI text is Korean.**

---

## 0. Product in one paragraph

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
| Monetisation | **Sponsored places & events**, always labelled "광고". Build the data model for it now, sell later. |
| First public release | **Within 1 week.** Week 2 adds events + Meet Map polish. |

---

## 3. Core features (priority order)

| ID | Feature | Why it is core |
|---|---|---|
| **F1** | **Place recommendation** — 3 places for the group | The decision users hate making. Fair travel time is an *input constraint*, not the product. |
| **F2** | **Content plan per place** — restaurant → cafe → activity, walking order | Users said "even after picking an area we still have to search". |
| **F3** | **Today's events** — festivals, pop-ups, exhibitions, performances near each place | Gives a *reason* to go somewhere new ("늘 같은 곳" pain). Differentiator vs. midpoint apps. |
| **F4** | **Pick & share** — select candidates, share card/link, friends open it with no install | Viral loop. The output is visual and social by nature. |
| **F5** | **Meet Map** — public anonymised map of where neighbourhoods meet | Content that brings people back and makes the product feel alive. Data asset for ads later. |
| **F6** | **Dart** — "그냥 정해줘": random pick among the good options, with animation | Fun, shareable, matches "fewer choices". |

**Not in v1 (Won't):** login, booking/payment, bus/KTX routing, nationwide coverage, crowd forecasts, native app, group voting rooms, ratings/reviews (we have no licensed source — never invent them).

### 3.1 Release plan

- **v1 (day 7)**: F1, F2, F4, F6, live crowd badge, Meet Map recording + simple map page.
- **v1.1 (day 14)**: F3 events, Meet Map visual polish, sponsored-slot plumbing (no paid partners yet), analytics dashboard.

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
│                              │
│ 출발                         │
│ [● 신촌        ][📍]         │  ← station autocomplete; 📍 = use my GPS
│ [● 잠실        ]             │
│ [+ 추가]                     │
│                              │
│ 언제   [지금 오후 7:38][평일 낮][평일 저녁][주말 낮][주말 저녁] + 시간 세부 설정 │
│ 뭐 해  [아무거나][데이트][술][카페]│
│        [맛집][산책][전시][쇼핑]│
│ 예산(인당) [상관없음][2만 이하][2~5만][5~10만][10~20만][20만 이상]│
│ 나잇대 [상관없음][10대][20대][30대][40대+]│
│                              │
│ ┌──────────────────────────┐ │
│ │       장소 추천           │ │  ← fixed bottom primary button
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### 4.3 Results screen

- Top: 3 place cards in a vertical list (not a carousel — easier to compare).
  - Place name + area photo/illustration, crowd badge, **per-person travel bars**, 1-line reason, up to 2 tags (`오늘 행사`, `덜 붐빔`).
  - Checkbox on each card → selects it for sharing.
- Travel minutes must match between the card and the plan sheet: both use the **subway-only** basis (graph minutes). ODsay routes in the sheet are filtered to subway paths; bus-inclusive routes come in checklist stage 27.
- Tap a card → **Plan sheet** (bottom sheet): map with numbered stops, stop list (restaurant → cafe → activity) with walking minutes, "다른 곳" swap per stop, today's events nearby, transit route per person (top place only).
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

```
SEOUL_OPENAPI_KEY=
KAKAO_REST_API_KEY=
NEXT_PUBLIC_KAKAO_JS_KEY=
ODSAY_API_KEY=
ODSAY_PROXY_URL=
DATA_GO_KR_KEY=               # ONE 공공데이터포털 key for every data.go.kr dataset (TourAPI, 문화정보, 상권정보, 기상청, 특일 …) — apply for each dataset, same key
ANTHROPIC_API_KEY=            # events job only
EVENTS_LLM_MODEL=claude-sonnet-5-5  # events job model (web search + extraction)
TOUR_API_BASE=                # optional override of the TourAPI festival endpoint
DISABLE_EXTERNAL_APIS=        # 1 = force every fallback (testing)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=
QUERY_SIGNING_SECRET=         # HMAC for queryId (falls back to CRON_SECRET)
NEXT_PUBLIC_SITE_URL=
```

Commit `.env.example` with names only.

No per-dataset key names (`TOUR_API_KEY`, `CULTURE_INFO_KEY`, `SEMAS_API_KEY` …): the portal issues one key per account. Code reads `DATA_GO_KR_KEY` and still accepts the legacy `TOUR_API_KEY`, so renaming in `.env.local`/Vercel is safe at any time.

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
  | { kind: "gps"; lat: number; lng: number };

type Query = {
  origins: Origin[];                  // 1..8
  when: "now" | "weekday_day" | "weekday_eve" | "weekend_day" | "weekend_eve" | "custom"; // resolved by engine/time.ts
  at?: string;                        // "YYYY-MM-DDTHH:mm" KST when when = "custom"
  vibe: "any" | "date" | "drink" | "cafe" | "food" | "walk" | "culture" | "shop";
  budget: "any" | 1 | 2 | 3 | 4 | 5;  // per person: ≤2만, 2~5만, 5~10만, 10~20만, 20만+ (→ area price level 1,2,3,3,3)
  age?: "10" | "20" | "30" | "40+";
  exclude?: string[];                 // hotspot ids (e.g. "늘 가던 곳")
  seed?: number;                      // dart reproducibility
};
```

### 7.2 Pipeline

1. **Resolve origins** — GPS → 3 nearest stations by haversine; cost = walk (distance / 80 m·min⁻¹ × 1.3) + graph time, take min.
2. **Travel matrix** — one Dijkstra per origin → `t[o][h]` minutes to each hotspot's best station.
3. **Hard filters** — vibe, budget (area price level within ±1 of the chosen band; both 1..5), exclude, max travel cap (no one > 90 min); relaxed in order cap → budget → vibe when fewer than 3 remain. Teens (10대): drinking areas are always filtered (never relaxed) and 술 becomes 아무거나.
4. **Score (lower is better, unit = minutes)** — all weights in `config.ts`:
   ```
   worst   = max_o t[o][h]
   spread  = stddev_o t[o][h]
   mean    = avg_o t[o][h]
   fit     = vibeMatch(h, vibe) + ageMatch(h, age) + priceMatch(h, budget) + sizeBonus(h)
             // vibe 0..6; age 0..9 (live Seoul age share when available, else area bias);
             // price: no budget 2, budget chosen 6 − 2·|level − band|; size 0..3 (log2 of places within 500 m)
   novelty = small bonus for places outside this week's top-10 — ONLY when the week has enough shares to rank (threshold in config); otherwise 0
   timeFit = time-of-day and opening-hours fit (stage 18): markets/museums/parks penalised in the evening or when closed; holidays from 특일 data
   crowd   = crowdPenalty(level)   // 여유 0, 보통 3, 약간 붐빔 8, 붐빔 15
   score   = 1.0*worst + 0.6*spread + 0.3*mean + crowd - fit - novelty - timeFit
   ```
   Travel fairness constrains; **fit, novelty and crowd decide among the reachable places** — this is what makes it a place recommender, not a midpoint calculator.
5. **Crowd injection** — live crowd for top 10 (§6.3), rescore.
6. **Diversify** — pick 3 with MMR so they are not adjacent duplicates (different main stations, ideally different vibes). When novelty data exists: **1 safe pick (best score) + 2 new places**.
7. **Alternative** — if #1 is 붐빔, attach the least crowded `alternatives` entry.
8. **Reasons & tags** — rule-based one-liners from the numbers ("가장 먼 사람도 38분", "지금 여유", "오늘 행사 2개"). Tag `덜 붐빔` only for **live level 1 (여유)** (not 보통). Tag `새로운 곳` only when novelty is active.
9. **Dart** — weighted random among top 10 (weight ∝ 1/rank²), seeded.

### 7.3 Content plan (`src/engine/plan.ts`)

Slots by vibe:

| Vibe | Slot 1 | Slot 2 | Slot 3 |
|---|---|---|---|
| any | FD6 | CE7 | AT4/CT1 or event (a food alley / 먹자골목 in the 구경 slot is acceptable) |
| date | FD6 | CE7 | AT4/CT1 or event |
| drink | FD6 | keyword "술집" | keyword "바" |
| cafe | CE7 | AT4 | CE7 (dessert keyword) |
| food | FD6 | CE7 | — |
| walk | AT4 (parks) | CE7 | FD6 |
| culture | CT1 or event | CE7 | FD6 |
| shop | keyword "편집숍" / event (pop-up) | CE7 | FD6 |

Candidate scoring per slot: distance from the station, distance from previous stop (walking order), Kakao accuracy rank, budget keyword filters, chain penalty. **Today's event can replace slot 3** when it fits the vibe. Each slot shows 1 pick + 2 spares ("다른 곳"). Output: `Plan = { stops: { slot, place, walkMin }[], totalWalkMin, events: Event[] }`.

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

Each phase has an exit condition. Update checkboxes as you go.

### Day 1 — Setup & keys
- [x] Next.js + TS + Tailwind + shadcn + Vitest + Playwright scaffold, `pnpm dev` runs
- [x] Keys: Seoul Open Data, Kakao (REST + JS, domain), ODsay, Supabase. (TourAPI, Anthropic, search: day 8)
- [x] `scripts/check-apis.ts` passes; ODsay key mode decided (Web key vs proxy)
- Exit: check script green, Vercel preview deploy live

### Day 2 — Data
- [x] `extract-landing-data.ts` → `edges.json` (640 stations asserted)
- [x] `build-stations.ts` → coordinates for all stations (misses listed and fixed)
- [x] `hotspots.json` merged (104 + 121, deduped, districts, tags) — 200 places; Seoul API names verified against the official 121 list; metro tags need review
- Exit: test "every hotspot station exists in graph" passes

### Day 3 — Engine
- [x] graph, dijkstra, nearest station, score, diversify, dart, reasons, plan slotting (pure)
- [x] Tests: 신촌+잠실 → central Seoul; 천안+홍대입구 → Suwon area; 붐빔 #1 drops; dart within top 10 and reproducible with seed; vibe=drink never returns walk-only places
- Exit: all tests pass, scoring < 50 ms

### Day 4 — Adapters & services
- [x] Seoul crowd (timeout, cache, zod, fallback), Kakao local (autocomplete, category, coord2address), ODsay (lazy)
- [x] `/api/recommend`, `/api/plan`, `/api/stations`, `/api/route-detail`
- Exit: with every external API disabled, recommend still returns 3 places labelled `estimate`

### Day 5 — Main + results UI
- [x] Main screen exactly per §4.2, GPS button, chips, sticky CTA
- [x] Results cards, travel bars, crowd badge, plan bottom sheet with map, swap, dart overlay
- Exit: on a phone, first paint → result in ≤ 3 taps and < 3 s

### Day 6 — Share & Meet Map
- [x] `/api/share`, `/s/[id]` page, OG image, Web Share API + copy link, reactions
- [x] `meet_edges` write on share, `/map` page (arcs + top places, k ≥ 3)
- Exit: share link previews correctly in KakaoTalk and Instagram DM

### Day 7 — Polish & launch
- [x] Loading/empty/error states, privacy notice, 404, PWA manifest + icons
- [x] Analytics wired, Lighthouse mobile ≥ 85, E2E main flow green
- [ ] Production deploy, post to public channels (same channels as mid-term + 1 new)
- Exit: live URL used by ≥ 20 real people

### Days 8–14 — v1.1
- [x] Events job: TourAPI + Seoul culture + web search/LLM extraction → `events` (daily cron)
- [x] "오늘 행사" tags, events in plan sheet, event can fill slot 3
- [x] Meet Map polish (weekly insights), sponsored-slot rendering with "광고" label (no paid partners yet)
- [x] `/admin` metrics
- Exit: events shown for ≥ 50% of Seoul recommendations on weekends; next XYZ test running

### Phase 3 — Whole metro area at Seoul quality (roadmap: `checklist.md` stages 15–27)
- [x] Every station as a candidate: Kakao category counts per station (500 m) → auto vibe tags; drop "dead" stations as destinations (`data/hotspots.auto.json`, 322 generated, 494/640 stations)
- [ ] Price/age tags from 소상공인 상가(상권)정보 business mix, collected once by script; price level 1..5 to match the budget bands
- [ ] Crowd estimate outside Seoul from Korail 2023 hourly ridership pattern, labelled "추정 (2023 승하차 통계)"
- [ ] Events: 한국문화정보원 문화정보 adapter + TourAPI `lDongRegnCd` 41·28 (경기도 15062536 dropped)
- [ ] Time fit: opening hours (TourAPI `detailIntro2`) + holidays (특일) + time-of-day penalties
- Exit: 20 random non-Seoul station pairs → 3 places each with tags, estimated crowd and a plan; "혼잡 정보 없음" ≤ 10%

### Next XYZ hypotheses (product validation)
- "At least 30% of users who get a recommendation will share a result."
- "At least 20% of share opens will tap '나도 장소 추천받기'."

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
| 2026-11-21 | Visual direction: subway signage. Platform grey `#f1f2f4`, ink `#17191d`, one signal yellow `#ffcc00`; official line colours for station nodes, badges and travel bars; origins drawn as a route-map track | Owner asked for line colours; replaces the provisional warm-paper/coral look, which read as a generic AI palette |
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

---

## 13. Open questions

- ~~Brand/visual direction~~ → subway-signage look (§12).
- Domain name and app name in stores (그어만 / Geueoman)?
- Who issues each API key (must be the owner's accounts) and billing card for Anthropic/search provider.
- ~~Web search provider for the events job~~ → Claude web search (§12). Revisit if Korean result quality is poor.
- Legal: privacy policy text and location-information terms before public launch (위치정보법 — GPS is processed and discarded, but get the notice right).