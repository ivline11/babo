/**
 * Content-axis routes (checklist V6-2/3/4): food + one thing to do + café, offered as many short rows
 * ("놀거리 동선 · 식사 → 방탈출 → 카페"). Pure and deterministic: the "moderately random" order comes from a seed.
 *
 * - Picks from the main screen ("indoor.escape", "indoor.karaoke") each get their own route, plus one with all of
 *   them together; then one route per other content group the area actually has.
 * - Age: 10대 never get drinks; each age moves its groups up (V6-3).
 * - Time: in the evening, day-only places (공방, 전시, 시장, 공원 …) are left out and the activity tends to come first.
 * - Budget: an internal price guess per chip pushes places far above the budget back (never shown).
 * - A shop is used in one route only, so rows don't all point at the same 고깃집.
 */
import { haversineM } from "./graph";
import { isChain, planAround, TAB_BY_ID, type AreaPlace, type AreaTabId, type RouteStop } from "./area";
import { rng } from "./recommend";
import type { AgeGroup, Budget, Companion, VibeQuery } from "./types";
export { CONTENT_COUNT_CHIPS } from "./content";

/** Content groups a route can be about (the middle stop). Order = default order of the rows. */
export const CONTENT_GROUPS: { id: string; label: string; tab: AreaTabId; subs: string[] }[] = [
  { id: "shop", label: "쇼핑", tab: "shop", subs: ["dept", "mall", "underground", "select", "popup", "props", "vintage", "books", "gacha", "goods"] },
  { id: "culture", label: "문화", tab: "culture", subs: ["cinema", "exhibit", "gallery", "stage", "aquarium"] },
  { id: "exp", label: "체험", tab: "exp", subs: ["photo", "craft", "spa", "fortune", "animal", "hanbok"] },
  { id: "play", label: "놀거리", tab: "indoor", subs: ["karaoke", "escape", "board", "arcade", "claw", "comic", "ps", "vr"] },
  { id: "outdoor", label: "야외", tab: "outdoor", subs: ["park", "walk", "sight", "market", "view"] },
  { id: "drink", label: "술", tab: "drink", subs: ["wine", "izakaya", "whisky", "craft", "pocha", "trad", "hof", "pub", "lp", "rooftop"] },
  { id: "sport", label: "운동", tab: "sport", subs: ["climbing", "bowling", "pingpong", "screenball", "screengolf", "billiards", "skate"] },
];
const GROUP_BY_TAB = new Map(CONTENT_GROUPS.map((g) => [g.tab, g]));

/** Places that close by evening: not offered in an evening route (V6-3). */
const DAY_ONLY = new Set(["exp.craft", "exp.hanbok", "culture.gallery", "culture.exhibit", "outdoor.market", "outdoor.park", "outdoor.sight", "shop.popup"]);

/** Groups each age moves up, and chips they like first (V6-3). */
const AGE_GROUPS: Record<AgeGroup, string[]> = {
  "10": ["play", "shop", "exp"],
  "20": ["play", "drink", "shop"],
  "30": ["culture", "exp", "drink"],
  "40+": ["culture", "outdoor"],
};
const AGE_SUBS: Record<AgeGroup, string[]> = {
  "10": ["karaoke", "board", "photo", "gacha", "snack", "pizza", "katsu", "claw"],
  "20": ["escape", "izakaya", "pocha", "popup", "photo", "board"],
  "30": ["wine", "craft", "gallery", "stage"],
  "40+": ["korean", "trad", "gallery", "walk", "park"],
};
/** 누구랑 (2026-11-27): groups each kind of company looks for first. */
const COMPANION_GROUPS: Record<Companion, string[]> = {
  couple: ["culture", "exp", "shop"],
  family: ["outdoor", "culture", "exp"],
  work: ["drink", "play"],
  friends: ["play", "shop"],
};
/** Which group the main screen's vibe means. */
export const VIBE_GROUP: Partial<Record<VibeQuery, string>> = { play: "play", drink: "drink", shop: "shop", culture: "culture", exp: "exp", sport: "sport", walk: "outdoor", date: "culture" };

/** Rough per-person price level of a chip (1 cheap … 3 pricey). Used to fit the budget, never shown (V6-4). */
const PRICE: Record<string, 1 | 3> = {
  "food.snack": 1, "food.soup": 1, "food.pizza": 1, "food.katsu": 1, "food.chicken": 1,
  "food.sushi": 3, "food.buffet": 3, "food.seafood": 3, "drink.wine": 3, "drink.whisky": 3, "drink.rooftop": 3,
  "exp.spa": 1, "exp.massage": 3, "sport.screengolf": 3, "shop.dept": 3,
};
const priceOf = (p: { tab: AreaTabId; sub: string | null }) => PRICE[`${p.tab}.${p.sub}`] ?? 2;
/** Budget band → the price level that fits (1: 2~5만, …). */
const BUDGET_LEVEL: Record<Exclude<Budget, "any">, number> = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 3 };

