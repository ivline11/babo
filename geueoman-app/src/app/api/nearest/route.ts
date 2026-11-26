import { NextResponse } from "next/server";
import { z } from "zod";
import { CONFIG, nearestStations } from "@/engine";
import { stations } from "@/lib/data";
import { bad } from "@/lib/http";
import { nearToken } from "@/services/recommend";
import { originLabel } from "@/lib/origin";

const B = z.object({ lat: z.number().min(33).max(39), lng: z.number().min(124).max(132) });

/**
 * GPS → the closest stations and the walk to each ("신촌+6/이대+11", checklist V5-1).
 * Coordinates are used for this computation only: not logged, not stored.
 */
export async function POST(req: Request) {
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("위치를 확인할 수 없어요");
  if (!stations.length) return bad("현재 위치로 역을 찾을 수 없어요. 역 이름을 입력해 주세요", 503);
  const [n] = nearestStations(stations, p.data.lat, p.data.lng, 1);
  if (n.meters > CONFIG.near.searchMaxMeters) return bad("근처에 지하철역이 없어요", 422);
  const token = nearToken(p.data.lat, p.data.lng);
  return NextResponse.json({ station: n.station, walkMin: Math.round(n.cost), token, label: originLabel(token) });
}
