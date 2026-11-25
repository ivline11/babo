import "server-only";
import { ACTIVITY_SWAP, eventsNear, planAround, ROUTE_TEMPLATE, type AreaPlace, type AreaTabId, type Hotspot, type Query, type RouteStop, type SuggestedRoute } from "@/engine";
import { areaService } from "./area";
import { hotspotPoint } from "./plan";
import { listEvents } from "./events";
import { districtOf } from "@/lib/data";

/**
 * Ready-made routes for an area (checklist E2), built from the same cached tab lists the area screen uses (no
 * separate course search, so it answers fast): 기본 (nearest place per stage), 핫플 (🔥 first) and 행사 (when
 * something is on near the area that day). Empty ones are left out.
 */
export async function suggestedRoutes(h: Hotspot, vibe: Query["vibe"], _budget: Query["budget"], date: string): Promise<SuggestedRoute[]> {
  const template = ROUTE_TEMPLATE[vibe];
  const lists = await Promise.all(template.map((t) => areaService(h, t, undefined, undefined, "light").catch(() => null)));
  const pool: Partial<Record<AreaTabId, AreaPlace[]>> = Object.fromEntries(template.map((t, i) => [t, lists[i]?.places ?? []]));
  const out: SuggestedRoute[] = [];
  const basic = planAround([], template, pool, { hotWeight: 0 });
  if (basic.length >= 2) out.push({ kind: "basic", title: "기본 동선", stops: basic });
  if (Object.values(pool).some((l) => l?.some((p) => p.hot))) {
    const hot = planAround([], template, pool, { hotWeight: 500 });
    if (hot.length >= 2 && hot.map((x) => x.id).join() !== basic.map((x) => x.id).join()) out.push({ kind: "hot", title: "핫플 동선", stops: hot });
  }
  const center = districtOf(h.id) ?? (await hotspotPoint(h));
  const e = center ? eventsNear(await listEvents(date).catch(() => []), center.lat, center.lng, date)[0] : undefined;
  if (e) {
    const ev: RouteStop = { id: `event:${e.id}`, name: e.title, lat: e.lat, lng: e.lng, url: e.url, tab: "culture", sub: null, event: true };
    out.push({ kind: "event", title: "행사 동선", stops: [...basic.filter((x) => x.tab === "food" || x.tab === "cafe").slice(0, 2), ev] });
  }
  return out;
}

export type AroundRoute = { kind: "near" | "hot" | "swap"; title: string; stops: RouteStop[] };

/**
 * Routes built around the places the group already picked (checklist v2 G, the core feature): the remaining
 * stages are filled with places on the way between the picks. Three takes: least walking, 🔥 first, and a different
 * activity. Identical takes are dropped.
 */
export async function routesAround(h: Hotspot, anchors: RouteStop[], vibe: Query["vibe"]): Promise<AroundRoute[]> {
  if (!anchors.length) return [];
  const template = ROUTE_TEMPLATE[vibe];
  // Rounded to ~100 m so nearby picks share the cached candidate lists.
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const centroid = { lat: r3(anchors.reduce((a, b) => a + b.lat, 0) / anchors.length), lng: r3(anchors.reduce((a, b) => a + b.lng, 0) / anchors.length) };
  const tabs = [...new Set([...template, ...template.map((t) => ACTIVITY_SWAP[t]).filter((t): t is AreaTabId => !!t)])];
  const lists = await Promise.all(tabs.map((t) => areaService(h, t, undefined, centroid, "light", 1200).catch(() => null)));
  const pool: Partial<Record<AreaTabId, AreaPlace[]>> = Object.fromEntries(tabs.map((t, i) => [t, lists[i]?.places ?? []]));
  const anyHot = Object.values(pool).some((l) => l?.some((p) => p.hot));
  const takes: AroundRoute[] = [
    { kind: "near", title: "가까운 순", stops: planAround(anchors, template, pool, { hotWeight: 0 }) },
    ...(anyHot ? [{ kind: "hot" as const, title: "핫플 위주", stops: planAround(anchors, template, pool, { hotWeight: 500 }) }] : []),
    { kind: "swap", title: "다른 거 하기", stops: planAround(anchors, template, pool, { hotWeight: 150, swap: ACTIVITY_SWAP }) },
  ];
  const seen = new Set<string>();
  return takes.filter((t) => {
    const key = t.stops.map((s) => s.id).join(",");
    if (t.stops.length <= anchors.length || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
