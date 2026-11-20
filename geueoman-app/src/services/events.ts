import "server-only";
import type { EventItem } from "@/engine";
import { db } from "@/lib/supabase";
import { cached, MIN } from "@/adapters/cache";

/** Events active on `date` (YYYY-MM-DD) from the `events` table. Empty when DB is not configured. */
export async function listEvents(date: string): Promise<EventItem[]> {
  const client = db();
  if (!client) return [];
  return cached(`events:${date}`, 30 * MIN, async () => {
    const { data, error } = await client
      .from("events")
      .select("id,source,title,starts_on,ends_on,lat,lng,place_name,url,category,summary")
      .lte("starts_on", date)
      .gte("ends_on", date)
      .limit(2000);
    if (error || !data) return [];
    return data
      .filter((e) => e.lat != null && e.lng != null && e.url)
      .map((e) => ({
        id: e.id, source: e.source, title: e.title, startsOn: e.starts_on, endsOn: e.ends_on,
        lat: e.lat, lng: e.lng, placeName: e.place_name ?? "", url: e.url, category: e.category ?? "", summary: e.summary ?? undefined,
      }));
  }).catch(() => []);
}
