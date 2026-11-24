import "server-only";
import { aggregateMeet, type MeetAggregate, type MeetRow } from "@/engine";
import { areaById, hotspotById, stations } from "@/lib/data";
import { db } from "@/lib/supabase";
import { weekStart } from "./share";

export type { MeetEdge } from "@/engine";
export type MeetRange = "week" | "month" | "all";
export type MeetMap = MeetAggregate & { available: boolean };

/** District centroid from station coordinates (computed, empty until stations.json exists). */
const centroids = (() => {
  const acc = new Map<string, { lat: number; lng: number; n: number }>();
  for (const s of stations) {
    const a = acc.get(s.district) ?? { lat: 0, lng: 0, n: 0 };
    acc.set(s.district, { lat: a.lat + s.lat, lng: a.lng + s.lng, n: a.n + 1 });
  }
  return new Map([...acc].map(([d, a]) => [d, { lat: a.lat / a.n, lng: a.lng / a.n }]));
})();

const EMPTY: MeetMap = { available: false, edges: [], topPlaces: [], insights: [] };

export async function meetMapService(range: MeetRange, vibe: string | null): Promise<MeetMap> {
  const client = db();
  if (!client) return EMPTY;
  let q = client.from("meet_edges").select("origin_district,hotspot_id,count");
  if (range !== "all")
    q = q.gte("week", weekStart(new Date(Date.now() - (range === "week" ? 0 : 28) * 864e5)));
  if (vibe && vibe !== "any") q = q.eq("vibe", vibe);
  const { data, error } = await q.limit(20000);
  if (error || !data) return EMPTY;
  // Shares can point at station areas ("역-천안"); resolve those too.
  const lookup = new Map(hotspotById);
  for (const r of data as MeetRow[])
    if (!lookup.has(r.hotspot_id)) {
      const a = areaById(r.hotspot_id);
      if (a) lookup.set(a.id, a);
    }
  return { available: true, ...aggregateMeet(data as MeetRow[], lookup, centroids) };
}
