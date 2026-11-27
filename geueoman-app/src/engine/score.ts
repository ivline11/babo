import { CONTENT_COUNT_CHIPS, CONTENT_VIBES } from "./content";
import { CONFIG, CROWD_LABEL } from "./config";
import { dijkstra, haversineM, nearestStations, resolveStationName, type Graph } from "./graph";
import type { Clock, CrowdInfo, CrowdLevel, Hotspot, Query, ResolvedOrigin, Scored, Station, TravelLeg } from "./types";

export type EngineContext = {
  graph: Graph;
  hotspots: Hotspot[];
  stations: Station[]; // may be empty until coordinates are built (GPS origins then unavailable)
  clock: Clock;
  /** Meeting time (from resolveTarget). Defaults to `clock` (= now). */
  target?: Clock;
  /** Hotspot ids most recommended this week (for novelty). Empty = no data → no novelty bonus/tag. */
  weeklyTop: string[];
  /** Rain/snow forecast at the meeting time (기상청). */
  rainy?: boolean;
  /** Live crowd by hotspot id (only what was actually fetched). */
  liveCrowd?: Record<string, CrowdInfo>;
  /** Events active on the meeting day near each hotspot (counts). */
  eventCounts?: Record<string, number>;
};

export class EngineError extends Error {
  constructor(
    public code: "unknown_station" | "gps_unavailable" | "no_origins" | "different_cities",
    message: string,
  ) {
    super(message);
  }
}

/** Korean particle by the last syllable: 받침 → `withFinal` ("서면과", "강남은"), else `without` ("홍대와"). */
export function josa(word: string, withFinal: string, without: string): string {
  const c = word.trim().replace(/[^가-힣]+$/, "").slice(-1).charCodeAt(0);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return withFinal;
  return (c - 0xac00) % 28 ? withFinal : without;
}

export function resolveOrigins(ctx: EngineContext, q: Query): ResolvedOrigin[] {
  if (!q.origins.length) throw new EngineError("no_origins", "출발역을 입력해 주세요");
  return q.origins.map((o) => {
    if (o.kind === "station") {
      const st = resolveStationName(ctx.graph, o.station);
      if (!st) throw new EngineError("unknown_station", `'${o.station}' 역을 찾을 수 없어요`);
      return { label: st, sources: [{ station: st, cost: 0 }], source: "graph" as const };
    }
    if (o.kind === "near") {
      // Every stop must be a real station: an unknown name is refused, never carried into the signed query.
      const bad = o.stops.find((st) => !resolveStationName(ctx.graph, st.station));
      if (bad) throw new EngineError("unknown_station", `'${bad.station}' 역을 찾을 수 없어요`);
      const sources = o.stops.map((st) => ({ station: resolveStationName(ctx.graph, st.station)!, cost: st.walk }));
      return { label: `${sources[0].station} 근처`, sources, source: "graph" as const };
    }
    if (!ctx.stations.length) throw new EngineError("gps_unavailable", "현재 위치로 역을 찾을 수 없어요. 역 이름을 입력해 주세요");
    const near = nearestStations(ctx.stations, o.lat, o.lng);
    return {
      label: `${near[0].station} 근처`,
      sources: near.map((n) => ({ station: n.station, cost: n.cost })),
      source: "estimate" as const,
    };
  });
}

/** Estimated crowd from curated baseCrowd and the meeting time. Never labelled live. */
export function estimateCrowd(h: Hotspot, at: Clock): CrowdInfo {
  if (h.region !== "seoul") return { level: null, label: "혼잡 정보 없음", source: "none" };
  const weekend = at.weekday === 0 || at.weekday === 6 || !!at.holiday;
  let adj = 0;
  if (at.hour < 11) adj = -2;
  else if (at.hour >= 23) adj = -1;
  else if (!weekend && at.hour < 18) adj = -1;
  const level = Math.max(1, Math.min(4, h.baseCrowd + adj)) as CrowdLevel;
  return { level, label: CROWD_LABEL[level], source: "estimate" };
}

/**
 * Time fit (§7.2): penalise day-only places in the evening and on their rest day.
 * Holidays don't count as rest days (palaces open on public holidays and close the next weekday instead).
 */
export function timePenalty(h: Hotspot, at: Clock): { penalty: number; closed: boolean } {
  if (h.hours !== "day") return { penalty: 0, closed: false };
  const T = CONFIG.time;
  if (!at.holiday && h.restDays?.includes(at.weekday)) return { penalty: T.restDay, closed: true };
  const close = h.closeHour ?? T.defaultCloseHour;
  if (at.hour >= close) return { penalty: T.afterClose, closed: true };
  if (at.hour >= close - 1) return { penalty: T.lastHour, closed: false };
  return { penalty: 0, closed: false };
}

