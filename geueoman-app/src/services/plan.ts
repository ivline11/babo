import "server-only";
import { buildPlan, CONFIG, eventsNear, planSlots, type EventItem, type Hotspot, type Plan, type PlacePoint, type Query } from "@/engine";
import { categorySearch, keywordSearch, stationPoint } from "@/adapters/kakaoLocal";
import { transitRoute, type Route } from "@/adapters/odsay";
import { getGraph, stationByName } from "@/lib/data";
import { dijkstra } from "@/engine";
import { listEvents } from "./events";

/** Coordinates for a hotspot: curated → stations.json → Kakao station lookup. */
export async function hotspotPoint(h: Hotspot): Promise<{ lat: number; lng: number } | null> {
  if (h.lat != null && h.lng != null) return { lat: h.lat, lng: h.lng };
  const s = stationByName.get(h.stations[0]);
  if (s) return { lat: s.lat, lng: s.lng };
  return stationPoint(h.stations[0]);
}

export async function stationCoords(name: string): Promise<{ lat: number; lng: number } | null> {
  const s = stationByName.get(name);
  return s ? { lat: s.lat, lng: s.lng } : stationPoint(name);
}

export type PlanResult = Plan & { center: { lat: number; lng: number } | null };

export async function planService(h: Hotspot, vibe: Query["vibe"], budget: Query["budget"], date: string, age?: Query["age"], rainy = false): Promise<PlanResult> {
  const center = await hotspotPoint(h);
  if (!center) return { stops: [], totalWalkMin: 0, events: [], source: "none", center: null };
  const slots = planSlots(vibe, age, rainy);
  const R = CONFIG.planRadiusM;
  const candidates: PlacePoint[][] = await Promise.all(
    slots.map((s) =>
      s.type === "category"
        ? s.keyword
          ? keywordSearch(s.keyword, { lat: center.lat, lng: center.lng, radius: R, category: s.code })
          : categorySearch(s.code, center.lat, center.lng, R)
        : keywordSearch(s.keyword, { lat: center.lat, lng: center.lng, radius: R }),
    ),
  );
  const events: EventItem[] = eventsNear(await listEvents(date), center.lat, center.lng, date);
  return { ...buildPlan({ vibe, budget, age, rainy, start: center, candidates, events }), center };
}

/**
 * `minutes` is always the subway-graph time, so the plan sheet matches the card (§4.3).
 * `route` is ODsay's subway-only path (lines, fare) with its own door-to-door `route.totalMin`.
 */
export type RouteDetail = { origin: string; minutes: number; source: "graph"; route: Route | null };

/** Per-origin transit (ODsay, lazy) with graph fallback. */
export async function routeDetailService(h: Hotspot, origins: string[], mode: "subway" | "all" = "subway"): Promise<RouteDetail[]> {
  const dest = await hotspotPoint(h);
  const graph = getGraph();
  return Promise.all(
    origins.map(async (o) => {
      const graphMin = Math.round(dijkstra(graph, [{ station: o, cost: 0 }]).get(h.stations[0]) ?? NaN);
      const from = await stationCoords(o);
      const route = from && dest ? await transitRoute(from, dest, mode, true) : null;
      return { origin: o, minutes: graphMin, source: "graph" as const, route };
    }),
  );
}
