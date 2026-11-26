import { NextResponse } from "next/server";
import stationsJson from "../../../../../data/subway/stations.json";
import tiersJson from "../../../../../data/dest-tiers.json";
import { areaIdForStation, hotspots, hubs } from "@/lib/data";
import { LINE_STATIONS, regionOfLine, regionOfStation, REGION_LABEL, type MetroRegion } from "@/lib/lines";

type Item = { id: string; label: string; kind: "place" | "hub" | "station"; hint?: string };
export type AreaBrowse = {
  region: MetroRegion;
  label: string;
  /** 1등급: the places people meet at most (홍대·성수 / 서면·해운대 …). */
  top: Item[];
  /** Every other named 번화가 (curated places and 번화가 away from stations), by 구/시. */
  areas: { city: string; items: Item[] }[];
  /** Every station, by line in route order. */
  lines: { line: string; stations: Item[] }[];
}[];

const REGIONS: MetroRegion[] = ["capital", "busan", "daegu", "gwangju", "daejeon"];
const cityOf = new Map((stationsJson as { name: string; district?: string }[]).map((s) => [s.name, s.district ?? ""]));
const ko = (a: string, b: string) => a.localeCompare(b, "ko");
/** 1등급 in the order the tier list names them (most famous first: 홍대, 연남동, 성수 …). */
const tierOrder = new Map(Object.keys((tiersJson as { tier1: Record<string, string> }).tier1).map((id, i) => [id, i]));

/**
 * "만날 곳 정했어" without typing (owner 2026-11-26: "역을 비롯해서 번화가 목록 쫙 다"): per 지역, the 1등급 번화가,
 * then every other 번화가 by 구/시, then every station by line. Generated "○○역 일대" areas show up as their station.
 */
function build(): AreaBrowse {
  return REGIONS.map((region) => {
    const inRegion = (station: string) => regionOfStation(station) === region;
    const named = hotspots.filter((h) => !h.auto && inRegion(h.stations[0]));
    const top = named
      .filter((h) => h.destTier === 1)
      .sort((a, b) => (tierOrder.get(a.id) ?? 999) - (tierOrder.get(b.id) ?? 999) || ko(a.label, b.label))
      .map((h) => ({ id: h.id, label: h.label, kind: "place" as const, hint: h.district }));
    const byCity = new Map<string, Item[]>();
    const add = (city: string, item: Item) => city && byCity.set(city, [...(byCity.get(city) ?? []), item]);
    for (const h of named) if (h.destTier !== 1) add(h.district, { id: h.id, label: h.label, kind: "place" });
    for (const h of hubs) if (inRegion(h.station)) add(h.sigungu.split(" ").slice(-1)[0], { id: h.id, label: h.label, kind: "hub" });
    const areas = [...byCity.entries()].sort((a, b) => ko(a[0], b[0])).map(([city, items]) => ({ city, items: items.sort((a, b) => ko(a.label, b.label)) }));
    const lines = [...LINE_STATIONS.entries()]
      .filter(([line]) => regionOfLine(line) === region)
      .map(([line, sts]) => ({ line, stations: sts.map((s) => ({ id: areaIdForStation(s), label: s, kind: "station" as const, hint: cityOf.get(s) })) }));
    return { region, label: REGION_LABEL[region], top, areas, lines };
  }).filter((r) => r.top.length || r.areas.length || r.lines.length);
}

const TREE = build();

export async function GET() {
  return NextResponse.json(TREE, { headers: { "Cache-Control": "public, max-age=86400" } });
}
