import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { pruneShared } from "@/adapters/cache";
import { warmAreas } from "@/services/warm";

export const maxDuration = 300;

/** Nightly cache warm-up for 1등급 areas (Vercel Cron, `Authorization: Bearer $CRON_SECRET`). */
export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new NextResponse(null, { status: 401 });
  }
  const pruned = await pruneShared();
  return NextResponse.json({ pruned, ...(await warmAreas()) });
}
