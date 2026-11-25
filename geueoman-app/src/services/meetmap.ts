import "server-only";
import { aggregateMeetups, CONFIG, type MeetMapView, type MeetPlace, type MeetShare } from "@/engine";
import { areaById, districtOf, hotspotById, stations } from "@/lib/data";
import { db } from "@/lib/supabase";

export type MeetRange = "week" | "month" | "all";
export type MeetMap = MeetMapView & { available: boolean };

const RANGE_DAYS: Record<MeetRange, number | null> = { week: 7, month: 30, all: null };
const EMPTY: MeetMap = { available: false, devices: 0, trending: [], forDistrict: null, districts: [] };

/** A shared place → the place people actually meet at: its 번화가 strip when it has one (V3-5). */
function resolve(hotspotId: string): MeetPlace | null {
  const h = areaById(hotspotId);
  if (!h) return null;
  const leader = (h.stripId && hotspotById.get(h.stripId)) || h;
  const d = districtOf(leader.id);
  return { key: leader.id, hotspotId: leader.id, label: leader.label, district: leader.district, lat: d?.lat ?? leader.lat, lng: d?.lng ?? leader.lng };
}

/** Station → 구/시, so the page can default to "우리 동네" from the device's last departure stations. */
export const stationDistricts: Record<string, string> = Object.fromEntries(stations.map((s) => [s.name, s.district]));

/**
 * Meet Map v4 (checklist V4): counts come from the shares themselves (one per device per place per period),
 * so nothing depends on the old per-district increments. Shares hold station names only; districts are derived.
 */
export async function meetMapService(range: MeetRange, vibe: string | null, district?: string | null): Promise<MeetMap> {
  const client = db();
  if (!client) return EMPTY;
  const days = RANGE_DAYS[range];
  let q = client.from("shares").select("id,created_at,decided_hotspot,origin_districts,client_hash,anon_id,query").order("created_at", { ascending: false }).limit(20000);
  // Two periods back, to show the rise against the previous one.
  if (days != null) q = q.gte("created_at", new Date(Date.now() - 2 * days * 864e5).toISOString());
  let res: { data: unknown[] | null; error: { message: string } | null } = await q;
  if (res.error && /client_hash/.test(res.error.message)) {
    // Migration 0002 not applied: fall back to the device id.
    res = await client.from("shares").select("id,created_at,decided_hotspot,origin_districts,anon_id,query").limit(20000);
  }
  const { data, error } = res;
  if (error || !data) return EMPTY;
  type Row = { id: string; created_at: string; decided_hotspot: string | null; origin_districts: string[] | null; client_hash?: string | null; anon_id: string | null; query: { v?: string } | null };
  const shares: MeetShare[] = (data as Row[])
    .filter((r) => r.decided_hotspot)
    .map((r) => ({
      at: r.created_at,
      hotspotId: r.decided_hotspot!,
      districts: r.origin_districts ?? [],
      device: r.client_hash || r.anon_id || r.id,
      vibe: r.query?.v ?? "any",
    }));
  return { available: true, ...aggregateMeetups(shares, resolve, { now: new Date(), rangeDays: days, k: CONFIG.meetMapMinCount, vibe: vibe ?? "any", district }) };
}

export type PopularArea = { hotspotId: string; label: string; district: string };

/**
 * Empty Meet Map fallback (checklist L): areas people opened most this week (card_open events, counted per area
 * only). Shown until shared meetups pass the k-anonymity bar. Empty when unknown.
 */
export async function popularAreasThisWeek(limit = 8): Promise<PopularArea[]> {
  const client = db();
  if (!client) return [];
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const res = await Promise.race([
    client
      .from("analytics")
      .select("props")
      .eq("event", "card_open")
      .gte("created_at", since)
      .limit(5000),
    new Promise<null>((r) => setTimeout(() => r(null), 1500)),
  ]);
  if (!res || res.error || !res.data) return [];
  const count = new Map<string, number>();
  for (const row of res.data as { props: { hotspot?: unknown } | null }[]) {
    const id = row.props?.hotspot;
    if (typeof id === "string") count.set(id, (count.get(id) ?? 0) + 1);
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => areaById(id))
    .filter((h): h is NonNullable<typeof h> => !!h)
    .slice(0, limit)
    .map((h) => ({ hotspotId: h.id, label: h.label, district: h.district }));
}
