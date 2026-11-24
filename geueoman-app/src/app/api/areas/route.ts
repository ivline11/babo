import { NextResponse } from "next/server";
import { STATION_ALIAS } from "@/engine";
import { areaIdForStation, getGraph, hotspots, stationByName } from "@/lib/data";

type Hit = { id: string; label: string; hint: string };

/**
 * "만날 동네 정했어" search (checklist v2 D): curated places by name (연남동, 익선동 …) plus every subway station.
 * A station whose main place is curated opens that place; any other station opens a plain station area.
 */
export async function GET(req: Request) {
  const raw = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 20);
  const q = raw.replace(/역$/, "");
  if (!q) return NextResponse.json([]);
  const curated = hotspots.filter((h) => !h.auto);
  const norm = (s: string) => s.replace(/[\s·()-]/g, "");
  const nq = norm(q);
  const places = curated
    .filter((h) => norm(h.label).includes(nq) || norm(h.name).includes(nq))
    .sort((a, b) => Number(!norm(a.label).startsWith(nq)) - Number(!norm(b.label).startsWith(nq)) || (a.destTier ?? 2) - (b.destTier ?? 2))
    .slice(0, 5)
    .map((h): Hit => ({ id: h.id, label: h.label, hint: `${h.stations[0]}역 · ${h.district}` }));

  const g = getGraph();
  const alias = STATION_ALIAS[q];
  const names = [...g.lines.keys()];
  const st = [...new Set([...(alias ? [alias] : []), ...names.filter((n) => n.startsWith(q)).sort((a, b) => a.length - b.length), ...names.filter((n) => !n.startsWith(q) && n.includes(q))])]
    .slice(0, 6)
    .map((name): Hit => ({ id: areaIdForStation(name), label: `${name}역`, hint: stationByName.get(name)?.district ?? "" }));

  const seen = new Set<string>();
  const out = [...places, ...st].filter((h) => (seen.has(h.id) ? false : (seen.add(h.id), true))).slice(0, 8);
  return NextResponse.json(out, { headers: { "Cache-Control": "public, max-age=86400" } });
}
