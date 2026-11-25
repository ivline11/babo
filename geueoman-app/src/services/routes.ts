import "server-only";
import { tabForPlanSlot, type AreaTabId, type Hotspot, type Query, type RouteStop, type SuggestedRoute } from "@/engine";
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
