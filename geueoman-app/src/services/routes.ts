import "server-only";
import { ACTIVITY_SWAP, planAround, ROUTE_TEMPLATE, tabForPlanSlot, type AreaPlace, type AreaTabId, type Hotspot, type Query, type RouteStop, type SuggestedRoute } from "@/engine";
import { areaService } from "./area";
import { planService } from "./plan";

/** Third stop of the 🔥 route by what the group wants to do. */
function thirdTab(vibe: Query["vibe"]): AreaTabId {
  return vibe === "drink" ? "drink" : vibe === "culture" ? "culture" : vibe === "shop" ? "shop" : vibe === "walk" ? "outdoor" : "indoor";
}

/**
 * Ready-made routes under the area map (checklist E2): the suggested course, a 🔥 route built from the most
 * written-about places, and an events route when something is on near the station that day. Empty ones are left out.
 */
export async function suggestedRoutes(h: Hotspot, vibe: Query["vibe"], budget: Query["budget"], date: string, age?: Query["age"]): Promise<SuggestedRoute[]> {
  const plan = await planService(h, vibe, budget, date, age);
  const basic: RouteStop[] = plan.stops
    .filter((s) => s.place)
    .map((s) => ({ id: s.place!.id, name: s.place!.name, lat: s.place!.lat, lng: s.place!.lng, url: s.place!.url, tab: tabForPlanSlot(s.label), sub: null }));
  const out: SuggestedRoute[] = [];
  if (basic.length >= 2) out.push({ kind: "basic", title: "추천 동선", stops: basic });

  const lists = await Promise.all((["food", "cafe", thirdTab(vibe)] as const).map((t) => areaService(h, t).catch(() => null)));
  const hot = lists
    .map((l) => l?.places.find((p) => p.hot))
    .filter((p) => !!p)
    .map((p): RouteStop => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, url: p.url, tab: p.tab, sub: p.sub }));
  if (hot.length >= 2) out.push({ kind: "hot", title: "핫플 포함 동선", stops: hot });

  const e = plan.events[0];
  if (e) {
    const ev: RouteStop = { id: `event:${e.id}`, name: e.title, lat: e.lat, lng: e.lng, url: e.url, tab: "culture", sub: null, event: true };
    out.push({ kind: "event", title: "행사 포함 동선", stops: [...basic.filter((s) => s.tab === "food" || s.tab === "cafe").slice(0, 2), ev] });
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
  const lists = await Promise.all(tabs.map((t) => areaService(h, t, undefined, centroid, "light").catch(() => null)));
  const pool: Partial<Record<AreaTabId, AreaPlace[]>> = Object.fromEntries(tabs.map((t, i) => [t, lists[i]?.places ?? []]));
  const anyHot = Object.values(pool).some((l) => l?.some((p) => p.hot));
  const takes: AroundRoute[] = [
    { kind: "near", title: "가까운 곳으로", stops: planAround(anchors, template, pool, { hotWeight: 0 }) },
    ...(anyHot ? [{ kind: "hot" as const, title: "핫플 위주로", stops: planAround(anchors, template, pool, { hotWeight: 500 }) }] : []),
    { kind: "swap", title: "다른 걸 하고 싶다면", stops: planAround(anchors, template, pool, { hotWeight: 150, swap: ACTIVITY_SWAP }) },
  ];
  const seen = new Set<string>();
  return takes.filter((t) => {
    const key = t.stops.map((s) => s.id).join(",");
    if (t.stops.length <= anchors.length || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