/** Budget band → the area price level it aims at (both 1..5 since stage 20). */
export function budgetLevel(b: Query["budget"]): 1 | 2 | 3 | 4 | 5 | null {
  return b === "any" ? null : b;
}

function crowdFor(ctx: EngineContext, h: Hotspot, q: Query): CrowdInfo {
  // Live data only describes "now"; for later times we fall back to the estimate.
  const live = q.when === "now" ? ctx.liveCrowd?.[h.id] : undefined;
  return live && live.level ? live : estimateCrowd(h, ctx.target ?? ctx.clock);
}

function stddev(xs: number[]): number {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
}

/** 0..sizeCap: log2(placeCount / 80) → 80 places 0, 160 → 1, 320 → 2, 640+ → 3. */
export function sizeBonus(h: Hotspot): number {
  if (!h.placeCount || h.placeCount <= CONFIG.sizeBase) return 0;
  return Math.min(CONFIG.dest.sizeCap, Math.log2(h.placeCount / CONFIG.sizeBase));
}

/** 0..1: how strongly a place suits the chosen age group. Live ratios (Seoul, now) beat curated/estimated bias. */
export function ageFit(h: Hotspot, age: NonNullable<Query["age"]>, crowd?: CrowdInfo): { value: number; liveShare?: number } {
  const share = crowd?.source === "live" ? crowd.ageRates?.[age] : undefined;
  if (share != null) {
    const b = CONFIG.ageBaseline[age];
    return { value: Math.max(0, Math.min(1, 0.5 + (share - b.mean) / (2 * b.spread))), liveShare: share };
  }
  return { value: h.ageBias[age] };
}

/** Places that are mostly outdoors (no cafes/restaurants to duck into). */
export function isOutdoorOnly(h: Hotspot): boolean {
  if (/한강공원|공원$|산$|숲$|유적/.test(h.name)) return true;
  return h.vibes.every((v) => v === "walk" || v === "date");
}

/** Drinking is the area's main character (for the teen filter). */
export function isDrinkingArea(h: Hotspot): boolean {
  return h.vibes[0] === "drink" || (h.vibes.includes("drink") && !h.vibes.some((v) => v === "cafe" || v === "culture" || v === "walk" || v === "shop"));
}

const EVERYDAY = ["food", "cafe", "drink", "walk", "culture", "shop"] as const;

/** Strength 0..1 of a vibe for a place: area percentile, or a fixed value for hand-tagged places without counts. */
export function strengthOf(h: Hotspot, vibe: Exclude<Query["vibe"], "any" | "play" | "sport" | "exp">): number {
  return h.vibeStrength?.[vibe] ?? (h.vibes.includes(vibe) ? 0.6 : 0);
}

/**
 * Destination score (checklist R4, points, higher = better): is this a place worth going to for this query?
 * Travel time is deliberately absent here; it only gates and nudges (see scoreAll).
 */
export function destScore(h: Hotspot, q: Query, crowd: CrowdInfo | undefined, events: number): { dest: number; vibeMatch: boolean } {
  const D = CONFIG.dest;
  const ev = effectiveQuery(q).vibe;
  // 놀거리·운동·체험 are scored by content counts (contentStrength); an area without counts counts as 아무거나.
  const v = ((CONTENT_VIBES as readonly string[]).includes(ev) ? "any" : ev) as Exclude<Query["vibe"], "play" | "sport" | "exp">;
  const tier = D.tier[h.destTier ?? (h.auto ? 3 : 2)];
  const size = D.size * sizeBonus(h);
  // V6-6: picked chips (방탈출 …) or 놀거리·운동·체험 rank areas by how much of it there is around the 번화가.
  const cs = contentStrength(h, q);
  const vibeMatch = cs != null ? cs >= CONFIG.contentMatch : v === "any" || h.vibes.includes(v);
  const vibe =
    cs != null
      ? D.vibe * cs
      : v === "any"
        ? D.variety * (EVERYDAY.filter((x) => strengthOf(h, x) >= 0.5).length / EVERYDAY.length)
        : vibeMatch
          ? D.vibe * strengthOf(h, v)
          : 0;
  const age = q.age ? ageFit(h, q.age, crowd).value * D.age : 0;
  const withWho = companionFit(h, q);
  const lvl = budgetLevel(q.budget);
  const price = lvl === null ? 0 : Math.max(0, D.budgetMatch - D.budgetStep * Math.abs(h.priceLevel - lvl));
  const event = Math.min(D.eventMax, D.event * events);
  const busy = crowd?.level === 4 ? D.busy : 0;
  return { dest: tier + size + vibe + age + price + event + withWho - busy, vibeMatch };
}

