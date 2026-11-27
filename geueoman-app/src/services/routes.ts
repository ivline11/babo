import "server-only";
import {
  CONTENT_GROUPS,
  distanceM,
  VIBE_GROUP,
  contentRoutes,
  contentRoutesAround,
  eventsNear,
  hashSeed,
  resolveTarget,
  type AgeGroup,
  type Companion,
  type AreaPlace,
  type AreaTabId,
  type Budget,
  type ContentRoute,
  type Hotspot,
  type Query,
  type RouteStop,
  type VibeQuery,
} from "@/engine";
import { areaService } from "./area";
import { hotspotPoint } from "./plan";
import { listEvents } from "./events";
import { districtOf, kstClock } from "@/lib/data";
import { HOLIDAYS } from "@/lib/holidays";

export type RouteAsk = { vibe: VibeQuery; picks: string[]; age?: AgeGroup; companion?: Companion; budget: Budget; when: Query["when"]; at?: string };

/** The meeting time: its date (events) and whether it is an evening (V6-3). */
function target(a: RouteAsk) {
  const t = resolveTarget(a.when, a.at, kstClock(), HOLIDAYS);
  return { date: t.date, evening: t.hour >= 17 };
}

const TABS: AreaTabId[] = ["food", "cafe", ...CONTENT_GROUPS.map((g) => g.tab)];

/**
 * Every tab's cached list for the area (the same rows the area screen shows), plus each picked chip's own list so
 * a 5th-chip pick like 오락실 is there too.
 */
async function poolFor(h: Hotspot, picks: string[], around?: { lat: number; lng: number }, radiusM?: number, only?: AreaTabId[]) {
  const want = only ?? TABS;
  const tabs = await Promise.all(want.map((t) => areaService(h, t, undefined, around, "light", radiusM).catch(() => null)));
  const pool: Partial<Record<AreaTabId, AreaPlace[]>> = Object.fromEntries(want.map((t, i) => [t, tabs[i]?.places ?? []]));
  const chips = await Promise.all(
    picks.map((k) => {
      const [tab, sub] = k.split(".") as [AreaTabId, string];
      return areaService(h, tab, sub, around, "full", radiusM).catch(() => null);
    }),
  );
  for (const c of chips) {
    if (!c) continue;
    const have = new Set((pool[c.tab] ?? []).map((p) => p.id));
    pool[c.tab] = [...(pool[c.tab] ?? []), ...c.places.filter((p) => !have.has(p.id))];
  }
  return pool;
}

/**
 * Ready-made routes for an area (checklist V6-2/3): one short row per content (picks first, then what the area has),
 * plus 행사 동선 when something is on near the area that day.
 */
export async function suggestedRoutes(h: Hotspot, a: RouteAsk, phase: "fast" | "full" = "full"): Promise<ContentRoute[]> {
  const { date, evening } = target(a);
  // "fast" (V8): food, café, the picked kinds and the vibe's own group only — the rows people asked for show first,
  // the client then asks for "full" (every group + 행사) and swaps it in.
  const only =
    phase === "fast"
      ? ([...new Set(["food", "cafe", ...a.picks.map((k) => k.split(".")[0]), ...CONTENT_GROUPS.filter((g) => g.id === VIBE_GROUP[a.vibe]).map((g) => g.tab)])] as AreaTabId[])
      : undefined;
  const pool = await poolFor(h, a.picks, undefined, undefined, only);
  const core = districtOf(h.id) ?? (await hotspotPoint(h));
  const out = contentRoutes(pool, {
    vibe: a.vibe,
    picks: a.picks,
    age: a.age,
    companion: a.companion,
    budget: a.budget,
    evening,
    seed: hashSeed(`${h.id}|${date}`),
    ...(core ? { center: { lat: core.lat, lng: core.lng } } : {}),
  });
  if (phase === "fast") return out.slice(0, 10);
  const center = core;
  const e = center ? eventsNear(await listEvents(date).catch(() => []), center.lat, center.lng, date)[0] : undefined;
  if (e) {
    const ev: RouteStop = { id: `event:${e.id}`, name: e.title, lat: e.lat, lng: e.lng, url: e.url, tab: "culture", sub: null, event: true };
    // Food and café on the event's doorstep, not by the station.
    const nearEv = (l: AreaPlace[] | undefined) => [...(l ?? [])].sort((x, y) => distanceM(ev, x) - distanceM(ev, y))[0];
    const food = nearEv(pool.food);
    const cafe = nearEv(pool.cafe);
    const stops = [food, ev, cafe].filter(Boolean).map((p) => ("event" in p ? p : { id: p.id, name: p.name, lat: p.lat, lng: p.lng, url: p.url, tab: p.tab, sub: p.sub })) as RouteStop[];
    // After the rows from the main-screen picks.
    out.splice(Math.min(out.filter((r) => r.picked).length || 2, out.length), 0, { key: "event", title: "행사 동선", flow: stops.map((s) => (s.event ? "행사" : s.tab === "food" ? "식사" : "카페")), stops });
  }
  return out.slice(0, 10);
}

/** V6-5: routes around the places the group pinned, in the same row format. */
export async function routesAround(h: Hotspot, anchors: RouteStop[], a: RouteAsk): Promise<ContentRoute[]> {
  if (!anchors.length) return [];
  const { evening } = target(a);
  // Rounded to ~100 m so nearby picks share the cached candidate lists.
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const centroid = { lat: r3(anchors.reduce((s, b) => s + b.lat, 0) / anchors.length), lng: r3(anchors.reduce((s, b) => s + b.lng, 0) / anchors.length) };
  const pool = await poolFor(h, [], centroid, 1200);
  return contentRoutesAround(anchors, pool, { vibe: a.vibe, age: a.age, budget: a.budget, evening });
}
