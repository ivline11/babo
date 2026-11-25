import { NextResponse } from "next/server";
import { z } from "zod";
import { searchArea } from "@/adapters/kakaoLocal";
import { distanceM, tabOfPath, type AreaPlace } from "@/engine/area";
import { areaById, districtOf, stationByName } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { hotspotPoint } from "@/services/plan";

const Q = z.object({ hotspotId: z.string().max(60), q: z.string().trim().min(1).max(40) });

/** Search radius around the area for "내가 정한 곳 찾기": wider than the lists, the same range a shared route accepts. */
const SEARCH_RADIUS_M = 3000;

/**
 * Any place near the area by name or keyword (owner 2026-11-26: the place we already decided on may not be in the
 * lists). Kakao keyword search around the 번화가 centre; each hit gets a tab from its category so it can go into a
 * route. Nothing is stored.
 */
export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("검색어를 확인해 주세요");
  const h = areaById(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  try {
    const center = districtOf(h.id) ?? (await hotspotPoint(h));
    if (!center) return NextResponse.json([]);
    const st = stationByName.get(h.stations[0]);
    const from = h.id.startsWith("hub-") || !st ? center : st;
    const raw = await searchArea({ kind: "keyword", keyword: p.data.q }, center.lat, center.lng, SEARCH_RADIUS_M, 1);
    const places: AreaPlace[] = raw.map((r) => {
      const { tab, sub } = tabOfPath(r.path);
      return { id: r.id, name: r.name, path: r.path, category: r.path.split(" > ").slice(-1)[0] ?? "", lat: r.lat, lng: r.lng, url: r.url, tab, sub, distM: distanceM(from, r), blog: null, hot: false };
    });
    return NextResponse.json(places, { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    return handleError(e);
  }
}
