import { NextResponse } from "next/server";
import { QuerySchema, zodMessage } from "@/lib/schemas";
import { bad, handleError } from "@/lib/http";
import { recommendService } from "@/services/recommend";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = QuerySchema.safeParse(body);
  if (!parsed.success) return bad(zodMessage(parsed.error));
  try {
    const phase = new URL(req.url).searchParams.get("phase") === "fast" ? "fast" : "full";
    return NextResponse.json(await recommendService(parsed.data, phase));
  } catch (e) {
    return handleError(e);
  }
}
