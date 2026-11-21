/**
 * Station-area profile: how many restaurants, cafes, bars, sights, culture venues, parks and shops
 * are within 500 m of each of the 640 stations (Kakao Local `meta.total_count`).
 * Only counts are stored — never Kakao place records (storage policy, CLAUDE.md §6.4).
 * Output: data/station-profile.json. Resumable: stations already in the file are skipped.
 * Run: pnpm tsx scripts/build-station-profiles.ts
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

const RADIUS = 500;
type Station = { name: string; lat: number; lng: number };
export type Profile = { food: number; cafe: number; sight: number; culture: number; bar: number; park: number; shop: number };

const stations = JSON.parse(fs.readFileSync(path.join(root, "data/subway/stations.json"), "utf8")) as Station[];
const outPath = path.join(root, "data/station-profile.json");
const out: Record<string, Profile> = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : {};

async function count(kind: "category" | "keyword", value: string, s: Station): Promise<number> {
  const u = new URL(`https://dapi.kakao.com/v2/local/search/${kind}.json`);
  if (kind === "category") u.searchParams.set("category_group_code", value);
  else u.searchParams.set("query", value);
  u.searchParams.set("x", String(s.lng));
  u.searchParams.set("y", String(s.lat));
  u.searchParams.set("radius", String(RADIUS));
  u.searchParams.set("size", "1");
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(u, { headers: { Authorization: `KakaoAK ${KEY}` } });
    if (r.ok) return ((await r.json()) as { meta: { total_count: number } }).meta.total_count;
    if (r.status === 429) await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
    else throw new Error(`kakao ${r.status}`);
  }
  throw new Error("kakao 429 (rate limit)");
}

async function profile(s: Station): Promise<Profile> {
  const [food, cafe, sight, culture, bar, park, shop] = await Promise.all([
    count("category", "FD6", s),
    count("category", "CE7", s),
    count("category", "AT4", s),
    count("category", "CT1", s),
    count("keyword", "술집", s),
    count("keyword", "공원", s),
    count("keyword", "쇼핑", s),
  ]);
  return { food, cafe, sight, culture, bar, park, shop };
}

async function main() {
  const todo = stations.filter((s) => !out[s.name]);
  console.log(`stations=${stations.length} done=${stations.length - todo.length} todo=${todo.length}`);
  const CONCURRENCY = 4;
  let i = 0;
  async function worker() {
    while (i < todo.length) {
      const s = todo[i++];
      try {
        out[s.name] = await profile(s);
      } catch (e) {
        console.warn(`skip ${s.name}: ${(e as Error).message}`);
      }
      if (Object.keys(out).length % 40 === 0) fs.writeFileSync(outPath, JSON.stringify(out));
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(outPath, JSON.stringify(sorted, null, 0) + "\n");
  console.log(`profiles=${Object.keys(sorted).length}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
