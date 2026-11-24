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
  shownMinutes,
  type EngineContext,
  type Query,
  type EventItem,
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

/**
 * Two phases (checklist R9). "fast": graph + this week's novelty + events, no live crowd or weather, so the first
 * result shows in well under a second. "full": the same plus live crowd (top 10, "now" only) and the forecast.
 * Every network step runs in parallel and has its own time cap.
 */
export async function recommendService(q: Query, phase: "fast" | "full" = "full"): Promise<RecommendResult & { phase: "fast" | "full" }> {
  const clock = kstClock();
  const target: Target = resolveTarget(q.when, q.at, clock, HOLIDAYS);
  const [top, events, slots] = await Promise.all([weeklyTop(), eventsOn(target.date), sponsoredSlots(clock.date)]);
  const ctx: EngineContext = { graph: getGraph(), hotspots, stations, clock, target, weeklyTop: top };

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
  const recommendations = withLastTrains(finalize(ranked, q, eventCounts), q, target);
  const homes = withLastTrains(originPicks(scoreCtx, q, recommendations, eventCounts), q, target);
  return {
    phase,
    recommendations,
    originPicks: homes,
    more: withLastTrains(morePicks(ranked, q, [...recommendations, ...homes], eventCounts), q, target),
    sponsored: sponsoredCard(slots, ranked, [...recommendations, ...homes]),
    queryId: encodeQuery(toStoredQuery(q)),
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

/** Events active on `date` (capped at 800 ms; empty when unknown). */
async function eventsOn(date: string): Promise<EventItem[]> {
  return Promise.race([listEvents(date).catch(() => [] as EventItem[]), new Promise<EventItem[]>((r) => setTimeout(() => r([]), 800))]);
}

/** Events near each hotspot (needs coordinates; empty when unknown). */
function countEvents(events: EventItem[], ids: string[], date: string): Record<string, number> {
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
    return { ...rec, reasons: [`가장 먼 사람도 약 ${shownMinutes(row.worst)}분`], tags: [], sponsored: { id: slot.id, label: "광고", hotspotId: row.hotspot.id } };
  }
  return null;
}