/**
 * 누구랑 (2026-11-27), points on top of the destination score: 연인 → how good a date spot the area is (6 × date
 * strength), 가족 → drinking streets back (−6) and walks/culture up, 동료·모임 → big areas with food and drink. 친구 = 0.
 */
export function companionFit(h: Hotspot, q: Query): number {
  switch (q.companion) {
    case "couple":
      return 6 * strengthOf(h, "date");
    case "family":
      return (isDrinkingArea(h) ? -6 : 0) + 2 * Math.max(strengthOf(h, "walk"), strengthOf(h, "culture"));
    case "work":
      return 2 * strengthOf(h, "food") + 2 * strengthOf(h, "drink");
    default:
      return 0;
  }
}

/**
 * The content counts a query is about (V6-6): its picked chips that are counted, else the 놀거리·운동·체험 group.
 * null = not a content query (술·카페 … keep the station-area strengths).
 */
export function contentKeys(q: Query): string[] | null {
  const picks = (q.picks ?? []).filter((k) => (CONTENT_COUNT_CHIPS as readonly string[]).includes(k));
  if (picks.length) return picks;
  if ((CONTENT_VIBES as readonly string[]).includes(q.vibe)) return [`group:${q.vibe}`];
  return null;
}

/** 0..1: mean percentile of the query's content keys; null when not a content query or the area has no counts. */
export function contentStrength(h: Hotspot, q: Query): number | null {
  const keys = contentKeys(q);
  if (!keys || !h.contentRank) return null;
  return keys.reduce((a, k) => a + (h.contentRank![k] ?? 0), 0) / keys.length;
}

type Opts = { vibe: boolean; budget: boolean; cap: boolean; gate: "strict" | "wide" | "off" };

/** Teens: "술" is never a valid vibe (UI disables it too). */
export function effectiveQuery(query: Query): Query {
  if (query.age === "10" && query.vibe === "drink") return { ...query, vibe: "any" };
  return query;
}

/**
 * Every reachable hotspot with travel, destination score and penalties, before any filter or gate
 * (score is still 0). Teen drinking areas and excluded ids are already dropped.
 */
export function scoreRows(ctx: EngineContext, query: Query): { origins: ResolvedOrigin[]; rows: Scored[] } {
  const q = effectiveQuery(query);
  const origins = resolveOrigins(ctx, q);
  const tables = origins.map((o) => dijkstra(ctx.graph, o.sources));
  // N3: separate subway networks (서울 · 부산 · 대구 · 광주 · 대전) never meet by train — say so instead of
  // returning nothing (between cities is KTX, which the app doesn't do).
  const apart = origins.findIndex((o, i) => i > 0 && !o.sources.some((s) => tables[0].has(s.station)));
  if (apart > 0) {
    const a = origins[0].label;
    const b = origins[apart].label;
    throw new EngineError("different_cities", `${a}${josa(a, "과", "와")} ${b}${josa(b, "은", "는")} 같이 찾을 수 없어요. 같은 지역을 골라주세요`);
  }
  const top = new Set(ctx.weeklyTop.slice(0, CONFIG.noveltyTopN));
  const exclude = new Set(q.exclude ?? []);

  const rows: Scored[] = [];
  const at = ctx.target ?? ctx.clock;
  for (const h of ctx.hotspots) {
    if (exclude.has(h.id)) continue;
    if (q.age === "10" && isDrinkingArea(h)) continue; // filter, not a score: never relaxed
    const travel: TravelLeg[] = origins.map((o, i) => {
      let best = Infinity;
      let station = h.stations[0];
      for (const s of h.stations) {
        const d = tables[i].get(s) ?? Infinity;
        if (d < best) [best, station] = [d, s];
      }
      const start = o.sources.reduce((a, b) => (b.cost < a.cost ? b : a));
      return { originLabel: o.label, station, minutes: Math.round(best), source: o.source, from: start.station, fromWalk: Math.round(start.cost) };
    });
    // Fairness and ranking compare rail time only (generated places sit at their station and have no walk-in).
    const mins = travel.map((t) => t.minutes);
    // V3-6: the walk from the station to the area's 번화가 is part of the time people see.
    if (h.walkIn)
      for (const t of travel) {
        if (t.minutes === 0) t.walkOnly = true;
        t.minutes += h.walkIn;
      }
    if (mins.some((m) => !Number.isFinite(m))) continue; // unreachable by rail
    const worst = Math.max(...mins);
    const range = worst - Math.min(...mins);
    const mean = mins.reduce((a, b) => a + b, 0) / mins.length;
    const crowd = crowdFor(ctx, h, q);
    const { dest, vibeMatch } = destScore(h, q, crowd, ctx.eventCounts?.[h.id] ?? 0);
    const novelty = top.size && !top.has(h.id) ? CONFIG.noveltyBonus : 0;
    const time = timePenalty(h, at);
    const rain = ctx.rainy && isOutdoorOnly(h) ? CONFIG.rainOutdoor : 0;
    const teenLate = q.age === "10" && at.hour >= CONFIG.teenLateHour && h.vibes.includes("drink") ? 5 : 0;
    const liveAgeShare = q.age ? ageFit(h, q.age, crowd).liveShare : undefined;
    const penalty = time.penalty + rain + teenLate;
    rows.push({ hotspot: h, travel, worst, range, spread: stddev(mins), mean, dest, fit: dest, novelty, crowd, penalty, score: 0, vibeMatch, timePenalty: time.penalty, closed: time.closed, liveAgeShare });
  }
  return { origins, rows };
}

