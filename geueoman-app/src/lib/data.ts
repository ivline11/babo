import edges from "../../data/subway/edges.json";
import hotspotsJson from "../../data/hotspots.json";
import autoHotspotsJson from "../../data/hotspots.auto.json";
import profileJson from "../../data/station-profile.json";
import hoursJson from "../../data/hotspot-hours.json";
import priceJson from "../../data/station-price.json";
import tiersJson from "../../data/dest-tiers.json";
import districtsJson from "../../data/districts.json";
import contentCountsJson from "../../data/content-counts.json";
import { CONTENT_COUNT_CHIPS, CONTENT_GROUP_OF_TAB } from "@/engine/content";
import stripsJson from "../../data/strips.json";
import hubsJson from "../../data/hubs.json";
import { blendCurated } from "./commerceTags";
import { deriveTags, makeRanker, vibeStrength, type Profile } from "./stationTags";
import stationsJson from "../../data/subway/stations.json";
import { HOLIDAYS } from "./holidays";
import { buildGraph, CONFIG, haversineM, walkMinutes, type Graph, type Hotspot, type Station } from "@/engine";

let graph: Graph | null = null;

/** Curated places first; generated station-area candidates (roadmap §16) fill the rest of the network. */
export const curatedHotspots = hotspotsJson as unknown as Hotspot[];
const profiles = profileJson as Record<string, Profile>;
// Percentiles against the capital-area stations only: 부산·대구·광주·대전 (N3) are measured on the same scale, and
// adding them doesn't move any capital-area result.
const capitalNames = new Set((stationsJson as unknown as { name: string; city?: string }[]).filter((s) => !s.city).map((s) => s.name));
const rank = makeRanker(Object.entries(profiles).filter(([name]) => capitalNames.has(name)).map(([, p]) => p));
const tier1 = new Set(Object.keys((tiersJson as { tier1: Record<string, string> }).tier1));
const hours = hoursJson as Record<string, { restDays: number[]; closeHour: number | null }>;
const prices = (priceJson as { stations: Record<string, { priceLevel: number | null; ageBias: Hotspot["ageBias"] }> }).stations;
const isFlat = (b: Hotspot["ageBias"]) => new Set(Object.values(b)).size === 1;
/** Curated vibes are hand-picked: count them as at least this strong even if the station counts are low. */
const CURATED_MIN_STRENGTH = 0.6;

/**
 * 번화가 centre per curated area (checklist V3-1, data/districts.json from 상권정보 shop density): where the area's
 * shops actually cluster, which is often a few hundred metres from the station exit.
 */
const districts = districtsJson as Record<string, { lat: number; lng: number; radiusM: number; shops: number; fromStationM: number }>;
const enrich = (h: Hotspot & { tagSource?: string }, curated: boolean): Hotspot => {
  const p = profiles[h.stations[0]];
  const o = hours[h.id];
  const c = prices[h.stations[0]];
  // Price: curated 1..3 blended with the computed 1..5; generated places use the computed value (default 3).
  const priceLevel = curated ? blendCurated(h.priceLevel as 1 | 2 | 3, c?.priceLevel ?? null) : ((c?.priceLevel ?? 3) as Hotspot["priceLevel"]);
  // Tags from counts (R5 percentiles) for generated places and for landing defaults that were never hand-tagged.
  const fromCounts = p && (!curated || h.tagSource === "profile") ? deriveTags(p, rank) : null;
  const vibes = fromCounts?.vibes ?? h.vibes;
  const strength = p ? vibeStrength(p, rank) : undefined;
  const handTagged = curated && !fromCounts;
  const vs = strength
    ? Object.fromEntries(Object.entries(strength).map(([k, v]) => [k, handTagged && vibes.includes(k as never) ? Math.max(v, CURATED_MIN_STRENGTH) : v]))
    : handTagged
      ? Object.fromEntries(vibes.map((v) => [v, CURATED_MIN_STRENGTH]))
      : undefined;
  return {
    ...h,
    vibes,
    ...(fromCounts ? { baseCrowd: fromCounts.baseCrowd } : {}),
    priceLevel,
    destTier: !curated ? 3 : tier1.has(h.id) ? 1 : 2,
    // Age: generated places use the estimate; curated places keep a hand-made bias unless it is flat (all groups equal).
    ...(c && (!curated || isFlat(h.ageBias)) ? { ageBias: c.ageBias } : {}),
    ...(p ? { placeCount: p.food + p.cafe, profile: p } : {}),
    // V3-6: size from the 번화가 itself, and the walk from the station to it counts as travel.
    ...(districts[h.id] ? { placeCount: districts[h.id].shops } : {}),
    ...(districts[h.id] && districts[h.id].fromStationM > 150 ? { walkIn: Math.round(walkMinutes(districts[h.id].fromStationM)) } : {}),
    ...(vs ? { vibeStrength: vs } : {}),
    ...(o ? { restDays: o.restDays, closeHour: o.closeHour } : {}),
  };
};
const enrichedBase: Hotspot[] = [
  ...curatedHotspots.map((h) => enrich(h, true)),
  ...(autoHotspotsJson as unknown as Hotspot[]).map((h) => enrich(h, false)),
];

