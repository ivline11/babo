import { NextResponse } from "next/server";
import { STATION_ALIAS } from "@/engine";
import { getGraph, hotspots, stationByName } from "@/lib/data";

const popular = new Set(hotspots.flatMap((h) => h.stations));

/** Autocomplete from the local graph (no external calls). */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/역$/, "").slice(0, 20);
  if (!q) return NextResponse.json([]);
  const g = getGraph();
  const names = [...g.lines.keys()];
  const alias = STATION_ALIAS[q];
  const starts = names.filter((n) => n.startsWith(q));
  const contains = names.filter((n) => !n.startsWith(q) && n.includes(q));
  const list = [...new Set([...(alias ? [alias] : []), ...starts.sort((a, b) => rank(g, b) - rank(g, a) || a.length - b.length), ...contains])].slice(0, 8);
  return NextResponse.json(
    list.map((name) => {
      const s = stationByName.get(name);
      return { name, lines: g.lines.get(name) ?? [], lat: s?.lat ?? null, lng: s?.lng ?? null };
    }),
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}

function rank(g: ReturnType<typeof getGraph>, name: string): number {
  return (popular.has(name) ? 10 : 0) + (g.lines.get(name)?.length ?? 0);
}
