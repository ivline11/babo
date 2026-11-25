import { NextResponse } from "next/server";
import { z } from "zod";
import { areaById, kstClock } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { suggestedRoutes } from "@/services/routes";

const Q = z.object({
  hotspotId: z.string().max(60),
  vibe: z.enum(["any", "date", "drink", "cafe", "food", "walk", "culture", "shop"]).default("any"),
  budget: z.enum(["any", "1", "2", "3", "4", "5"]).default("any"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  age: z.enum(["10", "20", "30", "40+"]).optional(),
});

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const h = areaById(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  const budget = p.data.budget === "any" ? "any" : (Number(p.data.budget) as 1 | 2 | 3 | 4 | 5);
  try {
    return NextResponse.json(await suggestedRoutes(h, p.data.vibe, budget, p.data.date ?? kstClock().date, p.data.age), { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    return handleError(e);
  }
}
