import edges from "../../data/subway/edges.json";
import hotspotsJson from "../../data/hotspots.json";
import autoHotspotsJson from "../../data/hotspots.auto.json";
import profileJson from "../../data/station-profile.json";
import hoursJson from "../../data/hotspot-hours.json";
import priceJson from "../../data/station-price.json";
import tiersJson from "../../data/dest-tiers.json";
import { blendCurated } from "./commerceTags";
import { deriveTags, makeRanker, vibeStrength, type Profile } from "./stationTags";
import stationsJson from "../../data/subway/stations.json";
import { HOLIDAYS } from "./holidays";
import { buildGraph, type Graph, type Hotspot, type Station } from "@/engine";

let graph: Graph | null = null;

/** Curated places first; generated station-area candidates (roadmap §16) fill the rest of the network. */
export const curatedHotspots = hotspotsJson as unknown as Hotspot[];
const profiles = profileJson as Record<string, Profile>;
const rank = makeRanker(Object.values(profiles));
const tier1 = new Set(Object.keys((tiersJson as { tier1: Record<string, string> }).tier1));
const hours = hoursJson as Record<string, { restDays: number[]; closeHour: number | null }>;
const prices = (priceJson as { stations: Record<string, { priceLevel: number | null; ageBias: Hotspot["ageBias"] }> }).stations;
const isFlat = (b: Hotspot["ageBias"]) => new Set(Object.values(b)).size === 1;
/** Curated vibes are hand-picked: count them as at least this strong even if the station counts are low. */
const CURATED_MIN_STRENGTH = 0.6;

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
    ...(vs ? { vibeStrength: vs } : {}),
    ...(o ? { restDays: o.restDays, closeHour: o.closeHour } : {}),
  };
};
export const hotspots: Hotspot[] = [
  ...curatedHotspots.map((h) => enrich(h, true)),
  ...(autoHotspotsJson as unknown as Hotspot[]).map((h) => enrich(h, false)),
];
export const stations = stationsJson as unknown as Station[];
export const hotspotById = new Map(hotspots.map((h) => [h.id, h]));
export const stationByName = new Map(stations.map((s) => [s.name, s]));

export function getGraph(): Graph {
  return (graph ??= buildGraph(edges as Record<string, string>));
}

/** Current KST hour/weekday (the only place the clock is read for the engine). */
export function kstClock(now = new Date()): { hour: number; minute: number; weekday: number; date: string; holiday?: boolean } {
  const k = new Date(now.getTime() + 9 * 3600_000);
  const date = k.toISOString().slice(0, 10);
  return { hour: k.getUTCHours(), minute: k.getUTCMinutes(), weekday: k.getUTCDay(), date, ...(HOLIDAYS.has(date) ? { holiday: true } : {}) };
}
