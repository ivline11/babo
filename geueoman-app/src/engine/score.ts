import { CONFIG, CROWD_LABEL } from "./config";
import { dijkstra, nearestStations, resolveStationName, type Graph } from "./graph";
import type { Clock, CrowdInfo, CrowdLevel, Hotspot, Query, ResolvedOrigin, Scored, Station } from "./types";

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
};

export class EngineError extends Error {
  constructor(
    public code: "unknown_station" | "gps_unavailable" | "no_origins",
    message: string,
  ) {
    super(message);
  }
}

export function resolveOrigins(ctx: EngineContext, q: Query): ResolvedOrigin[] {
  if (!q.origins.length) throw new EngineError("no_origins", "출발역을 입력해 주세요");
  return q.origins.map((o) => {
    if (o.kind === "station") {
      const st = resolveStationName(ctx.graph, o.station);
      if (!st) throw new EngineError("unknown_station", `'${o.station}' 역을 찾을 수 없어요`);
      return { label: st, sources: [{ station: st, cost: 0 }], source: "graph" as const };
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

/** 0..sizeBonusMax minutes: 80 places → 0, 160 → 1, 320 → 2, 640+ → 3. */
export function sizeBonus(h: Hotspot): number {
  if (!h.placeCount || h.placeCount <= CONFIG.sizeBase) return 0;
  return Math.min(CONFIG.sizeBonusMax, Math.log2(h.placeCount / CONFIG.sizeBase));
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

function fitScore(h: Hotspot, q: Query, crowd?: CrowdInfo): { fit: number; vibeMatch: boolean } {
  const F = CONFIG.fit;
  const vibeMatch = q.vibe === "any" || h.vibes.includes(q.vibe);
  const vibe = q.vibe === "any" ? F.vibeAny : vibeMatch ? F.vibeMatch : 0;
  const age = q.age ? ageFit(h, q.age, crowd).value * F.ageMax : F.ageUnknown;
  const lvl = budgetLevel(q.budget);
  // No budget → small neutral credit. Budget chosen → up to 6 min for the matching band, −2 per band off.
  const price = lvl === null ? F.priceMax : Math.max(0, F.budgetMatch - F.budgetStep * Math.abs(h.priceLevel - lvl));
  return { fit: vibe + age + price + sizeBonus(h), vibeMatch };
}

/** Score every hotspot (lower = better), applying hard filters with graceful relaxation. */
export function scoreAll(ctx: EngineContext, query: Query): Scored[] {
  // Teens: "술" is never a valid vibe (UI disables it too).
  const q: Query = query.age === "10" && query.vibe === "drink" ? { ...query, vibe: "any" } : query;
  const origins = resolveOrigins(ctx, q);
  const tables = origins.map((o) => dijkstra(ctx.graph, o.sources));
  const W = CONFIG.weights;
  const top = new Set(ctx.weeklyTop.slice(0, CONFIG.noveltyTopN));
  const exclude = new Set(q.exclude ?? []);

  const rows: Scored[] = [];
  const at = ctx.target ?? ctx.clock;
  for (const h of ctx.hotspots) {
    if (exclude.has(h.id)) continue;
    if (q.age === "10" && isDrinkingArea(h)) continue; // filter, not a score: never relaxed
    const travel = origins.map((o, i) => {
      let best = Infinity;
      let station = h.stations[0];
      for (const s of h.stations) {
        const d = tables[i].get(s) ?? Infinity;
        if (d < best) [best, station] = [d, s];
      }
      return { originLabel: o.label, station, minutes: Math.round(best), source: o.source };
    });
    const mins = travel.map((t) => t.minutes);
    if (mins.some((m) => !Number.isFinite(m))) continue; // unreachable by rail
    const worst = Math.max(...mins);
    const mean = mins.reduce((a, b) => a + b, 0) / mins.length;
    const spread = stddev(mins);
    const crowd = crowdFor(ctx, h, q);
    const { fit, vibeMatch } = fitScore(h, q, crowd);
    const novelty = top.size && !top.has(h.id) ? CONFIG.noveltyBonus : 0;
    const crowdPenalty = crowd.level ? CONFIG.crowdPenalty[crowd.level] : CONFIG.crowdUnknownPenalty;
    const time = timePenalty(h, at);
    const rain = ctx.rainy && isOutdoorOnly(h) ? CONFIG.rainOutdoor : 0;
    const teenLate = q.age === "10" && at.hour >= CONFIG.teenLateHour && h.vibes.includes("drink") ? 5 : 0;
    const liveAgeShare = q.age ? ageFit(h, q.age, crowd).liveShare : undefined;
    const score = W.worst * worst + W.spread * spread + W.mean * mean + crowdPenalty - fit - novelty + time.penalty + teenLate + rain;
    rows.push({ hotspot: h, travel, worst, spread, mean, fit, novelty, crowd, crowdPenalty, score, vibeMatch, timePenalty: time.penalty, closed: time.closed, liveAgeShare });
  }

  const passes = (r: Scored, opts: { vibe: boolean; budget: boolean; cap: boolean }) =>
    (!opts.vibe || r.vibeMatch) &&
    // Budget chosen → keep places within one price band of it (relaxed below if fewer than 3 remain).
    (!opts.budget || budgetLevel(q.budget) === null || Math.abs(r.hotspot.priceLevel - budgetLevel(q.budget)!) <= 1) &&
    (!opts.cap || r.worst <= CONFIG.maxTravelMin);

  // Relax filters in order (cap → budget → vibe) until at least 3 remain.
  const tries = [
    { vibe: true, budget: true, cap: true },
    { vibe: true, budget: true, cap: false },
    { vibe: true, budget: false, cap: false },
    { vibe: false, budget: false, cap: false },
  ];
  let eligible: Scored[] = rows;
  for (const t of tries) {
    eligible = rows.filter((r) => passes(r, t));
    if (eligible.length >= 3) break;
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
      if (picks.some((p) => p.hotspot.stations[0] === r.hotspot.stations[0])) return;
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

function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const inter = b.filter((x) => A.has(x)).length;
  return inter / (A.size + b.length - inter || 1);
}
