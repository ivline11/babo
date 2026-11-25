/**
 * Checklist V4 번화가 업데이트: named 번화가 that are not tied to a station (천안 신부동, 수원 인계동 안쪽 …).
 * Source: 소상공인 "주요상권" areas (name, 시군구, boundary) + the number of restaurants/cafés inside each.
 * Keeps areas with ≥ MIN_SHOPS food/café shops, labels them "동 · 대표 지점", and records the nearest station.
 * Areas already covered by a computed 번화가 (data/districts.json, within 400 m) are skipped.
 * Output: data/hubs.json (sorted by shops). Run: pnpm data:hubs (resumable, ~650 calls)
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
try {
  process.loadEnvFile?.(path.join(root, ".env.local"));
} catch {
  /* no .env.local */
}
const KEY = process.env.DATA_GO_KR_KEY || process.env.TOUR_API_KEY;
if (!KEY) {
  console.error("DATA_GO_KR_KEY missing (.env.local)");
  process.exit(1);
}

/** 서울 · 경기 · 인천 · 충남(천안·아산) · 강원(춘천): where the app's subway graph reaches. */
const SIDO = ["11", "41", "28", "44", "51"];
const MIN_SHOPS = 100;

export type Hub = {
  id: string;
  label: string;
  name: string;
  sido: string;
  sigungu: string;
  dong: string;
  /** 법정동 (신부동), searched together with the 행정동 (신안동). */
  ldong: string;
  lat: number;
  lng: number;
  radiusM: number;
  shops: number;
  station: string;
  stationM: number;
};

type Zone = { trarNo: string; mainTrarNm: string; ctprvnNm: string; signguNm: string; trarArea: number; coords: string };
type Station = { name: string; lat: number; lng: number };

const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;
const stations = read<Station[]>("data/subway/stations.json");
const districts = Object.values(read<Record<string, { lat: number; lng: number }>>("data/districts.json"));
const outPath = path.join(root, "data/hubs.json");
const cachePath = path.join(root, "data/.hubs-cache.json"); // per-zone results, so a re-run resumes
const cache: Record<string, { shops: number; dong: string; ldong?: string } | null> = fs.existsSync(cachePath) ? read("data/.hubs-cache.json") : {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const dist = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const s = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(s));
};

async function api<T>(url: string): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url);
    if (r.status === 429) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    const text = await r.text();
    if (!text.trim().startsWith("{")) throw new Error(text.slice(0, 120));
    return JSON.parse(text) as T;
  }
  throw new Error("HTTP 429");
}

/** Centroid of the polygon's points (good enough for a few-hundred-metre area). */
function centroid(wkt: string): { lat: number; lng: number } {
  const nums = [...wkt.matchAll(/(-?\d+\.\d+) (-?\d+\.\d+)/g)].map((m) => ({ lng: Number(m[1]), lat: Number(m[2]) }));
  return { lat: nums.reduce((a, p) => a + p.lat, 0) / nums.length, lng: nums.reduce((a, p) => a + p.lng, 0) / nums.length };
}

/** "삼양사거리역1번 출구" → "삼양사거리역" (exit numbers say nothing to people). */
const cleanName = (n: string) => n.replace(/\s*\d+번\s*출구$/, "").replace(/\s*(정류장|교차로)$/, "").trim();

async function main() {
  const zones: Zone[] = [];
  for (const code of SIDO) {
    const d = await api<{ body: { items: Zone[] } }>(
      `https://apis.data.go.kr/B553077/api/open/sdsc2/storeZoneInAdmi?divId=ctprvnCd&key=${code}&type=json&numOfRows=1000&pageNo=1&serviceKey=${KEY}`,
    );
    zones.push(...(d.body.items ?? []));
  }
  console.log(`zones=${zones.length} cached=${Object.keys(cache).length}`);
  let n = 0;
  for (const z of zones) {
    const prev = cache[z.trarNo];
    // Done, unless it is a 번화가 still missing its legal-dong name (신부동 lives in 신안동).
    if (z.trarNo in cache && !(prev && prev.shops >= MIN_SHOPS && prev.ldong === undefined)) continue;
    try {
      const d = await api<{ body: { totalCount?: number; items?: { adongNm?: string; ldongNm?: string }[] } }>(
        `https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInArea?key=${z.trarNo}&indsLclsCd=I2&numOfRows=1&pageNo=1&type=json&serviceKey=${KEY}`,
      );
      const it = d.body.items?.[0];
      cache[z.trarNo] = { shops: Number(d.body.totalCount ?? 0), dong: it?.adongNm || it?.ldongNm || "", ldong: it?.ldongNm ?? "" };
    } catch (e) {
      const m = (e as Error).message;
      if (/LIMITED|quota/i.test(m)) break;
      cache[z.trarNo] = null;
    }
    if (++n % 25 === 0) {
      fs.writeFileSync(cachePath, JSON.stringify(cache));
      console.log(`${n} counted`);
    }
    await sleep(80);
  }
  fs.writeFileSync(cachePath, JSON.stringify(cache));

  const hubs: Hub[] = [];
  for (const z of zones) {
    const c = cache[z.trarNo];
    if (!c || c.shops < MIN_SHOPS) continue;
    const p = centroid(z.coords);
    if (districts.some((d) => dist(d, p) < 400)) continue; // already a computed 번화가
    const near = stations.map((s) => ({ s, m: dist(s, p) })).sort((a, b) => a.m - b.m)[0];
    const name = cleanName(z.mainTrarNm);
    const sigungu = z.signguNm;
    hubs.push({
      id: `hub-${z.trarNo}`,
      // Prefer the legal 동 people say (신부동) over the administrative one (신안동).
      label: (c.ldong || c.dong) ? `${(c.ldong || c.dong).replace(/제?\d+동$/, "동")} · ${name}` : name,
      name,
      sido: z.ctprvnNm,
      sigungu,
      dong: c.dong,
      ldong: c.ldong ?? "",
      lat: Math.round(p.lat * 1e6) / 1e6,
      lng: Math.round(p.lng * 1e6) / 1e6,
      radiusM: Math.round(Math.max(250, Math.min(1200, Math.sqrt(z.trarArea / Math.PI) * 1.3)) / 10) * 10,
      shops: c.shops,
      station: near.s.name,
      stationM: Math.round(near.m),
    });
  }
  hubs.sort((a, b) => b.shops - a.shops);
  fs.writeFileSync(outPath, JSON.stringify(hubs, null, 1) + "\n");
  console.log(`saved ${hubs.length} hubs (≥${MIN_SHOPS} food/café shops, not already covered) → data/hubs.json`);
}

if (require.main === module) main();
