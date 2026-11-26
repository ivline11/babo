import "server-only";
import type { EventItem } from "@/engine";
import { fetchSeoulCulture } from "@/adapters/seoulCulture";
import { fetchCultureInfo } from "@/adapters/cultureInfo";
import { fetchTourFestivals } from "@/adapters/tourApi";
import { fetchWebEvents } from "@/adapters/webEvents";
import { hotspots, kstClock } from "@/lib/data";
import { validEvent } from "@/lib/eventsNormalize";
import { db } from "@/lib/supabase";

/** Neighbourhoods searched on the web each day (pop-up hotspots). Rotates through the list over a week. */
/** Neighbourhoods searched on the web, a few per day across the week. Seoul pop-up streets + metro-area hubs. */
const WEB_AREAS = [
  "성수", "홍대", "연남동", "한남동", "가로수길", "압구정로데오", "잠실", "여의도", "을지로", "익선동", "삼청동", "망원동", "용산", "DDP", "코엑스",
  "수원 행궁동", "판교", "송도", "일산 라페스타", "부평", "인천 개항장", "분당 정자동",
  // N3: 부산·대구·광주·대전
  "부산 서면", "부산 해운대", "부산 광안리", "대구 동성로", "광주 충장로", "대전 둔산동",
];

export async function runEventsJob(now = new Date()) {
  const client = db();
  if (!client) return { ok: false, reason: "supabase not configured" };
  const { date: today, weekday } = kstClock(now);
  const to = new Date(`${today}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + 14);
  const until = to.toISOString().slice(0, 10);

  const perDay = Math.ceil(WEB_AREAS.length / 7);
  const areas = WEB_AREAS.slice((weekday * perDay) % WEB_AREAS.length, (weekday * perDay) % WEB_AREAS.length + perDay);

  const [tour, seoul, culture, ...web] = await Promise.all([
    fetchTourFestivals(today),
    fetchSeoulCulture(),
    fetchCultureInfo(today, until),
    ...areas.map((a) => fetchWebEvents(a, today, until)),
  ]);
  const all = [...tour, ...seoul, ...culture, ...web.flat()];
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
  return { ok: true, fetched: { tour: tour.length, seoul: seoul.length, culture: culture.length, web: web.flat().length }, stored: rows.length, webAreas: areas, hotspots: hotspots.length };
}
