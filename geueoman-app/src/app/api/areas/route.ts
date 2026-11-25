import { NextResponse } from "next/server";
import { STATION_ALIAS } from "@/engine";
import { areaIdForStation, getGraph, hotspots, hubs, stationByName } from "@/lib/data";

type Hit = { id: string; label: string; hint: string; kind: "place" | "hub" | "station" };

/**
 * "만날 곳 정했어" search: curated places by name (연남동, 익선동 …), named 번화가 away from stations (V4 hubs:
 * 천안 신부동, 수원 행궁동 …; a city name lists its 번화가 by size) and every subway station.
 */
export async function GET(req: Request) {
  const raw = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 20);
  const q = raw.replace(/역$/, "");
  if (!q) return NextResponse.json([]);
  const norm = (s: string) => s.replace(/[\s·()-]/g, "");
  const nq = norm(q);

  const places = hotspots
    .filter((h) => !h.auto && (norm(h.label).includes(nq) || norm(h.name).includes(nq)))
    .sort((a, b) => Number(!norm(a.label).startsWith(nq)) - Number(!norm(b.label).startsWith(nq)) || (a.destTier ?? 2) - (b.destTier ?? 2))
    .slice(0, 4)
    .map((h): Hit => ({ id: h.id, label: h.label, hint: `${h.stations[0]}역 · ${h.district}`, kind: "place" }));

  // 번화가: by its own name/동, or every 번화가 of a city ("천안" → 천안시 동남구·서북구), biggest first.
  const hubHits = hubs
    .filter((h) => norm(h.label).includes(nq) || norm(h.sigungu).includes(nq) || norm(h.dong).includes(nq) || norm(h.ldong ?? "").includes(nq))
    .slice(0, 5)
    .map((h): Hit => ({ id: h.id, label: h.label, hint: h.stationM > 10_000 ? h.sigungu : `${h.sigungu} · ${h.station}역에서 ${h.stationM < 1000 ? `${Math.round(h.stationM / 10) * 10}m` : `${(h.stationM / 1000).toFixed(1)}km`}`, kind: "hub" }));

  const g = getGraph();
  const alias = STATION_ALIAS[q];
  const names = [...g.lines.keys()];
  const st = [...new Set([...(alias ? [alias] : []), ...names.filter((n) => n.startsWith(q)).sort((a, b) => a.length - b.length), ...names.filter((n) => !n.startsWith(q) && n.includes(q))])]
    .slice(0, 4)
    .map((name): Hit => ({ id: areaIdForStation(name), label: `${name}역`, hint: stationByName.get(name)?.district ?? "", kind: "station" }));

  const seen = new Set<string>();
  const out = [...places, ...hubHits, ...st].filter((h) => (seen.has(h.id) ? false : (seen.add(h.id), true))).slice(0, 12);
  return NextResponse.json(out, { headers: { "Cache-Control": "public, max-age=86400" } });
}
