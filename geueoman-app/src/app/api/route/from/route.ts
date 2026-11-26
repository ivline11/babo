import { NextResponse } from "next/server";
import { z } from "zod";
import { transitRoute } from "@/adapters/odsay";
import { areaById, districtOf } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { clientHash } from "@/lib/clientHash";
import { allowRequest } from "@/lib/rateLimit";
import { hotspotPoint } from "@/services/plan";

const Pt = z.object({ lat: z.number().min(33).max(39), lng: z.number().min(124).max(132) });
const B = z.object({
  from: Pt,
  to: z.union([z.object({ hotspotId: z.string().max(60) }), Pt]),
});
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Checklist N2: a real route (subway, bus, walk; ODsay "all") from where someone actually is to an area (its 번화가
 * centre) or to any place. The start comes rounded to ~100 m and is used for this call only: not logged, not
 * stored, cached in this server's memory only (6 h, by the rounded points). ODsay has a daily budget, so 20 per
 * minute per client.
 */
export async function POST(req: Request) {
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  if (!allowRequest(`route:${clientHash(req)}`, 20, 60_000)) return bad("잠시 후 다시 해 주세요", 429);
  try {
    let to: { lat: number; lng: number } | null;
    if ("hotspotId" in p.data.to) {
      const h = areaById(p.data.to.hotspotId);
      if (!h) return bad("장소를 찾을 수 없어요", 404);
      to = districtOf(h.id) ?? (await hotspotPoint(h));
    } else to = p.data.to;
    if (!to) return bad("장소를 찾을 수 없어요", 404);
    const from = { lat: r3(p.data.from.lat), lng: r3(p.data.from.lng) };
    const route = await transitRoute(from, { lat: r3(to.lat), lng: r3(to.lng) }, "all");
    if (!route) return NextResponse.json({ route: null }, { headers: { "cache-control": "no-store" } });
    return NextResponse.json(
      { route: { ...route, bus: route.legs.some((l) => l.mode === "bus") } },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return handleError(e);
  }
}
