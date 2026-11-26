/**
 * Station coordinates + district → data/subway/stations.json
 * Uses Kakao Local keyword search restricted to category SW8 (subway station).
 * Needs KAKAO_REST_API_KEY in .env.local. Prints misses for manual fixing (add them to MANUAL below).
 * Run: pnpm data:stations   (then run scripts/fill-hotspot-coords.ts)
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
try { process.loadEnvFile?.(path.join(root, ".env.local")); } catch { /* no .env.local */ }
const KEY = process.env.KAKAO_REST_API_KEY;
if (!KEY) {
  console.error("KAKAO_REST_API_KEY missing (.env.local)");
  process.exit(1);
}

const edges = JSON.parse(fs.readFileSync(path.join(root, "data/subway/edges.json"), "utf8")) as Record<string, string>;
const lines = new Map<string, Set<string>>();
// 도보환승 = walking links (N3), not a line; 부산·대구·광주·대전 come from build-metro-cities.ts.
for (const [line, list] of Object.entries(edges).filter(([l]) => l !== "도보환승")) {
  for (const it of list.split(";")) {
    for (const st of it.split(",").slice(0, 2)) {
      if (!lines.has(st)) lines.set(st, new Set());
      lines.get(st)!.add(line);
    }
  }
}

// Search-name overrides for graph keys Kakao won't match directly.
const QUERY: Record<string, string> = {
  "신촌(경의중앙)": "신촌역 경의중앙선",
  "양평(경의중앙)": "양평역 경의중앙선",
  중앙: "중앙역 안산",
  양평: "양평역 5호선",
  "운동장·송담대": "용인중앙시장역", // renamed station (Everline)
};
// Manual coordinates for persistent misses: name → [lat, lng, district]
const MANUAL: Record<string, [number, number, string]> = {};

type Doc = { place_name: string; x: string; y: string; address_name: string; category_group_code: string };

async function find(name: string): Promise<Doc | null> {
  const q = QUERY[name] ?? `${name}역`;
  const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
  url.searchParams.set("query", q);
  url.searchParams.set("category_group_code", "SW8");
  url.searchParams.set("size", "5");
  const res = await fetch(url, { headers: { Authorization: `KakaoAK ${KEY}` } });
  if (!res.ok) throw new Error(`kakao ${res.status} for ${q}`);
  const body = (await res.json()) as { documents: Doc[] };
  const base = name.replace(/\(.*\)$/, "");
  return body.documents.find((d) => d.place_name.startsWith(`${base}역`)) ?? body.documents[0] ?? null;
}

function district(address: string): string {
  // "서울 마포구 ..." → 마포구, "경기 수원시 팔달구 ..." → 수원시 팔달구 (big cities split by 구), "인천 연수구" → 연수구
  const parts = address.split(" ");
  if (parts[1]?.endsWith("시") && parts[2]?.endsWith("구")) return `${parts[1]} ${parts[2]}`;
  return parts[1] ?? parts[0];
}

async function main() {
  const out: { name: string; lines: string[]; lat: number; lng: number; district: string; address: string }[] = [];
  const misses: string[] = [];
  for (const [name, ls] of lines) {
    if (MANUAL[name]) {
      const [lat, lng, d] = MANUAL[name];
      out.push({ name, lines: [...ls], lat, lng, district: d, address: "" });
      continue;
    }
    const doc = await find(name);
    if (!doc) {
      misses.push(name);
      continue;
    }
    out.push({ name, lines: [...ls], lat: Number(doc.y), lng: Number(doc.x), district: district(doc.address_name), address: doc.address_name });
    await new Promise((r) => setTimeout(r, 60));
  }
  fs.writeFileSync(path.join(root, "data/subway/stations.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(`stations=${out.length} misses=${misses.length}`);
  if (misses.length) console.log("MISSES (add to MANUAL):", misses.join(", "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
