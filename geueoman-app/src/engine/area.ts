/**
 * Area screen (checklist v2 B/C): what to do once the neighbourhood is chosen.
 * Pure: tab/sub definitions, how Kakao categories map onto them, list order and the route timeline.
 */
import { CHAIN_WORDS } from "./config";
import { haversineM, walkMinutes } from "./graph";
import type { VibeQuery } from "./types";

export type AreaTabId = "food" | "cafe" | "drink" | "shop" | "indoor" | "exp" | "outdoor" | "culture";

/** A Kakao query: category group search, or keyword search (optionally limited to a category group). */
export type AreaQuery = { kind: "category"; code: string } | { kind: "keyword"; keyword: string; code?: string };

export type AreaSub = {
  id: string;
  label: string;
  query: AreaQuery;
  /** Matches Kakao `category_name` ("음식점 > 한식 > 육류,고기") to put a place under this chip. */
  match: RegExp;
  /** Typical time spent there, for the route timeline (minutes). */
  stay: number;
};

export type AreaTab = {
  id: AreaTabId;
  label: string;
  /** Broad queries searched with the tab, next to one page of every chip (checklist E4). */
  base: AreaQuery[];
  subs: AreaSub[];
  stay: number;
};

const kw = (keyword: string, code?: string): AreaQuery => ({ kind: "keyword", keyword, code });
const cat = (code: string): AreaQuery => ({ kind: "category", code });

