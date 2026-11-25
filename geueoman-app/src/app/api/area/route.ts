import { NextResponse } from "next/server";
import { z } from "zod";
import { areaById } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { areaService } from "@/services/area";

const Q = z.object({
  hotspotId: z.string().max(60),
  tab: z.enum(["food", "cafe", "drink", "shop", "indoor", "sport", "exp", "outdoor", "culture", "stay"]),
  sub: z.string().max(20).optional(),
  // "이 지역에서 다시 검색": map centre, Korea only.
  lat: z.coerce.number().min(33).max(39).optional(),
  lng: z.coerce.number().min(124).max(132).optional(),
  /** Search radius in metres (1 · 2 · 3 km, checklist V3-2). */
  r: z.enum(["1000", "2000", "3000"]).default("2000"),
});

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const h = areaById(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  try {
    return NextResponse.json(await areaService(h, p.data.tab, p.data.sub, p.data.lat != null && p.data.lng != null ? { lat: p.data.lat, lng: p.data.lng } : undefined, "full", Number(p.data.r)), { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    return handleError(e);
  }
}
