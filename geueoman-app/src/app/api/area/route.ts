import { NextResponse } from "next/server";
import { z } from "zod";
import { hotspotById } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { areaService } from "@/services/area";

const Q = z.object({
  hotspotId: z.string().max(60),
  tab: z.enum(["food", "cafe", "drink", "outdoor", "indoor", "culture"]),
  sub: z.string().max(20).optional(),
});

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const h = hotspotById.get(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  try {
    return NextResponse.json(await areaService(h, p.data.tab, p.data.sub), { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    return handleError(e);
  }
}
