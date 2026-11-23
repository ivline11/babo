import { NextResponse } from "next/server";
import { z } from "zod";
import { hotspotById, kstClock } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { planService } from "@/services/plan";

const Q = z.object({
  hotspotId: z.string().max(60),
  vibe: z.enum(["any", "date", "drink", "cafe", "food", "walk", "culture", "shop"]).default("any"),
  budget: z.enum(["any", "1", "2", "3", "4", "5"]).default("any"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  age: z.enum(["10", "20", "30", "40+"]).optional(),
  rainy: z.enum(["1"]).optional(),
});

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const h = hotspotById.get(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  const budget = p.data.budget === "any" ? "any" : (Number(p.data.budget) as 1 | 2 | 3 | 4 | 5);
  try {
    return NextResponse.json(await planService(h, p.data.vibe, budget, p.data.date ?? kstClock().date, p.data.age, p.data.rainy === "1"));
  } catch (e) {
    return handleError(e);
  }
}
