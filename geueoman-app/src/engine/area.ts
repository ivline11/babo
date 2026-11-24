/**
 * Area screen (checklist v2 B/C): what to do once the neighbourhood is chosen.
 * Pure: tab/sub definitions, how Kakao categories map onto them, list order and the route timeline.
 */
import { CHAIN_WORDS } from "./config";
import { haversineM, walkMinutes } from "./graph";
import type { VibeQuery } from "./types";

export type AreaTabId = "food" | "cafe" | "drink" | "outdoor" | "indoor" | "culture";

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
  /** Searched when the tab opens with no chip selected (3 pages each, up to 45 places per query). */
  base: AreaQuery[];
  /** One page per sub instead of the base queries (tabs whose places have no single category group). */
  baseFromSubs?: boolean;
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
      { id: "bar", label: "바", query: kw("칵테일바", "FD6"), match: /칵테일|바$|BAR/i, stay: 90 },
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
    id: "indoor",
    label: "실내활동",
    base: [],
    baseFromSubs: true,
    stay: 60,
    subs: [
      { id: "bowling", label: "볼링", query: kw("볼링장"), match: /볼링/, stay: 60 },
      { id: "escape", label: "방탈출", query: kw("방탈출"), match: /방탈출/, stay: 70 },
      { id: "board", label: "보드게임", query: kw("보드게임카페"), match: /보드/, stay: 90 },
      { id: "karaoke", label: "코인노래방", query: kw("코인노래방"), match: /노래/, stay: 60 },
      { id: "claw", label: "인형뽑기", query: kw("인형뽑기"), match: /뽑기방$|인형/, stay: 20 },
      { id: "gacha", label: "가챠", query: kw("가챠샵"), match: /캡슐토이|가챠/, stay: 20 },
      { id: "ps", label: "플스방", query: kw("플스방"), match: /플스|플레이스테이션|멀티방/, stay: 60 },
      { id: "pc", label: "PC방", query: kw("PC방"), match: /PC방|피씨방/i, stay: 60 },
      { id: "pingpong", label: "탁구", query: kw("탁구장"), match: /탁구/, stay: 60 },
      { id: "billiards", label: "당구", query: kw("당구장"), match: /당구/, stay: 60 },
      { id: "vr", label: "VR", query: kw("VR"), match: /VR|가상현실/i, stay: 50 },
      { id: "photo", label: "사진", query: kw("셀프사진관"), match: /사진|포토/, stay: 15 },
    ],
  },
  {
    id: "culture",
    label: "문화",
    base: [cat("CT1")],
    stay: 90,
    subs: [
      { id: "cinema", label: "영화관", query: kw("영화관"), match: /영화/, stay: 130 },
      { id: "gallery", label: "미술관", query: kw("미술관"), match: /미술|갤러리/, stay: 80 },
      { id: "exhibit", label: "전시", query: kw("전시관"), match: /전시|박물관|기념관/, stay: 80 },
      { id: "stage", label: "공연장", query: kw("공연장"), match: /공연|극장|소극장|아트홀/, stay: 120 },
      { id: "books", label: "서점", query: kw("서점"), match: /서점|책방/, stay: 40 },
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
    case "shop":
      return "outdoor";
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
  if (/놀거리|노래방|사진/.test(label)) return "indoor";
  return "outdoor";
}

export type RouteStop = { id: string; name: string; lat: number; lng: number; url: string; tab: AreaTabId; sub: string | null };
export type TimedStop = RouteStop & { start: number; end: number; walkMin: number };

/** Usual order of a meetup: eat, coffee, do something, then drinks. */
const TAB_ORDER: Record<AreaTabId, number> = { food: 0, cafe: 1, outdoor: 2, indoor: 2, culture: 2, drink: 3 };

export function stayMinutes(s: Pick<RouteStop, "tab" | "sub">): number {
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
