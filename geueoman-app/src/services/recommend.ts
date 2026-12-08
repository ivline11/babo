import "server-only";
import {
  CONFIG,
  crowdCandidates,
  EngineError,
  finalize,
  nearestStations,
  morePicks,
  originPicks,
  scoreAll,
  scoreRows,
  type EngineContext,
  type Query,
  type EventItem,
  type Recommendation, resolveStationName } from "@/engine";
import { fetchCrowdMany } from "@/adapters/seoulCitydata";
import { forecastAt, type Weather } from "@/adapters/weather";
import { withLastTrains } from "./lastTrains";
import { HOLIDAYS } from "@/lib/holidays";
import { areaBlurb } from "@/lib/blurbs";
import { areaById, candidates, getGraph, hotspotById, kstClock, stationByName, stations } from "@/lib/data";
import { db } from "@/lib/supabase";
import { encodeQuery, type StoredQuery } from "@/lib/schemas";
import { eventsNear, normalizeWhen, resolveTarget, type Target } from "@/engine";
import { listEvents } from "./events";
import { withBusTimes } from "./busTimes";

/** Bus check with a time cap: the full phase never waits more than this for ODsay. */
async function busCapped(ranked: ReturnType<typeof scoreAll>, ids: string[]) {
  return Promise.race([withBusTimes(ranked, ids).catch(() => ranked), new Promise<typeof ranked>((r) => setTimeout(() => r(ranked), 4500))]);
}
import { formatOrigin, fromEngineOrigin, parseOrigin, toEngineOrigin } from "@/lib/origin";

/**
 * V5-1: a point (GPS, a searched address) → token of the closest stations within a walk, nearest first
 * ("신촌+6/이대+11"). Only names and minutes leave this function.
 */
export function nearToken(lat: number, lng: number): string {
  const near = nearestStations(stations, lat, lng, CONFIG.near.stations);
  const keep = near.filter((n, i) => i === 0 || n.meters <= CONFIG.near.maxMeters);
  return formatOrigin(keep.map((n) => ({ station: n.station, walk: Math.round(n.cost) })));
}

export type DartOption = { hotspotId: string; label: string; blurb?: string };
export type RecommendResult = {
  recommendations: Recommendation[];
  /** "각자 출발점" cards under the main 3: meet at someone's own station (one person travels). */
  originPicks: Recommendation[];
  /** Spare candidates for "다른 데 보기" (client swaps a card without reloading). */
  more: Recommendation[];
  /** Separate, clearly labelled ad card. Never inserted into or reordering the organic 3. */
  sponsored: Recommendation | null;
  queryId: string;
  /** Top-10 ranked options for the client-side dart (engine.dartIndex). */
  dartPool: DartOption[];
  origins: string[];
  crowdSource: "live" | "estimate";
  /** Resolved meeting time (KST) for the header and plan/events date. */
  target: Target;
  /** Forecast at the meeting time near the top pick; null beyond the ~3-day range or on failure. */
  weather: Weather | null;
};

