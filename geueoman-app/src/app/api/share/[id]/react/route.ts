import { NextResponse } from "next/server";
import { z } from "zod";
import { bad } from "@/lib/http";
import { react } from "@/services/share";

const B = z.object({ hotspotId: z.string().max(60), anonId: z.string().min(8).max(64) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("입력값을 확인해 주세요");
  const counts = await react(id, p.data.hotspotId, p.data.anonId);
  if (!counts) return bad("지금은 반응을 남길 수 없어요", 503);
  return NextResponse.json({ counts });
}
