/**
 * Roadmap stage 20 — per-station restaurant mix from 소상공인시장진흥공단 상가(상권)정보.
 * One call per destination station (food stores within 500 m, up to 1,000). Stores only aggregates
 * (counts per sub-category), never store records. Collected by script, NEVER at runtime (daily quota).
 * Re-run quarterly. Resumable. Output: data/station-commerce.json
 * Run: pnpm data:commerce
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
try { process.loadEnvFile?.(path.join(root, ".env.local")); } catch { /* no .env.local */ }
const KEY = process.env.DATA_GO_KR_KEY || process.env.TOUR_API_KEY;
if (!KEY) {
  console.error("DATA_GO_KR_KEY missing (.env.local)");
  process.exit(1);
}

type Station = { name: string; lat: number; lng: number };
const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;
const stations = read<Station[]>("data/subway/stations.json");
const curated = read<{ stations: string[] }[]>("data/hotspots.json");
const auto = read<{ stations: string[] }[]>("data/hotspots.auto.json");
const wanted = new Set([...curated, ...auto].map((h) => h.stations[0]));

const outPath = path.join(root, "data/station-commerce.json");
const out: Record<string, { total: number; mix: Record<string, number> }> = fs.existsSync(outPath) ? read(outPath.replace(root + "/", "")) : {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchMix(s: Station) {
  const u = `https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInRadius?radius=500&cx=${s.lng}&cy=${s.lat}&numOfRows=1000&pageNo=1&type=json&indsLclsCd=I2&serviceKey=${KEY}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(u);
    if (r.status === 429) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    if (!text.trim().startsWith("{")) throw new Error(text.slice(0, 120)); // quota/auth errors come back as XML
    const d = JSON.parse(text);
    if (d.header?.resultCode && d.header.resultCode !== "00") {
      if (d.header.resultCode === "03") return { total: 0, mix: {} }; // no data
      throw new Error(`${d.header.resultCode} ${d.header.resultMsg}`);
    }
    const items: { indsSclsNm: string }[] = d.body?.items ?? [];
    const mix: Record<string, number> = {};
    for (const i of items) mix[i.indsSclsNm] = (mix[i.indsSclsNm] ?? 0) + 1;
    return { total: Number(d.body?.totalCount ?? items.length), mix };
  }
  throw new Error("HTTP 429 (rate limit)");
}

async function main() {
  const todo = stations.filter((s) => wanted.has(s.name) && !out[s.name]);
  console.log(`destination stations=${wanted.size} done=${wanted.size - todo.length} todo=${todo.length}`);
  let n = 0;
  for (const s of todo) {
    try {
      out[s.name] = await fetchMix(s);
    } catch (e) {
      console.warn(`stop at ${s.name}: ${(e as Error).message}`);
      break; // likely the daily quota — re-run tomorrow, it resumes
    }
    if (++n % 25 === 0) {
      fs.writeFileSync(outPath, JSON.stringify(out));
      console.log(`  ${n}/${todo.length}`);
    }
    await sleep(400);
  }
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(outPath, JSON.stringify(sorted) + "\n");
  console.log(`stations with commerce data: ${Object.keys(sorted).length}/${wanted.size}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
