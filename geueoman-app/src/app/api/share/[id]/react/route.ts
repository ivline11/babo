import { NextResponse } from "next/server";
import { z } from "zod";
import { bad } from "@/lib/http";
import { react } from "@/services/share";
import { clientHash } from "@/lib/clientHash";

const B = z.object({ hotspotId: z.string().max(60), anonId: z.string().min(8).max(64) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  // One 👍 per place per client (server-side IP+UA hash), not per client-chosen device id.
  const counts = await react(id, p.data.hotspotId, clientHash(req));
  if (!counts) return bad("지금은 반응을 남길 수 없어요", 503);
  return NextResponse.json({ counts });
}
