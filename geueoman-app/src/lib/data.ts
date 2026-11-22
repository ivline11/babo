import edges from "../../data/subway/edges.json";
import hotspotsJson from "../../data/hotspots.json";
import autoHotspotsJson from "../../data/hotspots.auto.json";
import profileJson from "../../data/station-profile.json";
import hoursJson from "../../data/hotspot-hours.json";
import stationsJson from "../../data/subway/stations.json";
import { HOLIDAYS } from "./holidays";
import { buildGraph, type Graph, type Hotspot, type Station } from "@/engine";

let graph: Graph | null = null;

/** Curated places first; generated station-area candidates (roadmap §16) fill the rest of the network. */
export const curatedHotspots = hotspotsJson as unknown as Hotspot[];
const profiles = profileJson as Record<string, { food: number; cafe: number }>;
const hours = hoursJson as Record<string, { restDays: number[]; closeHour: number | null }>;
const withSize = (h: Hotspot): Hotspot => {
  const p = profiles[h.stations[0]];
  const o = hours[h.id];
  return { ...h, ...(p ? { placeCount: p.food + p.cafe } : {}), ...(o ? { restDays: o.restDays, closeHour: o.closeHour } : {}) };
};
export const hotspots: Hotspot[] = [...curatedHotspots, ...(autoHotspotsJson as unknown as Hotspot[])].map(withSize);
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
