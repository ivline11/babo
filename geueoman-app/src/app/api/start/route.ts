import { NextResponse } from "next/server";
import { z } from "zod";
import { CONFIG, nearestStations } from "@/engine";
import { lookupStart } from "@/adapters/kakaoLocal";
import { stations } from "@/lib/data";
import { bad } from "@/lib/http";
import { nearToken } from "@/services/recommend";
import { originLabel } from "@/lib/origin";

const Q = z.string().trim().min(2, "두 글자 이상 입력해 주세요").max(60);

/**
 * V5-1: "○○아파트", "회사 이름", a street address → candidates with the stations people would walk to.
 * The response carries names, the address line and station tokens only. Nothing is logged or stored.
 */
export async function GET(req: Request) {
  const p = Q.safeParse(new URL(req.url).searchParams.get("q") ?? "");
  if (!p.success) return bad(p.error.issues[0]?.message ?? "입력한 내용을 다시 확인해 주세요");
  if (!stations.length) return bad("지금은 역 이름으로만 찾을 수 있어요", 503);
  const found = await lookupStart(p.data);
  const items = found
    .map((f) => {
      const [n] = nearestStations(stations, f.lat, f.lng, 1);
      if (!n || n.meters > CONFIG.near.searchMaxMeters) return null;
      const token = nearToken(f.lat, f.lng);
      return { name: f.name, address: f.address, token, label: originLabel(token), walkMin: Math.round(n.cost) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .slice(0, 8);
  return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
}
