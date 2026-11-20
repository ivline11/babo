import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { runEventsJob } from "@/services/eventsJob";

export const maxDuration = 300;

/** Daily events job (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`). */
export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new NextResponse(null, { status: 401 });
  }
  return NextResponse.json(await runEventsJob());
}
