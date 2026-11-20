import { CONFIG } from "./config";
import type { Hotspot } from "./types";

type Point = { lat: number; lng: number };
export type MeetRow = { origin_district: string; hotspot_id: string; count: number };
export type MeetEdge = { from: string; to: string; label: string; count: number; fromPoint: Point | null; toPoint: Point | null };
export type MeetAggregate = {
  edges: MeetEdge[];
  topPlaces: { hotspotId: string; label: string; district: string; count: number }[];
  insights: { district: string; hotspotId: string; label: string; count: number }[];
};

/** Aggregate weekly rows into public Meet Map data. Pairs seen fewer than k times are dropped (k-anonymity). */
export function aggregateMeet(
  rows: MeetRow[],
  hotspotById: Map<string, Hotspot>,
  centroids: Map<string, Point>,
  k: number = CONFIG.meetMapMinCount,
): MeetAggregate {
  const sum = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.origin_district}|${r.hotspot_id}`;
    sum.set(key, (sum.get(key) ?? 0) + r.count);
  }
  const edges: MeetEdge[] = [];
  for (const [key, count] of sum) {
    if (count < k) continue;
    const [from, to] = key.split("|");
    const h = hotspotById.get(to);
    if (!h) continue;
    edges.push({ from, to, label: h.label, count, fromPoint: centroids.get(from) ?? null, toPoint: h.lat != null && h.lng != null ? { lat: h.lat, lng: h.lng } : null });
  }
  edges.sort((a, b) => b.count - a.count || a.from.localeCompare(b.from));

  const placeSum = new Map<string, number>();
  for (const e of edges) placeSum.set(e.to, (placeSum.get(e.to) ?? 0) + e.count);
  const topPlaces = [...placeSum]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([id, count]) => ({ hotspotId: id, label: hotspotById.get(id)!.label, district: hotspotById.get(id)!.district, count }));

  const best = new Map<string, MeetEdge>();
  for (const e of edges) if (!best.has(e.from) || best.get(e.from)!.count < e.count) best.set(e.from, e);
  const insights = [...best.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((e) => ({ district: e.from, hotspotId: e.to, label: e.label, count: e.count }));

  return { edges: edges.slice(0, 200), topPlaces, insights };
}
