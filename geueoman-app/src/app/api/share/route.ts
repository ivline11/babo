import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { bad, handleError } from "@/lib/http";
import { createShare } from "@/services/share";
import { clientHash } from "@/lib/clientHash";

const B = z.object({
  queryId: z.string().min(4).max(800),
  selectedHotspotIds: z.array(z.string().max(60)).min(1).max(3),
  viaDart: z.boolean().default(false),
  anonId: z.string().max(64).optional(),
});

export async function POST(req: Request) {
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("공유할 장소를 골라 주세요");
  try {
    const r = await createShare({ queryId: p.data.queryId, hotspotIds: p.data.selectedHotspotIds, viaDart: p.data.viaDart, anonId: p.data.anonId, clientHash: clientHash(req) });
    if ("error" in r) return bad(r.error!);
    return NextResponse.json({ shareId: r.shareId, url: `${env.siteUrl}/s/${r.shareId}` });
  } catch (e) {
    return handleError(e);
  }
}
