import { NextResponse } from "next/server";
import { QuerySchema, zodMessage } from "@/lib/schemas";
import { bad, handleError } from "@/lib/http";
import { recommendService } from "@/services/recommend";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = QuerySchema.safeParse(body);
  if (!parsed.success) return bad(zodMessage(parsed.error));
  try {
    return NextResponse.json(await recommendService(parsed.data));
  } catch (e) {
    return handleError(e);
  }
}