export const AREA_TABS: AreaTab[] = [
  {
    id: "food",
    label: "식사",
    base: [cat("FD6")],
    stay: 60,
    subs: [
      { id: "korean", label: "한식", query: kw("한식", "FD6"), match: /한식/, stay: 60 },
      { id: "meat", label: "고기", query: kw("고기", "FD6"), match: /육류|고기|삼겹|갈비|곱창/, stay: 80 },
      { id: "japanese", label: "일식", query: kw("일식", "FD6"), match: /일식|초밥|돈까스|라멘|우동/, stay: 60 },
      { id: "chinese", label: "중식", query: kw("중식", "FD6"), match: /중식|중국/, stay: 60 },
      { id: "western", label: "양식", query: kw("양식", "FD6"), match: /양식|이탈리|파스타|피자|스테이크|햄버거/, stay: 60 },
      { id: "asian", label: "아시안", query: kw("아시아음식", "FD6"), match: /아시아|베트남|태국|인도/, stay: 60 },
      { id: "snack", label: "분식", query: kw("분식", "FD6"), match: /분식|떡볶이|김밥/, stay: 40 },
    ],
  },
  {
    id: "cafe",
    label: "카페",
    base: [cat("CE7")],
    stay: 60,
    subs: [
      { id: "cafe", label: "카페", query: cat("CE7"), match: /카페$|커피/, stay: 60 },
      { id: "dessert", label: "디저트", query: kw("디저트카페", "CE7"), match: /디저트|케이크|아이스크림|도넛/, stay: 50 },
      { id: "bakery", label: "베이커리", query: kw("베이커리", "CE7"), match: /베이커리|제과|빵/, stay: 40 },
      { id: "theme", label: "테마카페", query: kw("테마카페", "CE7"), match: /테마카페|북카페|루프탑/, stay: 60 },
    ],
  },
  {
    id: "drink",
    label: "술",
    base: [kw("술집", "FD6")],
    stay: 90,
    subs: [
      { id: "izakaya", label: "이자카야", query: kw("이자카야", "FD6"), match: /이자카야|일본식주점/, stay: 90 },
      { id: "pocha", label: "포차", query: kw("포차", "FD6"), match: /포장마차|포차|실내포장마차/, stay: 90 },
      { id: "hof", label: "호프", query: kw("호프", "FD6"), match: /호프|맥주/, stay: 90 },
      { id: "wine", label: "와인바", query: kw("와인바", "FD6"), match: /와인/, stay: 90 },
      { id: "rooftop", label: "루프탑", query: kw("루프탑바"), match: /루프탑/, stay: 90 },
      { id: "lp", label: "LP바", query: kw("LP바"), match: /LP|음악/i, stay: 90 },
      { id: "pub", label: "펍", query: kw("펍", "FD6"), match: /펍|PUB/i, stay: 90 },
      { id: "bar", label: "바", query: kw("칵테일바", "FD6"), match: /칵테일|바$|BAR/i, stay: 90 },
    ],
  },
  {
    id: "shop",
    label: "쇼핑",
    base: [],
    stay: 60,
    subs: [
      { id: "dept", label: "백화점", query: kw("백화점"), match: /백화점/, stay: 90 },
      { id: "mall", label: "쇼핑몰", query: kw("복합쇼핑몰"), match: /복합쇼핑몰|쇼핑센터|아울렛/, stay: 90 },
      { id: "underground", label: "지하상가", query: kw("지하상가"), match: /상가,아케이드|지하상가|지하쇼핑/, stay: 50 },
      { id: "clothes", label: "옷가게", query: kw("옷가게"), match: /의류판매|패션$/, stay: 40 },
      { id: "select", label: "편집숍", query: kw("편집샵"), match: /패션잡화|편집|의류판매/, stay: 40 },
      { id: "vintage", label: "빈티지", query: kw("빈티지"), match: /중고용품|구제|의류판매/, stay: 40 },
      { id: "props", label: "소품샵", query: kw("소품샵"), match: /인테리어장식|소품|팬시|문구/, stay: 30 },
      { id: "stationery", label: "문구", query: kw("문구"), match: /문구/, stay: 30 },
      { id: "beauty", label: "화장품", query: kw("화장품"), match: /화장품|향수|드럭스토어/, stay: 30 },
      { id: "popup", label: "팝업", query: kw("팝업"), match: /팝업스토어/, stay: 40 },
      { id: "books", label: "서점·음반", query: kw("서점"), match: /서점|책방|음반|레코드/, stay: 40 },
      { id: "living", label: "생활용품", query: kw("다이소"), match: /생활용품점|다이소/, stay: 30 },
    ],
  },
  {
    id: "indoor",
    label: "놀거리",
    base: [],
    stay: 60,
    subs: [
      { id: "escape", label: "방탈출", query: kw("방탈출"), match: /방탈출/, stay: 70 },
      { id: "board", label: "보드게임", query: kw("보드게임카페"), match: /보드/, stay: 90 },
      { id: "karaoke", label: "노래방", query: kw("노래방"), match: /노래/, stay: 60 },
      { id: "arcade", label: "오락실", query: kw("오락실"), match: /오락실/, stay: 40 },
      { id: "claw", label: "인형뽑기", query: kw("인형뽑기"), match: /뽑기방$|인형/, stay: 20 },
      { id: "gacha", label: "가챠", query: kw("가챠샵"), match: /캡슐토이|가챠/, stay: 20 },
      { id: "comic", label: "만화카페", query: kw("만화카페"), match: /만화/, stay: 90 },
      { id: "ps", label: "플스방", query: kw("플스방"), match: /플스|멀티방/, stay: 60 },
      { id: "pc", label: "PC방", query: kw("PC방"), match: /PC방|피씨방/i, stay: 60 },
      { id: "vr", label: "VR", query: kw("VR체험"), match: /VR|가상현실/i, stay: 50 },
      { id: "bowling", label: "볼링", query: kw("볼링장"), match: /볼링/, stay: 60 },
      { id: "billiards", label: "당구", query: kw("당구장"), match: /당구/, stay: 60 },
      { id: "pingpong", label: "탁구", query: kw("탁구장"), match: /탁구/, stay: 60 },
      { id: "screenball", label: "스크린야구", query: kw("스크린야구"), match: /스크린야구|야구연습/, stay: 60 },
      { id: "screengolf", label: "스크린골프", query: kw("스크린골프"), match: /스크린골프|골프연습/, stay: 90 },
      { id: "climbing", label: "클라이밍", query: kw("클라이밍"), match: /클라이밍/, stay: 90 },
    ],
  },
  {
    id: "exp",
    label: "체험",
    base: [],
    stay: 60,
    subs: [
      { id: "craft", label: "공방·클래스", query: kw("공방"), match: /미술,공예|공방|도자기|클래스/, stay: 90 },
      { id: "photo", label: "사진관", query: kw("셀프사진관"), match: /사진/, stay: 15 },
      { id: "fortune", label: "사주·타로", query: kw("사주카페"), match: /사주|운명감정|타로/, stay: 40 },
      { id: "animal", label: "동물카페", query: kw("고양이카페"), match: /애견카페|고양이카페|동물카페|라쿤|미어캣/, stay: 60 },
      { id: "spa", label: "찜질방", query: kw("찜질방"), match: /찜질|사우나|스파/, stay: 120 },
      { id: "nail", label: "네일", query: kw("네일"), match: /네일/, stay: 60 },
    ],
  },
  {
    id: "outdoor",
    label: "야외·구경",
    base: [cat("AT4")],
    stay: 40,
    subs: [
      { id: "park", label: "공원", query: kw("공원"), match: /공원/, stay: 40 },
      { id: "walk", label: "산책로", query: kw("산책로"), match: /산책|둘레길|거리$/, stay: 40 },
      { id: "view", label: "전망", query: kw("전망대"), match: /전망/, stay: 30 },
      { id: "market", label: "시장", query: kw("시장"), match: /시장/, stay: 40 },
      { id: "sight", label: "명소", query: cat("AT4"), match: /관광|명소|궁|유적/, stay: 40 },
    ],
  },
  {
    id: "culture",
    label: "문화",
    base: [cat("CT1")],
    stay: 90,
    subs: [
      { id: "cinema", label: "영화관", query: kw("영화관"), match: /영화/, stay: 130 },
      { id: "gallery", label: "미술관", query: kw("미술관"), match: /미술관|갤러리|화랑/, stay: 80 },
      { id: "exhibit", label: "전시·박물관", query: kw("전시관"), match: /전시|박물관|기념관/, stay: 80 },
      { id: "stage", label: "공연장", query: kw("공연장"), match: /공연|극장|소극장|아트홀/, stay: 120 },
      { id: "aquarium", label: "아쿠아리움", query: kw("아쿠아리움"), match: /아쿠아리움|수족관/, stay: 90 },
    ],
  },
];

