import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { bad, handleError } from "@/lib/http";
import { createShare } from "@/services/share";
import { clientHash } from "@/lib/clientHash";

const B = z.object({
  /** Optional for a route shared without stations. */
  queryId: z.string().min(4).max(800).optional(),
  selectedHotspotIds: z.array(z.string().max(60)).min(1).max(3),
  viaDart: z.boolean().default(false),
  anonId: z.string().max(64).optional(),
  /** User-built route for a single place (checklist v2 C4). Only Kakao place links are accepted. */
  route: z
    .array(
      z.object({
        label: z.string().max(20),
        name: z.string().min(1).max(80),
        lat: z.number().min(33).max(39),
        lng: z.number().min(124).max(132),
        // Kakao place links, or (for 행사 stops) an event page; the server re-checks both against its own data.
        url: z.string().max(500).url(),
        at: z.string().max(12).optional(),
        walkMin: z.number().int().min(0).max(120).optional(),
      }),
    )
    .min(1)
    .max(8)
    .optional(),
});

export async function POST(req: Request) {
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("공유할 장소를 골라 주세요");
  try {
    const r = await createShare({ queryId: p.data.queryId, hotspotIds: p.data.selectedHotspotIds, viaDart: p.data.viaDart, anonId: p.data.anonId, clientHash: clientHash(req), route: p.data.route });
    if ("error" in r) return bad(r.error!);
    return NextResponse.json({ shareId: r.shareId, url: `${env.siteUrl}/s/${r.shareId}` });
  } catch (e) {
    return handleError(e);
  }
}
