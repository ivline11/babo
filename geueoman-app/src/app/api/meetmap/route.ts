import { VIBE_QUERIES } from "@/engine/types";
import { NextResponse } from "next/server";
import { z } from "zod";
import { bad } from "@/lib/http";
import { meetMapService } from "@/services/meetmap";

const Q = z.object({
  range: z.enum(["week", "month", "all"]).default("week"),
  vibe: z.enum(VIBE_QUERIES).default("any"),
});

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  return NextResponse.json(await meetMapService(p.data.range, p.data.vibe), { headers: { "Cache-Control": "public, s-maxage=300" } });
}