/** This week's most recommended (shared) places, for the novelty bonus. Empty when unknown. */
async function weeklyTop(): Promise<string[]> {
  const client = db();
  if (!client) return [];
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const res = await Promise.race([
    client.from("meet_edges").select("hotspot_id,count").gte("week", since),
    new Promise<null>((r) => setTimeout(() => r(null), 800)),
  ]);
  if (!res || res.error || !res.data) return [];
  const sum = new Map<string, number>();
  let total = 0;
  for (const r of res.data as { hotspot_id: string; count: number }[]) {
    sum.set(r.hotspot_id, (sum.get(r.hotspot_id) ?? 0) + r.count);
    total += r.count;
  }
  // Too few shares to say what is "usual" → no novelty at all (otherwise almost everything looks new).
  if (total < CONFIG.noveltyMinShares) return [];
  return [...sum.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/**
 * What a query keeps when it is signed, shared or stored: graph station names only (resolved, never the raw input),
 * and for a start near home/work/GPS just the closest station with the walk rounded up to 5 minutes. Several
 * stations with exact minutes would let someone triangulate where a person lives (security review 2026-11-26);
 * the exact stops stay in that person's own URL on their own phone.
 */
export function toStoredQuery(q: Query): StoredQuery {
  const g = getGraph();
  const coarse = (token: string) => {
    const stops = parseOrigin(token, (n) => resolveStationName(g, n));
    if (!stops) throw new EngineError("unknown_station", "출발역을 확인해 주세요");
    const first = stops[0];
    return formatOrigin([{ station: first.station, walk: first.walk > 0 ? Math.min(30, Math.ceil(first.walk / 5) * 5) : 0 }]);
  };
  const s = q.origins.map((o) => {
    if (o.kind !== "gps") return coarse(fromEngineOrigin(o)!);
    if (!stations.length) throw new EngineError("gps_unavailable", "현재 위치로 역을 찾을 수 없어요. 역 이름을 입력해 주세요");
    return coarse(nearToken(o.lat, o.lng));
  });
  return { s, w: q.when, ...(q.when === "custom" && q.at ? { t: q.at } : {}), v: q.vibe, b: q.budget, ...(q.age ? { a: q.age } : {}), ...(q.picks?.length ? { k: q.picks } : {}), ...(q.companion ? { c: q.companion } : {}) };
}

export function fromStoredQuery(sq: StoredQuery): Query {
  return { origins: sq.s.map((t) => toEngineOrigin(t)), when: normalizeWhen(sq.w), at: sq.t, vibe: sq.v, budget: sq.b, age: sq.a, ...(sq.k?.length ? { picks: sq.k } : {}), ...(sq.c ? { companion: sq.c } : {}) };
}

/**
 * Two phases (checklist R9). "fast": graph + this week's novelty + events, no live crowd or weather, so the first
 * result shows in well under a second. "full": the same plus live crowd (top 10, "now" only) and the forecast.
 * Every network step runs in parallel and has its own time cap.
 */
export async function recommendService(q: Query, phase: "fast" | "full" = "full"): Promise<RecommendResult & { phase: "fast" | "full" }> {
  const clock = kstClock();
  const target: Target = resolveTarget(q.when, q.at, clock, HOLIDAYS);
  const [top, events, slots] = await Promise.all([weeklyTop(), eventsOn(target.date), sponsoredSlots(clock.date)]);
  const ctx: EngineContext = { graph: getGraph(), hotspots: candidates, stations, clock, target, weeklyTop: top };

  // Pass 1 (pure) picks who is worth asking about; events near those places then count in the score.
  const first = scoreAll(ctx, q);
  const eventCounts = countEvents(events, first.slice(0, 40).map((r) => r.hotspot.id), target.date);
  let scoreCtx: EngineContext = { ...ctx, eventCounts };
  let ranked = scoreAll(scoreCtx, q);
  let crowdSource: "live" | "estimate" = "estimate";
  let weather: Weather | null = null;
  if (phase === "full") {
    const ids = q.when === "now" ? crowdCandidates(ranked) : [];
    const best = ranked[0]?.hotspot;
    const [live, w] = await Promise.all([
      fetchCrowdMany(ids.map((id) => ({ id, name: hotspotById.get(id)!.seoulCitydataName! }))),
      best?.lat != null && best.lng != null ? forecastAt({ lat: best.lat, lng: best.lng }, target, clock) : Promise.resolve(null),
    ]);
    weather = w;
    if (Object.keys(live).length || weather?.rainy) {
      scoreCtx = { ...ctx, eventCounts, liveCrowd: live, rainy: !!weather?.rainy };
      ranked = scoreAll(scoreCtx, q);
      if (Object.keys(live).length) crowdSource = "live";
    }
  }
  if (phase === "full") {
    // V5-2: bus-inclusive minutes for the three picks (same picks; only the minutes and reasons change).
    const ids = finalize(ranked, q, eventCounts).map((r) => r.hotspot.id);
    ranked = await busCapped(ranked, ids);
  }
  const recommendations = withLastTrains(finalize(ranked, q, eventCounts), q, target);
  const homes = withLastTrains(originPicks(scoreCtx, q, recommendations, eventCounts), q, target);
  const describe = (r: Recommendation): Recommendation => ({ ...r, blurb: areaBlurb(r.hotspot) });
  const sponsored = sponsoredCard(slots, ranked, [...recommendations, ...homes]);
  return {
    phase,
    recommendations: recommendations.map(describe),
    originPicks: homes.map(describe),
    more: withLastTrains(morePicks(ranked, q, [...recommendations, ...homes], eventCounts), q, target).map(describe),
    sponsored: sponsored && describe(sponsored),
    queryId: encodeQuery(toStoredQuery(q)),
    dartPool: ranked.slice(0, CONFIG.dartTopN).map((r) => ({ hotspotId: r.hotspot.id, label: r.hotspot.label, blurb: areaBlurb(r.hotspot) })),
    origins: recommendations[0]?.travel.map((t) => t.originLabel) ?? [],
    crowdSource,
    target,
    weather,
  };
}

/**
 * Travel and estimates for specific areas (share pages, dart picks, the area screen). No filters or fairness gate:
 * the place is already chosen. Works for station areas ("역-천안") too.
 */
export function scoreForHotspots(q: Query, ids: string[]) {
  const clock = kstClock();
  const areas = ids.map(areaById).filter((h) => !!h);
  const ctx: EngineContext = { graph: getGraph(), hotspots: areas, stations, clock, target: resolveTarget(q.when, q.at, clock, HOLIDAYS), weeklyTop: [] };
  const byId = new Map(scoreRows(ctx, { ...q, exclude: [] }).rows.map((r) => [r.hotspot.id, r]));
  return ids.map((id) => byId.get(id)).filter((r) => !!r);
}

/** Events active on `date` (capped at 800 ms; empty when unknown). */
async function eventsOn(date: string): Promise<EventItem[]> {
  return Promise.race([listEvents(date).catch(() => [] as EventItem[]), new Promise<EventItem[]>((r) => setTimeout(() => r([]), 800))]);
}

/** Events near each hotspot (needs coordinates; empty when unknown). */
function countEvents(events: EventItem[], ids: string[], date: string): Record<string, number> {
  if (!events.length) return {};
  const out: Record<string, number> = {};
  for (const id of ids) {
    const h = areaById(id);
    if (!h) continue;
    const p = h.lat != null && h.lng != null ? { lat: h.lat, lng: h.lng } : stationByName.get(h.stations[0]);
    if (!p) continue;
    const n = eventsNear(events, p.lat, p.lng, date).length;
    if (n) out[id] = n;
  }
  return out;
}

type Slot = { id: string; hotspot_id: string };

/** Active sponsored slots for today (capped at 600 ms). */
async function sponsoredSlots(date: string): Promise<Slot[]> {
  const client = db();
  if (!client) return [];
  const res = await Promise.race([
    client.from("sponsored_slots").select("id,hotspot_id").eq("active", true).lte("starts_on", date).gte("ends_on", date).not("hotspot_id", "is", null),
    new Promise<null>((r) => setTimeout(() => r(null), 600)),
  ]);
  return res && !res.error && res.data ? (res.data as Slot[]) : [];
}

/** Sponsored hotspot that is reachable for this group (within the organic eligible set) and not already shown. */
function sponsoredCard(slots: Slot[], ranked: ReturnType<typeof scoreAll>, organic: Recommendation[]): Recommendation | null {
  const shown = new Set(organic.map((r) => r.hotspot.id));
  for (const slot of slots) {
    const row = ranked.find((r) => r.hotspot.id === slot.hotspot_id);
    if (!row || shown.has(row.hotspot.id)) continue;
    const [rec] = finalize([row], { origins: [], when: "now", vibe: "any", budget: "any" });
    return { ...rec, reasons: [], tags: [], sponsored: { id: slot.id, label: "광고", hotspotId: row.hotspot.id } };
  }
  return null;
}
