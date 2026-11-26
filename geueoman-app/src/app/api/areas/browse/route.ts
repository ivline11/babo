import { NextResponse } from "next/server";
import stationsJson from "../../../../../data/subway/stations.json";
import { hotspots, hubs } from "@/lib/data";

type Item = { id: string; label: string; kind: "place" | "hub" };
export type AreaTree = { sido: string; cities: { city: string; items: Item[] }[] }[];

// Station addresses say "부산", the 상권 data "부산광역시": one name per region. 광주 is under 전남광주통합특별시 (2026).
const SIDO: Record<string, string> = {
  서울: "서울특별시", 경기: "경기도", 인천: "인천광역시", 충남: "충청남도", 강원: "강원특별자치도", 강원특별자치도: "강원특별자치도",
  부산: "부산광역시", 대구: "대구광역시", 대전: "대전광역시", 광주: "전남광주통합특별시", 경남: "경상남도", 경북: "경상북도", 울산: "울산광역시",
};
const ORDER = ["서울특별시", "경기도", "인천광역시", "부산광역시", "대구광역시", "전남광주통합특별시", "대전광역시", "충청남도", "강원특별자치도", "경상남도", "경상북도", "울산광역시"];
const stationAddr = new Map((stationsJson as { name: string; address?: string }[]).map((s) => [s.name, s.address ?? ""]));
const ko = (a: string, b: string) => a.localeCompare(b, "ko");

/**
 * "만날 곳 정했어" browse (no typing): 도/광역시 → 시 (도) or 구 (광역시) → curated places and 번화가, 가나다순.
 * Generated "○○역 일대" areas are left out (search finds every station).
 */
function build(): AreaTree {
  const tree = new Map<string, Map<string, Item[]>>();
  const add = (sido: string, city: string, item: Item) => {
    if (!sido || !city) return;
    const c = tree.get(sido) ?? new Map<string, Item[]>();
    c.set(city, [...(c.get(city) ?? []), item]);
    tree.set(sido, c);
  };
  for (const h of hotspots) {
    if (h.auto) continue;
    const [sido, city] = (stationAddr.get(h.stations[0]) ?? "").split(" ");
    add(SIDO[sido] ?? sido, city, { id: h.id, label: h.label, kind: "place" });
  }
  for (const h of hubs) add(SIDO[h.sido] ?? h.sido, h.sigungu.split(" ")[0], { id: h.id, label: h.label, kind: "hub" });
  return [...tree.entries()]
    .sort((a, b) => (ORDER.indexOf(a[0]) + 99) % 99 - (ORDER.indexOf(b[0]) + 99) % 99 || ko(a[0], b[0]))
    .map(([sido, cities]) => ({
      sido,
      cities: [...cities.entries()].sort((a, b) => ko(a[0], b[0])).map(([city, items]) => ({ city, items: items.sort((a, b) => ko(a.label, b.label)) })),
    }));
}

const TREE = build();

export async function GET() {
  return NextResponse.json(TREE, { headers: { "Cache-Control": "public, max-age=86400" } });
}
