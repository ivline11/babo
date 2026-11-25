import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { runEventsJob } from "@/services/eventsJob";
import { db } from "@/lib/supabase";

export const maxDuration = 300;

/** Daily events job (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`). */
export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new NextResponse(null, { status: 401 });
  }
  const events = await runEventsJob();
  // Analytics are anonymous but kept no longer than needed: 90 days (checklist E10).
  const client = db();
  const cutoff = new Date(Date.now() - 90 * 864e5).toISOString();
  const pruned = client ? await client.from("analytics").delete().lt("created_at", cutoff) : null;
  return NextResponse.json({ ...events, analyticsPruned: pruned ? !pruned.error : false });
}
