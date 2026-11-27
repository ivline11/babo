/**
 * Area screen (checklist v2 B/C): what to do once the neighbourhood is chosen.
 * Pure: tab/sub definitions, how Kakao categories map onto them, list order and the route timeline.
 */
import { CHAIN_WORDS } from "./config";
import { haversineM, walkMinutes } from "./graph";
import type { VibeQuery } from "./types";

export type AreaTabId = "food" | "cafe" | "drink" | "shop" | "indoor" | "sport" | "exp" | "outdoor" | "culture" | "stay";

/** Tabs shown on the map only: never put into a route (숙박, user decision 2026-11-26). */
export const MAP_ONLY_TABS: ReadonlySet<AreaTabId> = new Set(["stay"]);

/** A Kakao query: category group search, or keyword search (optionally limited to a category group). */
export type AreaQuery = { kind: "category"; code: string } | { kind: "keyword"; keyword: string; code?: string };

export type AreaSub = {
  id: string;
  label: string;
  query: AreaQuery;
  /** Matches Kakao `category_name` ("음식점 > 한식 > 육류,고기") to put a place under this chip. */
  match: RegExp;
  /** Broad chip (한식, 카페 …): checked only after every specific chip, so 회·국밥 don't land under 한식. */
  generic?: boolean;
};

export type AreaTab = {
  id: AreaTabId;
  label: string;
  /** Broad queries searched with the tab, next to one page of every chip (checklist E4). */
  base: AreaQuery[];
  subs: AreaSub[];
};

const kw = (keyword: string, code?: string): AreaQuery => ({ kind: "keyword", keyword, code });
const cat = (code: string): AreaQuery => ({ kind: "category", code });

