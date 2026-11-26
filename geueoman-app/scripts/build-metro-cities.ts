/**
 * Checklist N3-1: subway lines outside the capital area — 부산 1~4호선 · 동해선 · 부산김해경전철, 대구 1~3호선,
 * 광주 1호선, 대전 1호선 — added to the same graph files the app already uses.
 *
 * - Stations: Kakao category search SW8 over each city's box in small tiles; the line is the category's last part
 *   ("교통,수송 > 지하철,전철 > 부산1호선"). Counts and coordinates of stations only.
 * - Order along a line: the longest path of the line's minimum spanning tree (stations on a line are each other's
 *   nearest neighbours). A line whose tree branches is reported and skipped (fix by hand).
 * - Minutes between neighbours: 1.06 + 0.94 × km, the same relation the capital-area edges follow (fit on 322
 *   edges, mean error 0.1 min), so the new cities sit in the same graph without a separate scale.
 * - Names: a station name that already exists elsewhere gets its city ("시청(부산)", "교대(대구)"), so 시청 in
 *   Seoul and 시청 in Busan never look like a transfer. Stations with the same name inside one city are one node
 *   (서면 1·2호선 = a transfer, as in Seoul).
 *
 * Writes data/subway/edges.json and data/subway/stations.json (capital-area entries untouched; re-running
 * replaces only the lines listed here). Run: pnpm data:metro-cities (~400 Kakao calls)
 */
import fs from "node:fs";
import path from "node:path";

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

type City = { id: string; short: string; box: [number, number, number, number]; lines: string[] };
/** [south, west, north, east] */
export const CITIES: City[] = [
  { id: "busan", short: "부산", box: [34.98, 128.82, 35.56, 129.38], lines: ["부산1호선", "부산2호선", "부산3호선", "부산4호선", "동해선", "부산김해경전철"] },
  { id: "daegu", short: "대구", box: [35.76, 128.43, 35.96, 128.83], lines: ["대구1호선", "대구2호선", "대구3호선"] },
  { id: "gwangju", short: "광주", box: [35.08, 126.76, 35.22, 126.95], lines: ["광주1호선"] },
  { id: "daejeon", short: "대전", box: [36.28, 127.3, 36.44, 127.47], lines: ["대전1호선"] },
];
const NEW_LINES = new Set(CITIES.flatMap((c) => c.lines));

/** Transfers on foot between stations that keep separate names (minutes incl. the wait). */
const WALK_LINKS: [string, string, number][] = [["동래(동해선)", "동래", 9]];

/**
 * Stations Kakao files under another category (checked against each operator's station list, 2026-11-26):
 * looked up by name and put next to their neighbour. `after: null` = first station of the line.
 */
const MISSING: Record<string, { name: string; after: string | null }[]> = {
  부산1호선: [{ name: "대티", after: "괴정" }],
  동해선: [
    { name: "부전", after: null },
    { name: "재송", after: "부산원동" },
  ],
  대구1호선: [
    { name: "아양교", after: "동구청" },
    { name: "방촌", after: "해안" },
  ],
};

type Doc = { place_name: string; category_name: string; address_name: string; x: string; y: string };
type Raw = { line: string; name: string; lat: number; lng: number; address: string; city: City };
type Station = { name: string; lines: string[]; lat: number; lng: number; district: string; address: string; city?: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const q = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(q));
};