export const TAB_BY_ID = new Map(AREA_TABS.map((t) => [t.id, t]));

/** The tab the area screen opens on, from the vibe chosen on the results screen (checklist B3-2). */
export function tabForVibe(v: VibeQuery | undefined): AreaTabId {
  switch (v) {
    case "drink":
      return "drink";
    case "cafe":
    case "date":
      return "cafe";
    case "walk":
      return "outdoor";
    case "shop":
      return "shop";
    case "culture":
      return "culture";
    default:
      return "food";
  }
}

/**
 * Sub chip for a place from its Kakao category path. The chip whose query found it wins when the path agrees;
 * `undefined` = drop: a keyword hit whose category matches nothing in the tab (Kakao keyword search is loose,
 * "보드게임카페" also returns cocktail bars).
 */
export function classify(tab: AreaTab, path: string, foundBy?: string): string | null | undefined {
  const by = foundBy ? tab.subs.find((s) => s.id === foundBy) : undefined;
  if (by && by.match.test(path)) return by.id;
  const hit = tab.subs.find((s) => s.match.test(path))?.id;
  if (hit) return hit;
  return foundBy ? undefined : null;
}

/** Bars found by the "식사" category search belong in the 술 tab. */
export function isBarPath(path: string): boolean {
  return /술집|주점|호프|이자카야|포장마차|와인|칵테일|바$/.test(path);
}

export type AreaPlace = {
  id: string;
  name: string;
  /** Full Kakao category path, e.g. "음식점 > 한식 > 육류,고기". */
  path: string;
  /** Last segment of the path, shown under the name. */
  category: string;
  lat: number;
  lng: number;
  url: string;
  tab: AreaTabId;
  sub: string | null;
  /** Metres from the station. */
  distM: number;
  /** Naver blog posts mentioning area + name (null = not checked). */
  blog: number | null;
  /** 🔥: among the most written-about places of this list. */
  hot: boolean;
};

export function isChain(name: string): boolean {
  return CHAIN_WORDS.some((w) => name.includes(w));
}

/**
 * List order (checklist B3-1): 🔥 first (more posts first), then nearer to the station; chains go last.
 * Kakao gives no ratings, so this is the best honest order we have.
 */