/**
 * V6-6: content counts within 1 km of each area (data/content-counts.json) → percentile among the areas that have
 * counts, per chip and per group ("group:play" = all 놀거리 chips). 0 when there is none.
 */
const contentCounts = contentCountsJson as Record<string, Record<string, number>>;
function contentRanks(): Map<string, Record<string, number>> {
  const ids = enrichedBase.map((h) => h.id).filter((id) => contentCounts[id]);
  const value = (id: string, key: string) => {
    const c = contentCounts[id];
    if (!key.startsWith("group:")) return c[key] ?? 0;
    const g = key.slice(6);
    return CONTENT_COUNT_CHIPS.filter((k) => CONTENT_GROUP_OF_TAB[k.split(".")[0]] === g).reduce((a, k) => a + (c[k] ?? 0), 0);
  };
  const keys = [...CONTENT_COUNT_CHIPS, ...new Set(Object.values(CONTENT_GROUP_OF_TAB))].map((k) => (k.includes(".") ? k : `group:${k}`));
  const out = new Map<string, Record<string, number>>(ids.map((id) => [id, {}]));
  for (const key of keys) {
    const vals = ids.map((id) => value(id, key)).sort((a, b) => a - b);
    for (const id of ids) {
      const x = value(id, key);
      // Share of areas with less of it (ties count half); none at all is always 0.
      const below = vals.filter((v) => v < x).length;
      const equal = vals.filter((v) => v === x).length;
      out.get(id)![key] = x === 0 ? 0 : Math.round(((below + equal / 2) / vals.length) * 1000) / 1000;
    }
  }
  return out;
}
const ranks = contentRanks();
const enriched: Hotspot[] = enrichedBase.map((h) =>
  contentCounts[h.id] ? { ...h, contentCounts: contentCounts[h.id], contentRank: ranks.get(h.id) } : h,
);

/**
 * V3-5: areas on the same 번화가 (data/strips.json) share their stations (travel uses the closest one) and a
 * curated member takes the strip's best tier; the strip id keeps two of them out of one result.
 */
const strips = stripsJson as { members: Record<string, string>; strips: Record<string, { members: string[]; stations: string[] }> };
const byIdTmp = new Map(enriched.map((h) => [h.id, h]));
export const hotspots: Hotspot[] = enriched.map((h) => {
  const sid = strips.members[h.id];
  if (!sid) return h;
  const s = strips.strips[sid];
  const stations = [...new Set([...h.stations, ...s.stations])];
  const best = Math.min(...s.members.map((m) => byIdTmp.get(m)?.destTier ?? 3).filter((t) => t < 3), 3) as 1 | 2 | 3;
  return { ...h, stations, stripId: sid, ...(!h.auto && best < (h.destTier ?? 3) ? { destTier: best } : {}) };
});
export const stations = stationsJson as unknown as Station[];
export const hotspotById = new Map(hotspots.map((h) => [h.id, h]));
export const stationByName = new Map(stations.map((s) => [s.name, s]));

const SEOUL_GU = new Set("종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구".split(" "));

export function districtOf(id: string): { lat: number; lng: number; radiusM: number; shops: number; fromStationM: number } | null {
  const hub = hubById.get(id);
  if (hub) return { lat: hub.lat, lng: hub.lng, radiusM: hub.radiusM, shops: hub.shops, fromStationM: hub.stationM };
  return districts[id] ?? null;
}

/**
 * Named 번화가 that are not tied to a station (V4 번화가 업데이트, data/hubs.json from 주요상권): 천안 신부동,
 * 수원 행궁동 … Searchable by name; they open as an area centred on the 상권 with its nearest station.
 */
export type Hub = { id: string; label: string; name: string; sido: string; sigungu: string; dong: string; ldong?: string; lat: number; lng: number; radiusM: number; shops: number; station: string; stationM: number };
export const hubs = hubsJson as Hub[];
const hubById = new Map(hubs.map((h) => [h.id, h]));

function hubArea(id: string): Hotspot | null {
  const h = hubById.get(id);
  if (!h) return null;
  return {
    id: h.id,
    name: h.name,
    label: h.label,
    stations: [h.station],
    lat: h.lat,
    lng: h.lng,
    region: h.sido.startsWith("서울") ? "seoul" : h.sido.startsWith("인천") ? "incheon" : h.sido.startsWith("경기") ? "gyeonggi" : "other",
    district: h.sigungu,
    vibes: [],
    priceLevel: 3,
    ageBias: { "10": 0.5, "20": 0.5, "30": 0.5, "40+": 0.5 },
    baseCrowd: 2,
    alternatives: [],
    placeCount: h.shops,
    // Walking from the station only when it is a reasonable walk; farther hubs show rail time to the nearest station.
    ...(h.stationM > 150 && h.stationM <= 1500 ? { walkIn: Math.round(walkMinutes(h.stationM)) } : {}),
  };
}

