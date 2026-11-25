/**
 * Checklist V3-1: where each area's 번화가 actually is. For every curated place, loads restaurants/cafés within
 * 1.5 km of its station from 소상공인 상가(상권)정보 (coordinates only, aggregated here, never stored per shop),
 * finds the densest spot on a 100 m grid and keeps its centre and spread.
 * Output: data/districts.json { [hotspotId]: { lat, lng, radiusM, shops, fromStationM } }
 * Run: pnpm data:districts   (resumable; ~3 calls per area; re-run quarterly)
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

type Station = { name: string; lat: number; lng: number };
type Hot = { id: string; label: string; stations: string[]; lat: number | null; lng: number | null };
export type District = { lat: number; lng: number; radiusM: number; shops: number; fromStationM: number };

const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;
const stations = new Map(read<Station[]>("data/subway/stations.json").map((s) => [s.name, s]));
const curated = read<Hot[]>("data/hotspots.json");
const outPath = path.join(root, "data/districts.json");
const out: Record<string, District> = fs.existsSync(outPath) ? read("data/districts.json") : {};

const RADIUS = 1500;
const CELL = 100; // m
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mPerLat = 111_320;

async function page(lat: number, lng: number, pageNo: number): Promise<{ pts: { lat: number; lng: number }[]; total: number }> {
  const u = `https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInRadius?radius=${RADIUS}&cx=${lng}&cy=${lat}&numOfRows=1000&pageNo=${pageNo}&type=json&indsLclsCd=I2&serviceKey=${KEY}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(u);
    if (r.status === 429) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    const text = await r.text();
    if (!text.trim().startsWith("{")) throw new Error(text.slice(0, 120));
    const d = JSON.parse(text);
    if (d.header?.resultCode === "03") return { pts: [], total: 0 };
    if (d.header?.resultCode && d.header.resultCode !== "00") throw new Error(`${d.header.resultCode} ${d.header.resultMsg}`);
    const items: { lat: number; lon: number }[] = d.body?.items ?? [];
    return { pts: items.map((i) => ({ lat: Number(i.lat), lng: Number(i.lon) })), total: Number(d.body?.totalCount ?? items.length) };
  }
  throw new Error("HTTP 429");
}

/** Only a centre this close to the area's own point counts (else a bigger neighbour's 번화가 wins). */
const MAX_SHIFT = 600;

/** Densest 300 m neighbourhood (within MAX_SHIFT of the origin) on a 100 m grid → weighted centre and spread. */
export function densest(pts: { lat: number; lng: number }[], origin: { lat: number; lng: number }, station: { lat: number; lng: number }): District | null {
  if (pts.length < 30) return null;
  const toStation = (lat: number, lng: number) => Math.hypot((lng - station.lng) * mPerLat * Math.cos((station.lat * Math.PI) / 180), (lat - station.lat) * mPerLat);
  const mPerLng = mPerLat * Math.cos((origin.lat * Math.PI) / 180);
  const xy = pts.map((p) => ({ x: (p.lng - origin.lng) * mPerLng, y: (p.lat - origin.lat) * mPerLat }));
  const grid = new Map<string, number>();
  for (const p of xy) {
    const k = `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`;
    grid.set(k, (grid.get(k) ?? 0) + 1);
  }
  let best = { k: "", score: -1 };
  for (const k of grid.keys()) {
    const [cx, cy] = k.split(",").map(Number);
    if (Math.hypot((cx + 0.5) * CELL, (cy + 0.5) * CELL) > MAX_SHIFT) continue;
    let score = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) score += grid.get(`${cx + dx},${cy + dy}`) ?? 0;
    if (score > best.score) best = { k, score };
  }
  const [bx, by] = best.k.split(",").map(Number);
  const near = xy.filter((p) => Math.hypot(p.x - (bx + 0.5) * CELL, p.y - (by + 0.5) * CELL) <= 300);
  const cx = near.reduce((a, p) => a + p.x, 0) / near.length;
  const cy = near.reduce((a, p) => a + p.y, 0) / near.length;
  const dists = xy.map((p) => Math.hypot(p.x - cx, p.y - cy)).filter((d) => d <= 900).sort((a, b) => a - b);
  const r70 = dists[Math.floor(dists.length * 0.7)] ?? 500;
  const lat = Math.round((origin.lat + cy / mPerLat) * 1e6) / 1e6;
  const lng = Math.round((origin.lng + cx / mPerLng) * 1e6) / 1e6;
  return { lat, lng, radiusM: Math.round(Math.max(300, Math.min(1200, r70)) / 10) * 10, shops: near.length, fromStationM: Math.round(toStation(lat, lng)) };
}

async function main() {
  const todo = curated.filter((h) => !out[h.id]);
  console.log(`curated=${curated.length} done=${curated.length - todo.length} todo=${todo.length}`);
  let n = 0;
  for (const h of todo) {
    const st = stations.get(h.stations[0]);
    // The curated point marks the area itself (e.g. 대학로 is not 혜화역's exit); fall back to the station.
    const origin = h.lat != null && h.lng != null ? { lat: h.lat, lng: h.lng } : st ? { lat: st.lat, lng: st.lng } : null;
    if (!origin) continue;
    const station = st ? { lat: st.lat, lng: st.lng } : origin;
    try {
      const first = await page(origin.lat, origin.lng, 1);
      const pts = [...first.pts];
      const pages = Math.min(5, Math.ceil(first.total / 1000));
      for (let p = 2; p <= pages; p++) pts.push(...(await page(origin.lat, origin.lng, p)).pts);
      const d = densest(pts, origin, station);
      if (d) out[h.id] = d;
      if (++n % 10 === 0) fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + "\n");
      console.log(`${h.label}: ${d ? `${d.fromStationM}m from station, r=${d.radiusM}m, ${pts.length} shops` : "too few shops"}`);
    } catch (e) {
      console.error(`${h.label}: ${(e as Error).message}`);
      if (/LIMITED|quota|22|30/.test((e as Error).message)) break;
    }
    await sleep(150);
  }
  fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + "\n");
  console.log(`saved ${Object.keys(out).length} districts → data/districts.json`);
}

if (require.main === module) main();
