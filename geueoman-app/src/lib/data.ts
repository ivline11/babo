import edges from "../../data/subway/edges.json";
import hotspotsJson from "../../data/hotspots.json";
import stationsJson from "../../data/subway/stations.json";
import { buildGraph, type Graph, type Hotspot, type Station } from "@/engine";

let graph: Graph | null = null;

export const hotspots = hotspotsJson as unknown as Hotspot[];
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
