import edges from "../../data/subway/edges.json";
import hotspotsJson from "../../data/hotspots.json";
import autoHotspotsJson from "../../data/hotspots.auto.json";
import profileJson from "../../data/station-profile.json";
import hoursJson from "../../data/hotspot-hours.json";
import priceJson from "../../data/station-price.json";
import { blendCurated } from "./commerceTags";
import stationsJson from "../../data/subway/stations.json";
import { HOLIDAYS } from "./holidays";
import { buildGraph, type Graph, type Hotspot, type Station } from "@/engine";

let graph: Graph | null = null;

/** Curated places first; generated station-area candidates (roadmap §16) fill the rest of the network. */
export const curatedHotspots = hotspotsJson as unknown as Hotspot[];
const profiles = profileJson as Record<string, { food: number; cafe: number }>;
const hours = hoursJson as Record<string, { restDays: number[]; closeHour: number | null }>;
const prices = (priceJson as { stations: Record<string, { priceLevel: number | null; ageBias: Hotspot["ageBias"] }> }).stations;
const isFlat = (b: Hotspot["ageBias"]) => new Set(Object.values(b)).size === 1;
const enrich = (h: Hotspot, curated: boolean): Hotspot => {
  const p = profiles[h.stations[0]];
  const o = hours[h.id];
  const c = prices[h.stations[0]];
  // Price: curated 1..3 blended with the computed 1..5; generated places use the computed value (default 3).
  const priceLevel = curated ? blendCurated(h.priceLevel as 1 | 2 | 3, c?.priceLevel ?? null) : ((c?.priceLevel ?? 3) as Hotspot["priceLevel"]);
  return {
    ...h,
    priceLevel,
    // Age: generated places use the estimate; curated places keep a hand-made bias unless it is flat (all groups equal).
    ...(c && (!curated || isFlat(h.ageBias)) ? { ageBias: c.ageBias } : {}),
    ...(p ? { placeCount: p.food + p.cafe } : {}),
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
