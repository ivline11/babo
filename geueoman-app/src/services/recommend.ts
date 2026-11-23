import "server-only";
import {
  CONFIG,
  crowdCandidates,
  EngineError,
  finalize,
  nearestStations,
  scoreAll,
  shownMinutes,
  type EngineContext,
  type Query,
  type Recommendation,
} from "@/engine";
import { fetchCrowdMany } from "@/adapters/seoulCitydata";
import { forecastAt, type Weather } from "@/adapters/weather";
import { withLastTrains } from "./lastTrains";
import { HOLIDAYS } from "@/lib/holidays";
import { getGraph, hotspotById, hotspots, kstClock, stationByName, stations } from "@/lib/data";
import { db } from "@/lib/supabase";
import { encodeQuery, type StoredQuery } from "@/lib/schemas";
import { eventsNear, normalizeWhen, resolveTarget, type Target } from "@/engine";
import { listEvents } from "./events";

export type DartOption = { hotspotId: string; label: string; worst: number };
export type RecommendResult = {
  recommendations: Recommendation[];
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

/** GPS origins → nearest station name (raw coordinates are dropped here). */
export function toStoredQuery(q: Query): StoredQuery {
  const s = q.origins.map((o) => {
    if (o.kind === "station") return o.station;
    if (!stations.length) throw new EngineError("gps_unavailable", "현재 위치로 역을 찾을 수 없어요. 역 이름을 입력해 주세요");
    return nearestStations(stations, o.lat, o.lng, 1)[0].station;
  });
  return { s, w: q.when, ...(q.when === "custom" && q.at ? { t: q.at } : {}), v: q.vibe, b: q.budget, ...(q.age ? { a: q.age } : {}) };
}

export function fromStoredQuery(sq: StoredQuery): Query {
  return { origins: sq.s.map((station) => ({ kind: "station" as const, station })), when: normalizeWhen(sq.w), at: sq.t, vibe: sq.v, budget: sq.b, age: sq.a };
}

export async function recommendService(q: Query): Promise<RecommendResult> {
  const clock = kstClock();
  const target: Target = resolveTarget(q.when, q.at, clock, HOLIDAYS);
  const ctx: EngineContext = { graph: getGraph(), hotspots, stations, clock, target, weeklyTop: await weeklyTop() };

  // Pass 1: graph scoring only. Pass 2: inject live crowd (top candidates) and the forecast, then rescore.
  const first = scoreAll(ctx, q);
  let ranked = first;
  let crowdSource: "live" | "estimate" = "estimate";
  const ids = q.when === "now" ? crowdCandidates(first) : [];
  const top = first[0]?.hotspot;
  const [live, weather] = await Promise.all([
    fetchCrowdMany(ids.map((id) => ({ id, name: hotspotById.get(id)!.seoulCitydataName! }))),
    top?.lat != null && top.lng != null ? forecastAt({ lat: top.lat, lng: top.lng }, target, clock) : Promise.resolve(null),
  ]);
  if (Object.keys(live).length || weather?.rainy) {
    ranked = scoreAll({ ...ctx, liveCrowd: live, rainy: !!weather?.rainy }, q);
    if (Object.keys(live).length) crowdSource = "live";
  }
  const recommendations = withLastTrains(finalize(ranked, q, await eventCounts(ranked.slice(0, 15).map((r) => r.hotspot.id), target.date)), q, target);
  const stored = toStoredQuery(q);
  return {
    recommendations,
    sponsored: await sponsoredCard(ranked, recommendations, clock.date),
    queryId: encodeQuery(stored),
    dartPool: ranked.slice(0, CONFIG.dartTopN).map((r) => ({ hotspotId: r.hotspot.id, label: r.hotspot.label, worst: r.worst })),
    origins: recommendations[0]?.travel.map((t) => t.originLabel) ?? [],
    crowdSource,
    target,
    weather,
  };
}

/** Recompute the scored rows for specific hotspots (share pages, dart picks). Uses estimates only. */
export function scoreForHotspots(q: Query, ids: string[]) {
  const clock = kstClock();
  const ctx: EngineContext = { graph: getGraph(), hotspots, stations, clock, target: resolveTarget(q.when, q.at, clock, HOLIDAYS), weeklyTop: [] };
  const all = scoreAll({ ...ctx }, { ...q, exclude: [] });
  const byId = new Map(all.map((r) => [r.hotspot.id, r]));
  // scoreAll may have filtered some out (vibe/budget); fall back to an unfiltered vibe=any pass.
  const loose = ids.some((id) => !byId.has(id)) ? scoreAll(ctx, { ...q, vibe: "any", budget: "any" }) : [];
  for (const r of loose) if (!byId.has(r.hotspot.id)) byId.set(r.hotspot.id, r);
  return ids.map((id) => byId.get(id)).filter((r) => !!r);
}

/** Events active on `date` near each hotspot (needs coordinates; empty when unknown). */
async function eventCounts(ids: string[], date: string): Promise<Record<string, number>> {
  const events = await Promise.race([listEvents(date), new Promise<[]>((r) => setTimeout(() => r([]), 800))]);
  if (!events.length) return {};
  const out: Record<string, number> = {};
  for (const id of ids) {
    const h = hotspotById.get(id)!;
    const p = h.lat != null && h.lng != null ? { lat: h.lat, lng: h.lng } : stationByName.get(h.stations[0]);
    if (!p) continue;
    const n = eventsNear(events, p.lat, p.lng, date).length;
    if (n) out[id] = n;
  }
  return out;
}

/** Active sponsored hotspot that is reachable for this group (within the organic eligible set) and not already shown. */
async function sponsoredCard(ranked: ReturnType<typeof scoreAll>, organic: Recommendation[], date: string): Promise<Recommendation | null> {
  const client = db();
  if (!client) return null;
  const res = await Promise.race([
    client.from("sponsored_slots").select("id,hotspot_id").eq("active", true).lte("starts_on", date).gte("ends_on", date).not("hotspot_id", "is", null),
    new Promise<null>((r) => setTimeout(() => r(null), 600)),
  ]);
  if (!res || res.error || !res.data?.length) return null;
  const shown = new Set(organic.map((r) => r.hotspot.id));
  for (const slot of res.data as { id: string; hotspot_id: string }[]) {
    const row = ranked.find((r) => r.hotspot.id === slot.hotspot_id);
    if (!row || shown.has(row.hotspot.id)) continue;
    const [rec] = finalize([row], { origins: [], when: "now", vibe: "any", budget: "any" });
    return { ...rec, reasons: [`가장 먼 사람도 약 ${shownMinutes(row.worst)}분`], tags: [], sponsored: { id: slot.id, label: "광고", hotspotId: row.hotspot.id } };
  }
  return null;
}
