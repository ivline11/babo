import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveStationName } from "@/engine";
import { getGraph, hotspotById } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { routeDetailService } from "@/services/plan";

const Q = z.object({ hotspotId: z.string().max(60), origins: z.string().max(300), mode: z.enum(["subway", "all"]).default("subway") });

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const h = hotspotById.get(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  const origins = p.data.origins.split(",").slice(0, 8).map((o) => resolveStationName(getGraph(), o.replace(/ 근처$/, "")));
  if (origins.some((o) => !o)) return bad("출발역을 확인해 주세요");
  try {
    return NextResponse.json({ routes: await routeDetailService(h, origins as string[], p.data.mode) });
  } catch (e) {
    return handleError(e);
  }
}
