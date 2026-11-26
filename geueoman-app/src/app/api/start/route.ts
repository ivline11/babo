import { NextResponse } from "next/server";
import { z } from "zod";
import { CONFIG, nearestStations } from "@/engine";
import { lookupStart } from "@/adapters/kakaoLocal";
import { stations } from "@/lib/data";
import { bad } from "@/lib/http";
import { nearToken } from "@/services/recommend";
import { originLabel } from "@/lib/origin";
import { clientHash } from "@/lib/clientHash";
import { allowRequest } from "@/lib/rateLimit";

/** Same query again within 10 min (people retype while choosing): answered from memory, never from the shared DB
 * cache — a start can be someone's home address. */
const recent = new Map<string, { at: number; items: unknown[] }>();
const RECENT_MS = 10 * 60_000;

const Q = z.string().trim().min(2, "두 글자 이상 입력해 주세요").max(60);

/**
 * V5-1: "○○아파트", "회사 이름", a street address → candidates with the stations people would walk to.
 * The response carries names, the address line and station tokens only. Nothing is logged or stored.
 */
export async function GET(req: Request) {
  const p = Q.safeParse(new URL(req.url).searchParams.get("q") ?? "");
  if (!p.success) return bad(p.error.issues[0]?.message ?? "입력한 내용을 다시 확인해 주세요");
  if (!stations.length) return bad("지금은 역 이름으로만 찾을 수 있어요", 503);
  const hit = recent.get(p.data);
  if (hit && Date.now() - hit.at < RECENT_MS) return NextResponse.json({ items: hit.items }, { headers: { "cache-control": "no-store" } });
  // Each lookup is 2 Kakao calls: 30 a minute per client is plenty for typing, and keeps one client from using
  // up the app's daily Kakao budget.
  if (!allowRequest(`start:${clientHash(req)}`, 30, 60_000)) return bad("잠시 후 다시 찾아 주세요", 429);
  const found = await lookupStart(p.data);
  const items = found
    .map((f) => {
      const [n] = nearestStations(stations, f.lat, f.lng, 1);
      if (!n || n.meters > CONFIG.near.searchMaxMeters) return null;
      const token = nearToken(f.lat, f.lng);
      // The spot (~100 m) goes back to the person who typed it, for real routes from there (N2). Never stored.
      const spot = { lat: Math.round(f.lat * 1000) / 1000, lng: Math.round(f.lng * 1000) / 1000 };
      return { name: f.name, address: f.address, token, label: originLabel(token), walkMin: Math.round(n.cost), spot };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .slice(0, 8);
  if (recent.size > 500) recent.clear();
  recent.set(p.data, { at: Date.now(), items });
  return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
}