export type ContentRoute = {
  key: string;
  /** "놀거리 동선". */
  title: string;
  /** What each stop is, in order: ["식사", "방탈출", "카페"]. No names, no prices. */
  flow: string[];
  stops: RouteStop[];
  /** From a pick on the main screen. */
  picked?: boolean;
};

export type ContentRouteOpts = {
  vibe: VibeQuery;
  /** 누구랑: which groups come first; 가족 never gets drink rows. */
  companion?: Companion;
  /** "tab.sub" chip keys chosen on the main screen. */
  picks?: string[];
  age?: AgeGroup;
  evening?: boolean;
  budget?: Budget;
  /** Same area + date → same rows; another day → a slightly different order. */
  seed: number;
  /** The area's 번화가 centre: first stops are chosen around it (else by distance from the station). */
  center?: Pt;
  limit?: number;
};

type Pool = Partial<Record<AreaTabId, AreaPlace[]>>;
type Pt = { lat: number; lng: number };
const d = (a: Pt, b: Pt) => haversineM(a.lat, a.lng, b.lat, b.lng);

const subLabel = (tab: AreaTabId, sub: string | null) => TAB_BY_ID.get(tab)?.subs.find((s) => s.id === sub)?.label ?? null;
/** "스크린야구" not "스크린야구·골프"; "공방" not "공방·클래스". */
const short = (label: string) => label.split("·")[0];

const toStop = (p: AreaPlace): RouteStop => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, url: p.url, tab: p.tab, sub: p.sub });

