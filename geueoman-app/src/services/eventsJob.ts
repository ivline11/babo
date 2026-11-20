import "server-only";
import type { EventItem } from "@/engine";
import { fetchSeoulCulture } from "@/adapters/seoulCulture";
import { fetchTourFestivals } from "@/adapters/tourApi";
import { fetchWebEvents } from "@/adapters/webEvents";
import { hotspots, kstClock } from "@/lib/data";
import { validEvent } from "@/lib/eventsNormalize";
import { db } from "@/lib/supabase";

/** Neighbourhoods searched on the web each day (pop-up hotspots). Rotates through the list over a week. */
const WEB_AREAS = ["성수", "홍대", "연남동", "한남동", "가로수길", "압구정로데오", "잠실", "여의도", "을지로", "익선동", "삼청동", "망원동", "용산", "DDP", "코엑스"];

export async function runEventsJob(now = new Date()) {
  const client = db();
  if (!client) return { ok: false, reason: "supabase not configured" };
  const { date: today, weekday } = kstClock(now);
  const to = new Date(`${today}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + 14);
  const until = to.toISOString().slice(0, 10);

  const perDay = Math.ceil(WEB_AREAS.length / 7);
  const areas = WEB_AREAS.slice((weekday * perDay) % WEB_AREAS.length, (weekday * perDay) % WEB_AREAS.length + perDay);

  const [tour, seoul, ...web] = await Promise.all([
    fetchTourFestivals(today),
    fetchSeoulCulture(),
    ...areas.map((a) => fetchWebEvents(a, today, until)),
  ]);
  const all = [...tour, ...seoul, ...web.flat()];
  const valid = all.filter((e): e is EventItem => validEvent(e, today));
  const rows = [...new Map(valid.map((e) => [e.id, e])).values()].map((e) => ({
    id: e.id, source: e.source, title: e.title, starts_on: e.startsOn, ends_on: e.endsOn,
    lat: e.lat, lng: e.lng, place_name: e.placeName, url: e.url, category: e.category, summary: e.summary ?? null,
    fetched_at: now.toISOString(),
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await client.from("events").upsert(rows.slice(i, i + 500));
    if (error) return { ok: false, reason: "upsert failed", stored: i };
  }
  await client.from("events").delete().lt("ends_on", today);
  return { ok: true, fetched: { tour: tour.length, seoul: seoul.length, web: web.flat().length }, stored: rows.length, webAreas: areas, hotspots: hotspots.length };
}
