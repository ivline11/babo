import { VIBE_QUERIES } from "@/engine/types";
import { NextResponse } from "next/server";
import { z } from "zod";
import { areaById } from "@/lib/data";
import { bad, handleError } from "@/lib/http";
import { routesAround } from "@/services/routes";

const TAB = z.enum(["food", "cafe", "drink", "shop", "indoor", "sport", "exp", "outdoor", "culture"]);
const B = z.object({
  hotspotId: z.string().max(60),
  vibe: z.enum(VIBE_QUERIES).default("any"),
  // The places the group picked; only echoed back in the suggested routes, never stored.
  anchors: z
    .array(
      z.object({
        id: z.string().max(80),
        name: z.string().max(80),
        lat: z.number().min(33).max(39),
        lng: z.number().min(124).max(132),
        url: z.string().max(500),
        tab: TAB,
        sub: z.string().max(20).nullable(),
        event: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(3),
  budget: z.enum(["any", "1", "2", "3", "4", "5"]).default("any"),
  age: z.enum(["10", "20", "30", "40+"]).optional(),
  w: z.enum(["now", "weekday_day", "weekday_eve", "weekend_day", "weekend_eve", "custom"]).default("now"),
  t: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
});

export async function POST(req: Request) {
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const h = areaById(p.data.hotspotId);
  if (!h) return bad("장소를 찾을 수 없어요", 404);
  try {
    return NextResponse.json(await routesAround(h, p.data.anchors, {
        vibe: p.data.vibe,
        picks: [],
        age: p.data.age,
        budget: p.data.budget === "any" ? "any" : (Number(p.data.budget) as 1 | 2 | 3 | 4 | 5),
        when: p.data.w,
        at: p.data.t,
      }));
  } catch (e) {
    return handleError(e);
  }
}
