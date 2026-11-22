import edges from "../../data/subway/edges.json";
import hotspotsJson from "../../data/hotspots.json";
import autoHotspotsJson from "../../data/hotspots.auto.json";
import profileJson from "../../data/station-profile.json";
import stationsJson from "../../data/subway/stations.json";
import { buildGraph, type Graph, type Hotspot, type Station } from "@/engine";

let graph: Graph | null = null;

/** Curated places first; generated station-area candidates (roadmap §16) fill the rest of the network. */
export const curatedHotspots = hotspotsJson as unknown as Hotspot[];
const profiles = profileJson as Record<string, { food: number; cafe: number }>;
const withSize = (h: Hotspot): Hotspot => {
  const p = profiles[h.stations[0]];
  return p ? { ...h, placeCount: p.food + p.cafe } : h;
};
export const hotspots: Hotspot[] = [...curatedHotspots, ...(autoHotspotsJson as unknown as Hotspot[])].map(withSize);
export const stations = stationsJson as unknown as Station[];
export const hotspotById = new Map(hotspots.map((h) => [h.id, h]));
export const stationByName = new Map(stations.map((s) => [s.name, s]));

export function getGraph(): Graph {
  return (graph ??= buildGraph(edges as Record<string, string>));
}

/** Current KST hour/weekday (the only place the clock is read for the engine). */
export function kstClock(now = new Date()): { hour: number; minute: number; weekday: number; date: string } {
  const k = new Date(now.getTime() + 9 * 3600_000);
  return { hour: k.getUTCHours(), minute: k.getUTCMinutes(), weekday: k.getUTCDay(), date: k.toISOString().slice(0, 10) };
}
