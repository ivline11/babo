import { NextResponse } from "next/server";
import { STATION_ALIAS } from "@/engine";
import { getGraph, stationByName } from "@/lib/data";

/** Autocomplete from the local graph (no external calls). */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/역$/, "").slice(0, 20);
  if (!q) return NextResponse.json([]);
  const g = getGraph();
  const names = [...g.lines.keys()];
  const alias = STATION_ALIAS[q];
  const starts = names.filter((n) => n.startsWith(q));
  const contains = names.filter((n) => !n.startsWith(q) && n.includes(q));
  const list = [...new Set([...(alias ? [alias] : []), ...starts.sort((a, b) => a.length - b.length), ...contains])].slice(0, 8);
  return NextResponse.json(
    list.map((name) => {
      const s = stationByName.get(name);
      return { name, lines: g.lines.get(name) ?? [], lat: s?.lat ?? null, lng: s?.lng ?? null };
    }),
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