export function sortPlaces(places: AreaPlace[]): AreaPlace[] {
  return [...places].sort(
    (a, b) =>
      Number(isChain(a.name)) - Number(isChain(b.name)) ||
      Number(b.hot) - Number(a.hot) ||
      (b.hot ? (b.blog ?? 0) - (a.blog ?? 0) : 0) ||
      a.distM - b.distM ||
      a.id.localeCompare(b.id),
  );
}

/**
 * 🔥 = at least `min` posts and in the top `share` of the places that were checked. Chains never get it
 * (every Starbucks has thousands of posts; that says nothing about this area).
 */
export function markHot(places: AreaPlace[], min = 30, share = 0.25): AreaPlace[] {
  const counts = places.filter((p) => !isChain(p.name)).map((p) => p.blog).filter((n): n is number => n != null).sort((a, b) => b - a);
  if (!counts.length) return places;
  const cut = Math.max(min, counts[Math.max(0, Math.ceil(counts.length * share) - 1)]);
  return places.map((p) => ({ ...p, hot: !isChain(p.name) && p.blog != null && p.blog >= cut }));
}

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return Math.round(haversineM(a.lat, a.lng, b.lat, b.lng));
}

/* ---------- route (checklist C) ---------- */

/** Automatic course slot label (engine/plan) → area tab, to seed a new route with the suggested course. */
export function tabForPlanSlot(label: string): AreaTabId {
  if (/식사|한정식/.test(label)) return "food";
  if (/카페|디저트|찻집/.test(label)) return "cafe";
  if (/1차|2차/.test(label)) return "drink";
  if (/전시|실내 구경/.test(label)) return "culture";
  if (/사진/.test(label)) return "exp";
  if (/놀거리|노래방/.test(label)) return "indoor";
  if (/쇼핑/.test(label)) return "shop";
  return "outdoor";
}

export type RouteStop = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  url: string;
  tab: AreaTabId;
  sub: string | null;
  /** An event/pop-up stop (url is the event page, not a Kakao place). */
  event?: boolean;
};

/** A ready-made route offered under the map (checklist E2). */
export type SuggestedRoute = { kind: "basic" | "hot" | "event"; title: string; stops: RouteStop[] };
export type TimedStop = RouteStop & { start: number; end: number; walkMin: number };

/** Usual order of a meetup: eat, coffee, do something, then drinks. */
const TAB_ORDER: Record<AreaTabId, number> = { food: 0, cafe: 1, shop: 2, outdoor: 2, indoor: 2, exp: 2, culture: 2, drink: 3 };

export function stayMinutes(s: Pick<RouteStop, "tab" | "sub" | "event">): number {
  if (s.event) return 60;
  const tab = TAB_BY_ID.get(s.tab)!;
  return tab.subs.find((x) => x.id === s.sub)?.stay ?? tab.stay;
}

/**
 * Order stops by meetup stage, and within a stage by walking distance from the previous stop (nearest first),
 * then lay them on a timeline from `startMin` (minutes after midnight).
 */
export function buildRoute(stops: RouteStop[], startMin: number, from?: { lat: number; lng: number }): TimedStop[] {
  const byStage = new Map<number, RouteStop[]>();
  for (const s of stops) byStage.set(TAB_ORDER[s.tab], [...(byStage.get(TAB_ORDER[s.tab]) ?? []), s]);
  const ordered: RouteStop[] = [];
  let prev = from ?? stops[0];
  for (const stage of [...byStage.keys()].sort((a, b) => a - b)) {
    const left = [...byStage.get(stage)!];
    while (left.length) {
      left.sort((a, b) => (prev ? haversineM(prev.lat, prev.lng, a.lat, a.lng) - haversineM(prev.lat, prev.lng, b.lat, b.lng) : 0) || a.id.localeCompare(b.id));
      const next = left.shift()!;
      ordered.push(next);
      prev = next;
    }
  }
  const out: TimedStop[] = [];
  let t = startMin;
  let at: { lat: number; lng: number } | undefined = from;
  for (const s of ordered) {
    const walkMin = at ? Math.round(walkMinutes(haversineM(at.lat, at.lng, s.lat, s.lng))) : 0;
    const start = t + walkMin;
    const end = start + stayMinutes(s);
    out.push({ ...s, start, end, walkMin });
    t = end;
    at = s;
  }
  return out;
}

/** 19:00 → "오후 7:00"; minutes past midnight may exceed 24 h. */
export function clockLabel(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${mm}`;
}