/** Area ids for plain stations (no curated place there): "역-천안". */
export const STATION_AREA_PREFIX = "역-";

/**
 * Any subway station as an area (checklist v2 D): a stand-in hotspot built from the station itself, so
 * "만날 동네 정했어" works for all stations, not only the curated/generated places.
 */
function stationArea(name: string): Hotspot | null {
  const s = stationByName.get(name);
  if (!s && !getGraph().lines.has(name)) return null;
  const seoul = !!s?.district && SEOUL_GU.has(s.district);
  return {
    id: STATION_AREA_PREFIX + name,
    name,
    label: name,
    stations: [name],
    lat: s?.lat ?? null,
    lng: s?.lng ?? null,
    region: seoul ? "seoul" : "other",
    district: s?.district ?? "",
    vibes: [],
    priceLevel: 3,
    ageBias: { "10": 0.5, "20": 0.5, "30": 0.5, "40+": 0.5 },
    baseCrowd: 2,
    alternatives: [],
  };
}

/**
 * Checklist V5-3: 번화가 away from the subway (data/hubs.json) as recommendation candidates.
 * Only those within reach of a station: the last stretch is a walk when short, else a bus estimate
 * (wait + ride), and V5-2 replaces it with a real ODsay route when the place makes the final three.
 * They count as generated places (tier 3, at most one in a result) and carry only what the data says:
 * a food/café street (≥ 100 shops by construction), the price level and age lean of the nearest station.
 */
export function hubAccessMinutes(meters: number): number {
  const H = CONFIG.hubs;
  const walk = walkMinutes(meters);
  return Math.round(meters <= H.walkMaxM ? walk : Math.min(walk, H.busWait + meters / H.busMetersPerMin));
}
/** Centres of the existing candidates (their point and their 번화가 centre), to keep the same street from appearing twice. */
const takenCentres = hotspots.flatMap((h) => [
  ...(districts[h.id] ? [districts[h.id]] : []),
  ...(h.lat != null && h.lng != null ? [{ lat: h.lat, lng: h.lng }] : []),
]);
function hubCandidate(h: Hub): Hotspot | null {
  if (h.stationM > CONFIG.hubs.maxStationM || !getGraph().lines.has(h.station)) return null;
  if (takenCentres.some((c) => haversineM(c.lat, c.lng, h.lat, h.lng) < CONFIG.hubs.sameAsM)) return null;
  const base = hubArea(h.id)!;
  const c = prices[h.station];
  const access = h.stationM > 150 ? hubAccessMinutes(h.stationM) : 0;
  return {
    ...base,
    vibes: ["food", "cafe"],
    ...(c?.priceLevel ? { priceLevel: c.priceLevel as Hotspot["priceLevel"] } : {}),
    ...(c ? { ageBias: c.ageBias } : {}),
    destTier: 3,
    auto: true,
    ...(access ? { walkIn: access } : {}),
  };
}

/** Everything the "어디서 만날까" engine may pick: curated + generated station areas + reachable 번화가 (V5-3). */
export const candidates: Hotspot[] = [...hotspots, ...hubs.map(hubCandidate).filter((h): h is Hotspot => !!h)];
export const candidateById = new Map(candidates.map((h) => [h.id, h]));

/** Hotspot by id, or a station area for "역-{name}" ids. */
export function areaById(id: string): Hotspot | null {
  const h = hotspotById.get(id) ?? candidateById.get(id);
  if (h) return h;
  if (id.startsWith("hub-")) return hubArea(id);
  return id.startsWith(STATION_AREA_PREFIX) ? stationArea(id.slice(STATION_AREA_PREFIX.length)) : null;
}

/** Best area id for a station: the curated place whose main station it is (tier 1 first), else the station area. */
export function areaIdForStation(name: string): string {
  const own = hotspots.filter((h) => h.stations[0] === name && !h.auto).sort((a, b) => (a.destTier ?? 2) - (b.destTier ?? 2));
  return own[0]?.id ?? hotspots.find((h) => h.stations[0] === name)?.id ?? STATION_AREA_PREFIX + name;
}

export function getGraph(): Graph {
  return (graph ??= buildGraph(edges as Record<string, string>));
}

/** Current KST hour/weekday (the only place the clock is read for the engine). */
export function kstClock(now = new Date()): { hour: number; minute: number; weekday: number; date: string; holiday?: boolean } {
  const k = new Date(now.getTime() + 9 * 3600_000);
  const date = k.toISOString().slice(0, 10);
  return { hour: k.getUTCHours(), minute: k.getUTCMinutes(), weekday: k.getUTCDay(), date, ...(HOLIDAYS.has(date) ? { holiday: true } : {}) };
}
