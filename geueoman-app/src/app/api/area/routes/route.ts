import { COMPANIONS, VIBE_QUERIES } from "@/engine/types";
import { NextResponse } from "next/server";
import { z } from "zod";
import { areaById } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { suggestedRoutes } from "@/services/routes";
import { parsePicks } from "@/engine/contentRoutes";

const Q = z.object({
  hotspotId: z.string().max(60),
  vibe: z.enum(VIBE_QUERIES).default("any"),
  budget: z.enum(["any", "1", "2", "3", "4", "5"]).default("any"),
  age: z.enum(["10", "20", "30", "40+"]).optional(),
  k: z.string().max(120).optional(),
  w: z.enum(["now", "weekday_day", "weekday_eve", "weekend_day", "weekend_eve", "custom"]).default("now"),
  t: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
  phase: z.enum(["fast", "full"]).default("full"),
  g: z.enum(COMPANIONS).optional(),
});

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const h = areaById(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  const budget = p.data.budget === "any" ? "any" : (Number(p.data.budget) as 1 | 2 | 3 | 4 | 5);
  try {
    return NextResponse.json(await suggestedRoutes(h, { vibe: p.data.vibe, picks: parsePicks(p.data.k), age: p.data.age, budget, when: p.data.w, at: p.data.t, companion: p.data.g }, p.data.phase), { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    return handleError(e);
  }
}
