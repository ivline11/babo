/**
 * Checklist V6-6: how much of each content there is around every recommendable area (방탈출 12, 노래방 31 …).
 * Kakao keyword search with the chip's own query within 1 km of the area's 번화가 centre (else the area point), up to
 * 45 results (Kakao's cap), counting only places whose category really is that chip (the same `match` the area
 * screen uses — keyword search alone also returns ordinary cafés for "보드게임카페"). 45 means "45 or more".
 * Only the number is kept: no Kakao place records (same rule as data/station-profile.json). Output: data/content-counts.json { areaId: { "indoor.escape": 12, … } }.
 * Run: pnpm data:content (resumable, ~13,000 calls; quarterly with data:refresh)
 */
import fs from "node:fs";
import path from "node:path";
import { AREA_TABS } from "../src/engine/area";
import { CONTENT_COUNT_CHIPS } from "../src/engine/content";

const root = path.resolve(__dirname, "..");
try {
  process.loadEnvFile?.(path.join(root, ".env.local"));
} catch {
  /* no .env.local */
}
const KEY = process.env.KAKAO_REST_API_KEY;
if (!KEY) {
  console.error("KAKAO_REST_API_KEY missing (.env.local)");
  process.exit(1);
}
const RADIUS = 1000;
const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;
type Area = { id: string; lat: number; lng: number };
const areas = [...read<Area[]>("data/hotspots.json"), ...read<Area[]>("data/hotspots.auto.json")];
const districts = read<Record<string, { lat: number; lng: number }>>("data/districts.json");
const outPath = path.join(root, "data/content-counts.json");
// v2 counts (category-matched) replace the loose v1 totals: start over unless the file is already v2.
const prev = fs.existsSync(outPath) ? read<Record<string, Record<string, number>>>("data/content-counts.json") : {};
const out: Record<string, Record<string, number>> = !process.argv.includes("--fresh") && prev["_v"]?.v === 2 ? prev : { _v: { v: 2 } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const chips = CONTENT_COUNT_CHIPS.map((k) => {
  const [tab, sub] = k.split(".");
  const q = AREA_TABS.find((t) => t.id === tab)!.subs.find((s) => s.id === sub)!.query;
  if (q.kind !== "keyword") throw new Error(`${k}: chip counts need a keyword query`);
  const chip = AREA_TABS.find((t) => t.id === tab)!.subs.find((s) => s.id === sub)!;
  return { k, q, match: chip.match };
});

type Doc = { category_name: string };
async function page(lat: number, lng: number, keyword: string, code: string | undefined, n: number): Promise<{ docs: Doc[]; end: boolean }> {
  const p = new URLSearchParams({ query: keyword, x: String(lng), y: String(lat), radius: String(RADIUS), size: "15", page: String(n) });
  if (code) p.set("category_group_code", code);
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${p}`, { headers: { Authorization: `KakaoAK ${KEY}` } });
    if (r.status === 429) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = (await r.json()) as { documents: Doc[]; meta: { is_end: boolean } };
    return { docs: d.documents, end: d.meta.is_end };
  }
  throw new Error("HTTP 429");
}

/** Places of this chip near the point (0..45): only those whose Kakao category matches the chip. */
async function count(lat: number, lng: number, c: (typeof chips)[number]): Promise<number> {
  let n = 0;
  for (let i = 1; i <= 3; i++) {
    const { docs, end } = await page(lat, lng, c.q.keyword, c.q.code, i);
    n += docs.filter((d) => c.match.test(d.category_name)).length;
    if (end) break;
    await sleep(40);
  }
  return n;
}

async function one(a: Area) {
  const have = out[a.id] ?? {};
  const c0 = districts[a.id] ?? a;
  for (const c of chips.filter((x) => !(x.k in have))) {
    have[c.k] = await count(c0.lat, c0.lng, c);
    await sleep(40);
  }
  out[a.id] = have;
}

async function main() {
  const todo = areas.filter((a) => chips.some((c) => !(c.k in (out[a.id] ?? {}))));
  console.log(`${todo.length} areas to count`);
  let i = 0;
  let n = 0;
  // Three areas at a time (~15 calls/s, well inside Kakao's limits).
  const worker = async () => {
    while (i < todo.length) {
      const a = todo[i++];
      try {
        await one(a);
      } catch (e) {
        console.error(`${a.id}: ${(e as Error).message}`);
        continue;
      }
      if (++n % 20 === 0) {
        fs.writeFileSync(outPath, JSON.stringify(out));
        console.log(`${n} areas`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  // Stable, readable file: areas and chips in a fixed order.
  const ids = Object.keys(out).filter((id) => id !== "_v").sort();
  const sorted = { _v: { v: 2 }, ...Object.fromEntries(ids.map((id) => [id, Object.fromEntries(CONTENT_COUNT_CHIPS.filter((k) => k in out[id]).map((k) => [k, out[id][k]]))])) };
  fs.writeFileSync(outPath, JSON.stringify(sorted, null, 0).replace(/\},"/g, '},\n"') + "\n");
  console.log(`saved ${ids.length} areas × ${chips.length} chips → data/content-counts.json`);
}

if (require.main === module) main();