/** Stable 32-bit hash of a string (route seeds). */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function contentRoutes(pool: Pool, o: ContentRouteOpts): ContentRoute[] {
  const limit = o.limit ?? 10;
  const teen = o.age === "10" || o.companion === "family";
  const level = o.budget && o.budget !== "any" ? BUDGET_LEVEL[o.budget] : null;
  const used = new Set<string>();
  const ageSubs = new Set(o.age ? AGE_SUBS[o.age] : []);
  const allowed = (tab: AreaTabId, sub: string | null) => !(teen && tab === "drink") && !(o.evening && DAY_ONLY.has(`${tab}.${sub}`));

  /** Best place of a kind: 🔥 first, the age's chips, the budget, then near; chains last. */
  // 40대+: shorter walks between stops (V6-3) — each metre counts more against a 🔥 or a favourite kind.
  const walkW = o.age === "40+" ? 1.6 : 1;
  // The first stop of a route is placed by the 번화가 centre, not the station (owner 2026-11-27: "신촌이면 역 앞 말고
  // 신촌 번화가"); later stops by the stop before them.
  const score = (p: AreaPlace, near: Pt | null) =>
    walkW * (near ? d(near, p) : o.center ? d(o.center, p) : p.distM) -
    (p.hot ? 400 : 0) -
    (p.sub && ageSubs.has(p.sub) ? 250 : 0) +
    (level != null ? Math.max(0, priceOf(p) - level) * 500 : 0) +
    (isChain(p.name) ? 600 : 0);
  const pickRand = rng(o.seed ^ 0x5bd1e995);
  const pick = (tab: AreaTabId, near: Pt | null, filter: (p: AreaPlace) => boolean = () => true, reuse = false): AreaPlace | null => {
    const list = (pool[tab] ?? []).filter((p) => filter(p) && allowed(p.tab, p.sub));
    const fresh = list.filter((p) => !used.has(p.id));
    const from = fresh.length || !reuse ? fresh : list;
    const sorted = [...from].sort((a, b) => score(a, near) - score(b, near) || a.id.localeCompare(b.id));
    if (near || sorted.length < 2) return sorted[0] ?? null;
    // A first stop: one of the best few around the centre (weights 4:3:2:1), so the rows don't all start at the same
    // corner; same area + day → same pick.
    const top = sorted.slice(0, 4);
    const w = top.map((_, i) => 4 - i);
    let r = pickRand() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < top.length; i++) if ((r -= w[i]) < 0) return top[i];
    return top[0];
  };

  const foodPick = o.picks?.find((k) => k.startsWith("food."))?.slice(5) ?? null;
  const cafePick = o.picks?.find((k) => k.startsWith("cafe."))?.slice(5) ?? null;
  const rand = rng(o.seed);

  /** Food and café around the activity, in a moderately random order (V6-2: not always 식사 → X → 카페). */
  function build(key: string, title: string, middle: AreaPlace[], picked: boolean): ContentRoute | null {
    if (!middle.length) return null;
    const anchor = middle[0];
    const food = pick("food", anchor, (p) => !foodPick || p.sub === foodPick, true);
    const cafe = pick("cafe", anchor, (p) => !cafePick || p.sub === cafePick, true);
    if (!food && !cafe) return null;
    const label = (p: AreaPlace) =>
      p.tab === "food" ? (foodPick ? short(subLabel("food", foodPick) ?? "식사") : "식사") : p.tab === "cafe" ? (cafePick ? short(subLabel("cafe", cafePick) ?? "카페") : "카페") : short(subLabel(p.tab, p.sub) ?? TAB_BY_ID.get(p.tab)!.label);
    let order: AreaPlace[];
    if (anchor.tab === "drink") {
      // Drinks: eat first, then the bar; a second round is a 노래방 or another bar (2차).
      const second = middle[1] ?? pick("indoor", anchor, (p) => p.sub === "karaoke") ?? pick("drink", anchor, (p) => p.sub !== anchor.sub);
      order = [food, anchor, second].filter((x): x is AreaPlace => !!x);
    } else {
      // Not always 식사 first (owner 2026-11-26: "적당히 섞어줘"). Day: about 40 % start with food, the rest with the
      // activity or a café; evening: the activity first most often, café never last-but-dinner-after.
      const shapes: [number, (m: AreaPlace[]) => (AreaPlace | null)[]][] = o.evening
        ? [
            [0.35, (m) => [...m, food, cafe]],
            [0.25, (m) => [food, ...m, cafe]],
            [0.2, (m) => [cafe, ...m, food]],
            [0.2, (m) => [...m, cafe, food]],
          ]
        : [
            [0.25, (m) => [food, ...m, cafe]],
            [0.15, (m) => [food, cafe, ...m]],
            [0.25, (m) => [...m, food, cafe]],
            [0.2, (m) => [cafe, ...m, food]],
            [0.15, (m) => [...m, cafe, food]],
          ];
      let r = rand();
      let i = 0;
      while (i < shapes.length - 1 && r >= shapes[i][0]) r -= shapes[i++][0];
      order = shapes[i][1](middle).filter((x): x is AreaPlace => !!x);
    }
    if (order.length < 2) return null;
    for (const p of order) used.add(p.id);
    return { key, title, flow: order.map(label), stops: order.map(toStop), ...(picked ? { picked: true } : {}) };
  }

  const out: ContentRoute[] = [];
  const seenFlow = new Set<string>();
  const push = (r: ContentRoute | null) => {
    if (!r) return;
    const f = r.flow.join(">");
    if (seenFlow.has(f) && !r.picked) return;
    seenFlow.add(f);
    out.push(r);
  };

  // 1. Each pick on its own, then all of them in one route (V6-2: 방탈출 · 노래방 · 방탈출 + 노래방).
  const contentPicks = (o.picks ?? [])
    .map((k) => {
      const [tab, sub] = k.split(".") as [AreaTabId, string];
      return { tab, sub, group: GROUP_BY_TAB.get(tab) };
    })
    .filter((x) => x.group && allowed(x.tab, x.sub));
  const pickedPlaces: AreaPlace[] = [];
  for (const c of contentPicks) {
    const p = pick(c.tab, null, (x) => x.sub === c.sub);
    if (!p) continue;
    pickedPlaces.push(p);
    push(build(`pick:${c.tab}.${c.sub}`, `${c.group!.label} 동선`, [p], true));
  }
  if (pickedPlaces.length >= 2) {
    // The second activity near the first one, from places not used yet.
    const [first, ...rest] = pickedPlaces;
    const near = rest.map((r) => pick(r.tab, first, (x) => x.sub === r.sub) ?? r);
    const groups = [...new Set([first, ...near].map((p) => GROUP_BY_TAB.get(p.tab)!.label))];
    push(build(`pick:all`, `${groups.join("·")} 동선`, [first, ...near].slice(0, 3), true));
  }

  // 2. One route per content group the area has: the vibe's group, then the age's, then the rest (V6-3).
  const order = [...CONTENT_GROUPS].sort((a, b) => rank(a.id) - rank(b.id));
  function rank(id: string) {
    if (VIBE_GROUP[o.vibe] === id) return 0;
    const ci = o.companion ? COMPANION_GROUPS[o.companion].indexOf(id) : -1;
    if (ci >= 0) return 0.1 + ci * 0.1;
    const ai = o.age ? AGE_GROUPS[o.age].indexOf(id) : -1;
    if (ai >= 0) return 1 + ai;
    return 10 + CONTENT_GROUPS.findIndex((g) => g.id === id);
  }
  // The chosen group gets two rows (two different kinds) when the area has them.
  for (const g of order) {
    if (teen && g.id === "drink") continue;
    const twice = VIBE_GROUP[o.vibe] === g.id && !contentPicks.length;
    const tried = new Set(contentPicks.filter((c) => c.tab === g.tab).map((c) => c.sub));
    for (let n = 0; n < (twice ? 2 : 1); n++) {
      // Kinds this area has, age's favourites first, then by how common they are here.
      const counts = new Map<string, number>();
      for (const p of pool[g.tab] ?? []) if (p.sub && !tried.has(p.sub) && allowed(g.tab, p.sub) && !used.has(p.id)) counts.set(p.sub, (counts.get(p.sub) ?? 0) + 1);
      const sub = [...counts.keys()].sort((a, b) => Number(ageSubs.has(b)) - Number(ageSubs.has(a)) || counts.get(b)! - counts.get(a)! || g.subs.indexOf(a) - g.subs.indexOf(b))[0];
      if (!sub) break;
      tried.add(sub);
      const p = pick(g.tab, null, (x) => x.sub === sub);
      if (p) push(build(`group:${g.id}.${sub}`, `${g.label} 동선`, [p], false));
    }
  }

  // 3. 핫플 동선: 🔥 food, café and activity, when the area has them.
  const hotMiddle = CONTENT_GROUPS.map((g) => pick(g.tab, null, (p) => p.hot)).filter((p): p is AreaPlace => !!p)[0];
  if (hotMiddle) {
    const r = build("hot", "핫플 동선", [hotMiddle], false);
    if (r) push(r);
  }

  // Picked rows first, then in the order built.
  return out.slice(0, limit);
}