async function tile(s: number, w: number, n: number, e: number): Promise<Doc[]> {
  const out: Doc[] = [];
  for (let page = 1; page <= 3; page++) {
    const p = new URLSearchParams({ category_group_code: "SW8", rect: `${w},${s},${e},${n}`, size: "15", page: String(page) });
    const r = await fetch(`https://dapi.kakao.com/v2/local/search/category.json?${p}`, { headers: { Authorization: `KakaoAK ${KEY}` } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = (await r.json()) as { documents: Doc[]; meta: { is_end: boolean; pageable_count: number } };
    out.push(...d.documents);
    if (d.meta.is_end) break;
    await sleep(60);
  }
  return out;
}

/** "국제금융센터.부산은행역 부산2호선" → "국제금융센터·부산은행". */
const stationName = (placeName: string) => placeName.split(" ")[0].replace(/역$/, "").replace(/\./g, "·");

/** Longest path through the line's minimum spanning tree; null when the tree branches (not a simple line). */
function order(stations: Raw[]): Raw[] | null {
  const n = stations.length;
  if (n < 2) return stations;
  const inTree = new Set([0]);
  const adj: number[][] = stations.map(() => []);
  while (inTree.size < n) {
    let best: [number, number, number] | null = null;
    for (const i of inTree)
      for (let j = 0; j < n; j++) {
        if (inTree.has(j)) continue;
        const d = km(stations[i], stations[j]);
        if (!best || d < best[2]) best = [i, j, d];
      }
    adj[best![0]].push(best![1]);
    adj[best![1]].push(best![0]);
    inTree.add(best![1]);
  }
  if (adj.some((a) => a.length > 2)) return null;
  const end = adj.findIndex((a) => a.length === 1);
  const path = [end];
  while (path.length < n) {
    const last = path[path.length - 1];
    const next = adj[last].find((x) => !path.includes(x));
    if (next === undefined) return null;
    path.push(next);
  }
  return path.map((i) => stations[i]);
}

async function lookup(name: string, line: string, city: City): Promise<Raw | null> {
  const [s, w, n, e] = city.box;
  const p = new URLSearchParams({ query: `${name}역`, rect: `${w},${s},${e},${n}`, size: "15" });
  const r = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${p}`, { headers: { Authorization: `KakaoAK ${KEY}` } });
  if (!r.ok) return null;
  const docs = ((await r.json()) as { documents: Doc[] }).documents.filter((d) => stationName(d.place_name) === name && /지하철|전철|기차|철도/.test(d.category_name));
  const d = docs.find((x) => x.category_name.endsWith(line)) ?? docs[0];
  return d ? { line, name, lat: Number(d.y), lng: Number(d.x), address: d.address_name, city } : null;
}

const minutes = (a: Raw, b: Raw) => Math.round((1.06 + 0.94 * km(a, b)) * 10) / 10;

async function main() {
  const stationsPath = path.join(root, "data/subway/stations.json");
  const edgesPath = path.join(root, "data/subway/edges.json");
  const allStations = JSON.parse(fs.readFileSync(stationsPath, "utf8")) as Station[];
  const allEdges = JSON.parse(fs.readFileSync(edgesPath, "utf8")) as Record<string, string>;
  // Capital area stays as it is; earlier runs of this script are replaced.
  const base = allStations.filter((s) => !s.city);
  const baseNames = new Set(base.map((s) => s.name));

  const raws: Raw[] = [];
  for (const c of CITIES) {
    const [s, w, n, e] = c.box;
    const step = 0.03; // ~3 km tiles: a few stations each, well under Kakao's 45 per query
    for (let lat = s; lat < n; lat += step)
      for (let lng = w; lng < e; lng += step) {
        for (const d of await tile(lat, lng, Math.min(n, lat + step), Math.min(e, lng + step))) {
          const line = d.category_name.split(" > ").slice(-1)[0];
          if (!c.lines.includes(line)) continue;
          raws.push({ line, name: stationName(d.place_name), lat: Number(d.y), lng: Number(d.x), address: d.address_name, city: c });
        }
        await sleep(60);
      }
    console.log(`${c.short}: ${raws.filter((r) => r.city === c).length} station·line hits`);
  }

  // One entry per (line, name); the same name in two cities is two stations.
  const seen = new Map<string, Raw>();
  for (const r of raws) seen.set(`${r.city.id}|${r.line}|${r.name}`, r);
  const uniq = [...seen.values()];

  // Display/graph key: plain name unless it exists in the capital area or in another new city.
  const cityOfName = new Map<string, Set<string>>();
  for (const r of uniq) cityOfName.set(r.name, (cityOfName.get(r.name) ?? new Set()).add(r.city.id));
  // Same name in one city but far apart (부산 1호선 좌천 in 동구 vs 동해선 좌천 in 기장): two stations, not a
  // transfer — the later line's one carries its line name. Real transfers are within a few hundred metres.
  const farTwin = new Set<string>();
  const firstOf = new Map<string, Raw>();
  for (const r of uniq) {
    const k = `${r.city.id}|${r.name}`;
    const f = firstOf.get(k);
    if (!f) firstOf.set(k, r);
    else if (f.line !== r.line && km(f, r) > 1) farTwin.add(`${r.city.id}|${r.line}|${r.name}`);
  }
  const keyOf = (r: Raw) => {
    const base0 = baseNames.has(r.name) || (cityOfName.get(r.name)?.size ?? 0) > 1 ? `${r.name}(${r.city.short})` : r.name;
    return farTwin.has(`${r.city.id}|${r.line}|${r.name}`) ? `${r.name}(${r.line})` : base0;
  };

  const newEdges: Record<string, string> = {};
  const byLine = new Map<string, Raw[]>();
  for (const r of uniq) byLine.set(r.line, [...(byLine.get(r.line) ?? []), r]);
  for (const [line, list] of byLine) {
    const ordered = order(list);
    if (!ordered) {
      console.warn(`⚠ ${line}: stations do not form one line (branch?) — skipped, fix by hand`);
      continue;
    }
    for (const m of MISSING[line] ?? []) {
      if (ordered.some((x) => x.name === m.name)) continue;
      const hit = await lookup(m.name, line, list[0].city);
      if (!hit) {
        console.warn(`⚠ ${line}: ${m.name} not found on Kakao`);
        continue;
      }
      const at = m.after === null ? 0 : ordered.findIndex((x) => x.name === m.after) + 1;
      if (m.after !== null && at === 0) {
        console.warn(`⚠ ${line}: ${m.after} (before ${m.name}) not on the line`);
        continue;
      }
      // The line may have come out reversed: put it on the side whose neighbour is closer.
      if (m.after !== null && at < ordered.length && km(hit, ordered[at]) > km(hit, ordered[at - 1]) * 3) console.warn(`⚠ ${line}: check ${m.name}'s position`);
      if (m.after === null && km(hit, ordered[0]) > km(hit, ordered[ordered.length - 1])) ordered.push(hit);
      else ordered.splice(at, 0, hit);
      uniq.push(hit);
    }
    newEdges[line] = ordered
      .slice(1)
      .map((b, i) => `${keyOf(ordered[i])},${keyOf(b)},${minutes(ordered[i], b)}`)
      .join(";");
    console.log(`${line}: ${ordered.length} stations, ${ordered[0].name} → ${ordered[ordered.length - 1].name}`);
  }

  // Stations: one node per key (transfers inside a city share it), lines merged, position = mean.
  const nodes = new Map<string, Station & { n: number }>();
  for (const r of uniq) {
    if (!newEdges[r.line]) continue;
    const k = keyOf(r);
    const district = r.address.split(" ")[1] ?? "";
    const cur = nodes.get(k);
    if (cur) {
      if (!cur.lines.includes(r.line)) cur.lines.push(r.line);
      cur.lat = (cur.lat * cur.n + r.lat) / (cur.n + 1);
      cur.lng = (cur.lng * cur.n + r.lng) / (cur.n + 1);
      cur.n++;
    } else nodes.set(k, { name: k, lines: [r.line], lat: r.lat, lng: r.lng, district, address: r.address, city: r.city.id, n: 1 });
  }
  const added: Station[] = [...nodes.values()].map(({ n, ...s }) => {
    void n;
    return { ...s, lat: Math.round(s.lat * 1e6) / 1e6, lng: Math.round(s.lng * 1e6) / 1e6 };
  });

  const walk = WALK_LINKS.filter(([a, b]) => nodes.has(a) && nodes.has(b)).map((w) => w.join(",")).join(";");
  const edgesOut = Object.fromEntries([
    ...Object.entries(allEdges).filter(([k]) => !NEW_LINES.has(k) && k !== "도보환승"),
    ...Object.entries(newEdges),
    ...(walk ? [["도보환승", walk]] : []),
  ]);
  fs.writeFileSync(edgesPath, JSON.stringify(edgesOut, null, 1) + "\n");
  fs.writeFileSync(stationsPath, JSON.stringify([...base, ...added], null, 1) + "\n");
  const renamed = added.filter((s) => s.name.includes("(")).map((s) => s.name);
  console.log(`saved ${added.length} stations on ${Object.keys(newEdges).length} lines; with city: ${renamed.join(", ")}`);
}

if (require.main === module) main();
