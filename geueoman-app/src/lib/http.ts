import { NextResponse } from "next/server";
import { EngineError } from "@/engine";

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function handleError(e: unknown) {
  if (e instanceof EngineError) return bad(e.message, 422);
  console.error("[api]", (e as Error)?.message);
  return bad("잠깐 문제가 생겼어요. 조금 있다 다시 해 주세요", 500);
}