/** "식사", "카페", "행사", else the chip ("방탈출"). */
export function stopLabel(s: { tab: AreaTabId; sub: string | null; event?: boolean }): string {
  if (s.event) return "행사";
  if (s.tab === "food") return "식사";
  if (s.tab === "cafe") return "카페";
  return short(subLabel(s.tab, s.sub) ?? TAB_BY_ID.get(s.tab)?.label ?? "");
}

/**
 * V6-5: routes built around the places the group pinned, in the same row format: the pinned places stay, food and
 * café are filled on the way, and each content group the area has adds its own row ("📌 고깃집 + 노래방 + 카페").
 */
export function contentRoutesAround(anchors: RouteStop[], pool: Pool, o: Omit<ContentRouteOpts, "picks" | "seed">): ContentRoute[] {
  if (!anchors.length) return [];
  const teen = o.age === "10";
  const keep = (p: AreaPlace) => !(teen && p.tab === "drink") && !(o.evening && DAY_ONLY.has(`${p.tab}.${p.sub}`));
  const clean: Pool = Object.fromEntries(Object.entries(pool).map(([t, l]) => [t, (l ?? []).filter(keep)]));
  const have = new Set(anchors.map((a) => a.tab));
  const vibeGroup = VIBE_GROUP[o.vibe];
  const groups = CONTENT_GROUPS.filter((g) => !(teen && g.id === "drink")).sort(
    (a, b) => Number(b.id === vibeGroup) - Number(a.id === vibeGroup) || (o.age ? idx(AGE_GROUPS[o.age], a.id) - idx(AGE_GROUPS[o.age], b.id) : 0),
  );
  const out: ContentRoute[] = [];
  const seen = new Set<string>();
  const add = (key: string, title: string, template: AreaTabId[]) => {
    const stops = planAround(anchors, template, clean, { hotWeight: 150 });
    const id = stops.map((s) => s.id).join(",");
    if (stops.length <= anchors.length || seen.has(id)) return;
    seen.add(id);
    out.push({ key, title, flow: stops.map(stopLabel), stops });
  };
  // Just food and café around what they picked, then one row per thing to add.
  add("near", "가까운 곳으로", ["food", "cafe"]);
  for (const g of groups) if (!have.has(g.tab)) add(`group:${g.id}`, `${g.label} 더하기`, ["food", g.tab, "cafe"]);
  return out.slice(0, o.limit ?? 10);
}

const idx = (list: string[], id: string) => {
  const i = list.indexOf(id);
  return i < 0 ? 99 : i;
};

/** A main-screen pick ("indoor.escape") that names a real chip. */
export function isPick(k: string): boolean {
  const [tab, sub] = k.split(".");
  return !!TAB_BY_ID.get(tab as AreaTabId)?.subs.some((s) => s.id === sub);
}

/** Up to 4 valid picks from a comma list (URL param `k`). */
export function parsePicks(s: string | null | undefined): string[] {
  return [...new Set((s ?? "").split(",").map((x) => x.trim()).filter(isPick))].slice(0, 4);
}