/** Score every hotspot (lower = better), applying hard filters and the fairness gate with graceful relaxation. */
export function scoreAll(ctx: EngineContext, query: Query): Scored[] {
  const q = effectiveQuery(query);
  const { rows } = scoreRows(ctx, q);

  const lvl = budgetLevel(q.budget);
  const base = (r: Scored, o: Opts) =>
    (!o.vibe || r.vibeMatch) &&
    // Budget chosen → keep places within one price band of it.
    (!o.budget || lvl === null || Math.abs(r.hotspot.priceLevel - lvl) <= 1) &&
    (!o.cap || r.worst <= CONFIG.maxTravelMin);

  // Relax in order: gate strict → gate wide → no gate (cap kept) → no cap → budget → vibe, until 3 remain.
  const tries: Opts[] = [
    { vibe: true, budget: true, cap: true, gate: "strict" },
    { vibe: true, budget: true, cap: true, gate: "wide" },
    { vibe: true, budget: true, cap: true, gate: "off" },
    { vibe: true, budget: true, cap: false, gate: "off" },
    { vibe: true, budget: false, cap: false, gate: "off" },
    { vibe: false, budget: false, cap: false, gate: "off" },
  ];
  const G = CONFIG.gate;
  const T = CONFIG.travel;
  let eligible: Scored[] = [];
  let best = 0;
  for (const t of tries) {
    const pool = rows.filter((r) => base(r, t));
    if (!pool.length) continue;
    best = Math.min(...pool.map((r) => r.worst));
    const slack = t.gate === "strict" ? G.slack : G.wideSlack;
    const range = t.gate === "strict" ? G.range : G.wideRange;
    eligible = t.gate === "off" ? pool : pool.filter((r) => r.worst <= best + slack && r.range <= range);
    // Gate stages want a few more than 3 so diversify and the tier-1 rule have something to choose from.
    if (eligible.length >= (t.gate === "off" ? 3 : G.minPool)) break;
  }
  for (const r of eligible) {
    r.score = T.worst * (r.worst - best) + T.range * r.range + r.penalty - r.dest - r.novelty;
  }
  return eligible.sort((a, b) => a.score - b.score || a.hotspot.id.localeCompare(b.hotspot.id));
}

/** Greedy MMR-style pick: no shared main station, penalise same district / near-identical vibes. */
export function diversify(sorted: Scored[], n = 3): Scored[] {
  const D = CONFIG.diversify;
  const pool = sorted.slice(0, Math.max(D.pool, n));
  const picks: Scored[] = [];
  while (picks.length < n && pool.length) {
    let bestI = -1;
    let bestS = Infinity;
    pool.forEach((r, i) => {
      if (picks.some((p) => samePlace(p.hotspot, r.hotspot))) return;
      if (r.hotspot.auto && picks.filter((p) => p.hotspot.auto).length >= CONFIG.maxAutoPicks) return;
      let s = r.score;
      if (picks.some((p) => p.hotspot.district === r.hotspot.district)) s += D.sameDistrict;
      if (picks.some((p) => jaccard(p.hotspot.vibes, r.hotspot.vibes) >= 0.75)) s += D.similarVibes;
      if (s < bestS) [bestS, bestI] = [s, i];
    });
    if (bestI < 0) break;
    picks.push(pool.splice(bestI, 1)[0]);
  }
  return picks;
}

/** Same station, same name, or practically the same spot (two places both called "서울숲"). */
export function samePlace(a: Hotspot, b: Hotspot): boolean {
  if (a.stations[0] === b.stations[0] || a.label === b.label || (a.stripId && a.stripId === b.stripId)) return true;
  return a.lat != null && a.lng != null && b.lat != null && b.lng != null && haversineM(a.lat, a.lng, b.lat, b.lng) < 400;
}

function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const inter = b.filter((x) => A.has(x)).length;
  return inter / (A.size + b.length - inter || 1);
}