/** Tab order (owner feedback 2026-11-27): eat, café, then 쇼핑 · 문화 · 체험 · 놀거리 · 야외, then 술 · 운동; 숙박 last. */
export const AREA_TABS: AreaTab[] = [
  {
    id: "food",
    label: "식사",
    base: [cat("FD6")],
    subs: [
      { id: "korean", label: "한식", query: kw("한식", "FD6"), match: /한식/, generic: true },
      { id: "meat", label: "고기", query: kw("고기", "FD6"), match: /육류|고기|삼겹|갈비|곱창|족발|보쌈/ },
      { id: "seafood", label: "해산물·회", query: kw("횟집", "FD6"), match: /해물|생선|회$|조개|대게|게요리/ },
      { id: "soup", label: "국밥·해장", query: kw("국밥", "FD6"), match: /국밥|해장국|감자탕|설렁탕|곰탕|순대/ },
      { id: "shabu", label: "샤브샤브", query: kw("샤브샤브", "FD6"), match: /샤브/ },
      { id: "japanese", label: "일식", query: kw("일식", "FD6"), match: /일식/, generic: true },
      { id: "sushi", label: "초밥·오마카세", query: kw("오마카세", "FD6"), match: /초밥|롤$|오마카세/ },
      { id: "katsu", label: "돈까스·라멘", query: kw("돈까스", "FD6"), match: /돈까스|우동|라면|라멘/ },
      { id: "chinese", label: "중식·마라", query: kw("중식", "FD6"), match: /중식|중국|양꼬치|마라/ },
      { id: "western", label: "양식", query: kw("양식", "FD6"), match: /양식|이탈리|파스타|스테이크/, generic: true },
      { id: "pizza", label: "피자·버거", query: kw("피자", "FD6"), match: /피자|햄버거|버거/ },
      { id: "chicken", label: "치킨", query: kw("치킨", "FD6"), match: /치킨|닭강정/ },
      { id: "asian", label: "아시안", query: kw("아시아음식", "FD6"), match: /아시아|베트남|태국|인도|동남아/ },
      { id: "mexican", label: "멕시칸", query: kw("타코", "FD6"), match: /멕시칸/ },
      { id: "brunch", label: "브런치·샐러드", query: kw("브런치", "FD6"), match: /브런치|샐러드|샌드위치/ },
      { id: "buffet", label: "뷔페", query: kw("뷔페", "FD6"), match: /뷔페/ },
      { id: "snack", label: "분식", query: kw("분식", "FD6"), match: /분식|떡볶이|김밥/ },
    ],
  },
  {
    id: "cafe",
    label: "카페",
    base: [cat("CE7")],
    subs: [
      { id: "cafe", label: "카페", query: cat("CE7"), match: /카페$|커피/, generic: true },
      { id: "dessert", label: "디저트", query: kw("디저트카페", "CE7"), match: /디저트|케이크|아이스크림|도넛|빙수/ },
      { id: "bakery", label: "베이커리", query: kw("베이커리", "CE7"), match: /베이커리|제과|빵/ },
      { id: "theme", label: "이색카페", query: kw("이색카페", "CE7"), match: /테마카페/ },
      { id: "book", label: "북카페", query: kw("북카페", "CE7"), match: /북카페/ },
      { id: "large", label: "대형카페", query: kw("대형카페", "CE7"), match: /카페$/, generic: true },
      { id: "rooftop", label: "루프탑", query: kw("루프탑카페", "CE7"), match: /루프탑|카페$/, generic: true },
    ],
  },
  {
    id: "shop",
    label: "쇼핑",
    base: [],
    subs: [
      { id: "dept", label: "백화점", query: kw("백화점"), match: /백화점/ },
      { id: "mall", label: "쇼핑몰", query: kw("복합쇼핑몰"), match: /복합쇼핑몰|쇼핑센터|아울렛/ },
      { id: "underground", label: "지하상가", query: kw("지하상가"), match: /상가,아케이드|지하상가|지하쇼핑/ },
      { id: "clothes", label: "옷가게", query: kw("옷가게"), match: /의류판매|패션$/, generic: true },
      { id: "select", label: "편집숍", query: kw("편집샵"), match: /패션잡화|편집|의류판매/, generic: true },
      { id: "vintage", label: "빈티지", query: kw("빈티지"), match: /중고용품|구제|의류판매/, generic: true },
      { id: "shoes", label: "신발", query: kw("신발"), match: /구두,신발|신발/ },
      { id: "gacha", label: "가챠", query: kw("가챠샵"), match: /캡슐토이|가챠/ },
      { id: "goods", label: "굿즈·피규어", query: kw("피규어"), match: /장난감|완구|취미용품|피규어|굿즈/ },
      { id: "props", label: "소품샵", query: kw("소품샵"), match: /인테리어장식|소품|팬시/ },
      { id: "stationery", label: "문구", query: kw("문구"), match: /문구/ },
      { id: "beauty", label: "화장품·향수", query: kw("화장품"), match: /화장품|향수|드럭스토어/ },
      { id: "popup", label: "팝업", query: kw("팝업"), match: /팝업스토어/ },
      { id: "books", label: "서점·음반", query: kw("서점"), match: /서점|책방|음반|레코드/ },
      { id: "living", label: "생활용품", query: kw("다이소"), match: /생활용품점|다이소/ },
    ],
  },
  {
    id: "culture",
    label: "문화",
    base: [cat("CT1")],
    subs: [
      { id: "cinema", label: "영화관", query: kw("영화관"), match: /영화/ },
      { id: "gallery", label: "미술관", query: kw("미술관"), match: /미술관|갤러리|화랑/ },
      { id: "exhibit", label: "전시·박물관", query: kw("전시관"), match: /전시|박물관|기념관/ },
      { id: "stage", label: "공연장", query: kw("공연장"), match: /공연|극장|소극장|아트홀/ },
      { id: "aquarium", label: "아쿠아리움", query: kw("아쿠아리움"), match: /아쿠아리움|수족관/ },
    ],
  },
  {
    id: "exp",
    label: "체험",
    base: [],
    subs: [
      { id: "craft", label: "공방·클래스", query: kw("공방"), match: /미술,공예|공방|도자기|클래스/ },
      { id: "photo", label: "사진관", query: kw("셀프사진관"), match: /사진/ },
      { id: "fortune", label: "사주·타로", query: kw("사주카페"), match: /사주|운명감정|타로/ },
      { id: "animal", label: "동물카페", query: kw("고양이카페"), match: /애견카페|고양이카페|동물카페|라쿤|미어캣/ },
      { id: "hanbok", label: "한복대여", query: kw("한복대여"), match: /한복/ },
      { id: "spa", label: "찜질방", query: kw("찜질방"), match: /찜질|사우나/ },
      { id: "massage", label: "마사지", query: kw("마사지"), match: /체형관리|마사지|스파/ },
      { id: "nail", label: "네일", query: kw("네일"), match: /네일/ },
    ],
  },
  {
    id: "indoor",
    label: "놀거리",
    base: [],
    subs: [
      { id: "escape", label: "방탈출", query: kw("방탈출"), match: /방탈출/ },
      { id: "board", label: "보드게임", query: kw("보드게임카페"), match: /보드/ },
      { id: "karaoke", label: "노래방", query: kw("노래방"), match: /노래/ },
      { id: "arcade", label: "오락실", query: kw("오락실"), match: /오락실/ },
      { id: "claw", label: "인형뽑기", query: kw("인형뽑기"), match: /뽑기방$|인형/ },
      { id: "comic", label: "만화카페", query: kw("만화카페"), match: /만화/ },
      { id: "ps", label: "플스방", query: kw("플스방"), match: /플스|멀티방/ },
      { id: "pc", label: "PC방", query: kw("PC방"), match: /PC방|피씨방/i },
      { id: "vr", label: "VR", query: kw("VR체험"), match: /VR|가상현실/i },
    ],
  },
  {
    id: "outdoor",
    label: "야외·구경",
    base: [cat("AT4")],
    subs: [
      { id: "park", label: "공원", query: kw("공원"), match: /공원/ },
      { id: "walk", label: "산책로", query: kw("산책로"), match: /산책|둘레길|거리$/ },
      { id: "view", label: "전망", query: kw("전망대"), match: /전망/ },
      { id: "market", label: "시장", query: kw("시장"), match: /시장/ },
      { id: "themepark", label: "놀이공원", query: kw("놀이공원"), match: /테마파크|놀이공원/ },
      { id: "sight", label: "명소", query: cat("AT4"), match: /관광|명소|궁|유적/, generic: true },
    ],
  },
  {
    id: "drink",
    label: "술",
    base: [kw("술집", "FD6")],
    subs: [
      { id: "izakaya", label: "이자카야", query: kw("이자카야", "FD6"), match: /이자카야|일본식주점/ },
      { id: "pocha", label: "포차", query: kw("포차", "FD6"), match: /포장마차|포차|실내포장마차/ },
      { id: "hof", label: "호프·요리주점", query: kw("요리주점", "FD6"), match: /호프|요리주점/, generic: true },
      { id: "craft", label: "수제맥주", query: kw("수제맥주", "FD6"), match: /수제맥주|브루|맥주/ },
      { id: "trad", label: "막걸리·전통주", query: kw("막걸리", "FD6"), match: /전통주|막걸리|주막/ },
      { id: "wine", label: "와인바", query: kw("와인바", "FD6"), match: /와인/ },
      { id: "whisky", label: "위스키·칵테일", query: kw("위스키바", "FD6"), match: /칵테일|위스키|바$|BAR/i },
      { id: "rooftop", label: "루프탑", query: kw("루프탑바"), match: /루프탑/ },
      { id: "lp", label: "LP바", query: kw("LP바"), match: /LP|음악/i },
      { id: "pub", label: "펍", query: kw("펍", "FD6"), match: /펍|PUB/i },
    ],
  },
  {
    id: "sport",
    label: "운동",
    base: [],
    subs: [
      { id: "bowling", label: "볼링", query: kw("볼링장"), match: /볼링/ },
      { id: "billiards", label: "당구", query: kw("당구장"), match: /당구/ },
      { id: "pingpong", label: "탁구", query: kw("탁구장"), match: /탁구/ },
      { id: "screenball", label: "스크린야구", query: kw("스크린야구"), match: /스크린야구|야구연습/ },
      { id: "screengolf", label: "스크린골프", query: kw("스크린골프"), match: /스크린골프|골프연습/ },
      { id: "climbing", label: "클라이밍", query: kw("클라이밍"), match: /클라이밍/ },
      { id: "gym", label: "헬스장", query: kw("헬스장"), match: /헬스|피트니스/ },
      { id: "swim", label: "수영장", query: kw("수영장"), match: /수영장/ },
      { id: "tennis", label: "테니스", query: kw("테니스장"), match: /테니스/ },
      { id: "futsal", label: "풋살", query: kw("풋살장"), match: /풋살|축구장/ },
      { id: "skate", label: "스케이트·롤러", query: kw("롤러장"), match: /스케이트|롤러/ },
      { id: "shooting", label: "사격·양궁", query: kw("사격장"), match: /사격|궁도|양궁/ },
      { id: "fishing", label: "실내낚시", query: kw("실내낚시"), match: /낚시/ },
    ],
  },
  {
    // 숙박: on the map for 1박 모임 (파티룸·호텔 …), never in a route (MAP_ONLY_TABS).
    id: "stay",
    label: "숙박",
    base: [cat("AD5")],
    subs: [
      { id: "party", label: "파티룸", query: kw("파티룸"), match: /파티룸|공간대여/ },
      { id: "hotel", label: "호텔", query: kw("호텔", "AD5"), match: /호텔/ },
      { id: "motel", label: "모텔", query: kw("모텔", "AD5"), match: /모텔|여관/ },
      { id: "guest", label: "게스트하우스", query: kw("게스트하우스", "AD5"), match: /게스트하우스|호스텔|민박/ },
      { id: "pension", label: "펜션·풀빌라", query: kw("펜션", "AD5"), match: /펜션|풀빌라|리조트/ },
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
    case "play":
      return "indoor";
    case "sport":
      return "sport";
    case "exp":
      return "exp";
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
  // Found by a broad chip (한식) but a specific one fits (고기, 국밥, 회): the specific one wins, so the 한식
  // chip doesn't fill up with 고깃집.
  const specific = tab.subs.find((s) => !s.generic && s.match.test(path));
  if (by && by.generic && specific) return specific.id;
  if (by && by.match.test(path)) return by.id;
  // Specific chips first; broad ones (한식, 카페 …) only when nothing specific fits.
  const hit = (tab.subs.find((s) => !s.generic && s.match.test(path)) ?? tab.subs.find((s) => s.generic && s.match.test(path)))?.id;
  if (hit) return hit;
  return foundBy ? undefined : null;
}

/** Tabs checked for a searched place, most specific first (a 방탈출 is also "가정,생활"; a bar is also "음식점"). */
const SEARCH_TAB_ORDER: AreaTabId[] = ["stay", "indoor", "sport", "exp", "culture", "shop", "drink", "cafe", "outdoor", "food"];

/**
 * Tab and chip for any place found by the area search (owner 2026-11-26: "명단에 없는 곳도 넣고 싶다"), from its
 * Kakao category path. Places that fit no chip still get the closest tab by the path's first part; anything else
 * counts as 체험 so it can still go into a route.
 */
export function tabOfPath(path: string): { tab: AreaTabId; sub: string | null } {
  if (isBarPath(path)) return { tab: "drink", sub: classify(TAB_BY_ID.get("drink")!, path) ?? null };
  for (const id of SEARCH_TAB_ORDER) {
    const sub = classify(TAB_BY_ID.get(id)!, path);
    if (sub) return { tab: id, sub };
  }
  const head = path.split(" > ")[0] ?? "";
  const tab: AreaTabId = /음식점/.test(head) ? "food" : /카페/.test(head) ? "cafe" : /숙박/.test(head) ? "stay" : /문화,예술/.test(head) ? "culture" : /여행|관광/.test(head) ? "outdoor" : /쇼핑|패션|가정,생활 > 생활용품/.test(path) ? "shop" : "exp";
  return { tab, sub: null };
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

/**
 * Kinds people book ahead (방탈출 time slots, 공방 classes, 오마카세 seats, 공연 tickets, 스크린골프 bays): marked
 * "예약" on routes so nobody walks up to a full room (V8). Everything else is usually walk-in.
 */
const BOOK_AHEAD = new Set(["indoor.escape", "exp.craft", "food.sushi", "culture.stage", "sport.screengolf"]);
export function needsBooking(s: { tab: AreaTabId; sub: string | null; event?: boolean }): boolean {
  return !s.event && BOOK_AHEAD.has(`${s.tab}.${s.sub}`);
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
  /** 📌 "꼭 갈 곳": the anchors "고른 곳 기준 추천" builds around. */
  pinned?: boolean;
};

export type RouteLeg = RouteStop & { walkMin: number };

/** Usual order of a meetup: eat, coffee, do something, then drinks. */
const TAB_ORDER: Record<AreaTabId, number> = { food: 0, cafe: 1, shop: 2, outdoor: 2, indoor: 2, sport: 2, exp: 2, culture: 2, drink: 3, stay: 4 };

/**
 * Walking minutes into each stop, in the order the user arranged them (checklist v2 F: no clock times or stay
 * lengths; the group decides those). The first leg is from the station when given.
 */
export function routeLegs(stops: RouteStop[], from?: { lat: number; lng: number }): RouteLeg[] {
  let at = from;
  return stops.map((s) => {
    const walkMin = at ? Math.round(walkMinutes(haversineM(at.lat, at.lng, s.lat, s.lng))) : 0;
    at = s;
    return { ...s, walkMin };
  });
}

/**
 * One-tap "추천 순서로 정리": eat → cafe → do → drinks, and within a stage the nearest place to the previous stop
 * first. Only applied when the user asks; their own drag order is kept otherwise.
 */
export function suggestOrder(stops: RouteStop[], from?: { lat: number; lng: number }): RouteStop[] {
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
  return ordered;
}

/* ---------- route around the places the group already picked (checklist v2 G: the core feature) ---------- */

/** Default route shape by what the group wants to do (stages, not places). */
export const ROUTE_TEMPLATE: Record<VibeQuery, AreaTabId[]> = {
  any: ["food", "cafe", "indoor"],
  food: ["food", "cafe", "indoor"],
  cafe: ["cafe", "shop", "food"],
  drink: ["food", "drink", "indoor"],
  date: ["food", "cafe", "culture"],
  walk: ["outdoor", "cafe", "food"],
  culture: ["culture", "cafe", "food"],
  shop: ["shop", "cafe", "food"],
  play: ["food", "indoor", "cafe"],
  sport: ["food", "sport", "cafe"],
  exp: ["food", "exp", "cafe"],
};

/** "다른 걸로" variant: swap the activity stage for something else to do. */
export const ACTIVITY_SWAP: Partial<Record<AreaTabId, AreaTabId>> = { indoor: "shop", shop: "indoor", culture: "exp", exp: "culture", outdoor: "culture", sport: "indoor" };

type Pt = { lat: number; lng: number };

/**
 * Fill a route around fixed places ("anchors"): anchors take the stage of their tab, the remaining stages of the
 * template get the candidate that adds the least walking between the neighbouring stops (a 고깃집 here and a
 * 노래방 two streets away → the café goes on the way between them). `hotWeight` metres of walking a 🔥 place is
 * worth. Anchors keep their order by stage; nothing is invented when a stage has no candidate.
 */
export function planAround(
  anchors: RouteStop[],
  template: AreaTabId[],
  pool: Partial<Record<AreaTabId, AreaPlace[]>>,
  opts: { hotWeight: number; swap?: Partial<Record<AreaTabId, AreaTabId>> },
): RouteStop[] {
  type Slot = { tab: AreaTabId; stop: RouteStop | null; anchor: boolean };
  // A stage the group already filled is never swapped away.
  const picked = new Set(anchors.map((a) => a.tab));
  const slots: Slot[] = template.map((t) => ({ tab: picked.has(t) ? t : (opts.swap?.[t] ?? t), stop: null, anchor: false }));
  for (const a of anchors) {
    const free = slots.find((s) => !s.stop && s.tab === a.tab);
    if (free) Object.assign(free, { stop: a, anchor: true });
    else slots.push({ tab: a.tab, stop: a, anchor: true });
  }
  // Stage order (eat → cafe → do → drink); anchors before empty slots of the same stage keep them together.
  const ordered = slots
    .map((s, i) => ({ s, i }))
    .sort((x, y) => TAB_ORDER[x.s.tab] - TAB_ORDER[y.s.tab] || Number(y.s.anchor) - Number(x.s.anchor) || x.i - y.i)
    .map((x) => x.s);
  const used = new Set(anchors.map((a) => a.id));
  const centroid: Pt | null = anchors.length
    ? { lat: anchors.reduce((a, b) => a + b.lat, 0) / anchors.length, lng: anchors.reduce((a, b) => a + b.lng, 0) / anchors.length }
    : null;
  const d = (a: Pt, b: Pt) => haversineM(a.lat, a.lng, b.lat, b.lng);
  ordered.forEach((slot, i) => {
    if (slot.stop) return;
    const prev = [...ordered.slice(0, i)].reverse().find((s) => s.stop)?.stop ?? null;
    const next = ordered.slice(i + 1).find((s) => s.anchor)?.stop ?? null;
    const cost = (x: AreaPlace) => {
      const detour = prev && next ? d(prev, x) + d(x, next) - d(prev, next) : prev ? d(prev, x) : next ? d(x, next) : centroid ? d(centroid, x) : x.distM;
      return detour - (x.hot ? opts.hotWeight : 0) + (isChain(x.name) ? 300 : 0);
    };
    const best = (pool[slot.tab] ?? []).filter((x) => !used.has(x.id)).sort((a, b) => cost(a) - cost(b) || a.id.localeCompare(b.id))[0];
    if (!best) return;
    used.add(best.id);
    slot.stop = { id: best.id, name: best.name, lat: best.lat, lng: best.lng, url: best.url, tab: best.tab, sub: best.sub };
  });
  return ordered.map((s) => s.stop).filter((s): s is RouteStop => !!s);
}

/* ---------- 번화가 cleanup (checklist V3-3) ---------- */

const KIOSK = /편의점|패스트푸드|김밥|토스트|도시락|약국|꽃집|화원|떡,한과|제과,베이커리 > (파리바게뜨|뚜레쥬르)/;

/** In the station building: very close, underground or named after the station's concourse, and a kiosk-type shop. */
/** Kiosk-type shops inside a station are not where people meet. */
export function isStationKiosk(p: { name: string; path: string; lat: number; lng: number; addr?: string }, station: { lat: number; lng: number }, stationName: string): boolean {
  if (/상가,아케이드|지하상가|쇼핑몰|백화점/.test(p.path)) return false;
  if (!KIOSK.test(p.path)) return false;
  const close = distanceM(station, p) <= 150;
  const inside = /지하|역사|대합실|B1/.test(p.addr ?? "") || p.name.includes(`${stationName}역 `) || /역사점|역내점|역구내/.test(p.name);
  return close && inside;
}

