/**
 * Roadmap §16 stage 1: every station area with enough to do becomes a candidate.
 * Input: data/station-profile.json (Kakao counts), data/subway/stations.json, data/hotspots.json (curated).
 * Output:
 *  - data/hotspots.auto.json — generated candidates (never hand-edit; re-run this script)
 *  - data/hotspots.json      — only entries with `curated: false` (old landing defaults) get profile-based vibes/crowd
 * Curated entries always win. Run: pnpm data:auto-hotspots
 */
import fs from "node:fs";
import path from "node:path";
import { deriveTags, haversineKm, isDestination, makeRanker, regionOf, type Profile } from "../src/lib/stationTags";

const root = path.resolve(__dirname, "..");
const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;

type Station = { name: string; lat: number; lng: number; district: string; address: string };
type Hotspot = Record<string, unknown> & {
  id: string; name: string; label: string; stations: string[]; lat: number; lng: number;
  region: string; district: string; vibes: string[]; baseCrowd: number; curated?: boolean; alternatives: string[];
};

const profiles = read<Record<string, Profile>>("data/station-profile.json");
const stations = read<Station[]>("data/subway/stations.json");
const curated = read<Hotspot[]>("data/hotspots.json");
const stByName = new Map(stations.map((s) => [s.name, s]));
// Same reference pool as src/lib/data.ts: capital-area stations, so new cities don't move existing tags.
const capital = new Set(read<{ name: string; city?: string }[]>("data/subway/stations.json").filter((s) => !s.city).map((s) => s.name));
const rank = makeRanker(Object.entries(profiles).filter(([n]) => capital.has(n)).map(([, p]) => p));

// 1) Re-tag the landing defaults (curated:false) from real counts.
let retagged = 0;
for (const h of curated) {
  if (h.curated !== false) continue;
  const p = profiles[h.stations[0]];
  if (!p) continue;
  const t = deriveTags(p, rank);
  h.vibes = t.vibes;
  h.baseCrowd = t.baseCrowd;
  h.tagSource = "profile";
  retagged++;
}

// 2) New candidates for every other station area with enough places, richest first.
const MIN_GAP_KM = 0.4; // skip areas that overlap an existing candidate
const taken: { lat: number; lng: number }[] = curated.map((h) => ({ lat: h.lat, lng: h.lng }));
const curatedStations = new Set(curated.flatMap((h) => h.stations));
const auto: Hotspot[] = [];
const ranked = stations
  .filter((s) => profiles[s.name] && !curatedStations.has(s.name) && isDestination(profiles[s.name]))
  .sort((a, b) => profiles[b.name].food + profiles[b.name].cafe - (profiles[a.name].food + profiles[a.name].cafe));
let skippedNear = 0;
for (const s of ranked) {
  if (taken.some((t) => haversineKm(t, s) < MIN_GAP_KM)) {
    skippedNear++;
    continue;
  }
  const t = deriveTags(profiles[s.name], rank);
  auto.push({
    id: `st-${s.name}`,
    name: `${s.name}역 일대`,
    label: s.name,
    stations: [s.name],
    lat: s.lat,
    lng: s.lng,
    region: regionOf(s.address),
    district: s.district,
    vibes: t.vibes,
    priceLevel: 2, // refined in roadmap stage 2 (상권 업종 구성)
    ageBias: { "10": 0.5, "20": 0.5, "30": 0.5, "40+": 0.5 },
    baseCrowd: t.baseCrowd,
    alternatives: [],
    auto: true,
  });
  taken.push(s);
}

// 3) Alternatives for generated candidates: up to 3 nearest candidates within 2.5 km.
const all = [...curated, ...auto];
for (const h of auto) {
  h.alternatives = all
    .filter((o) => o.id !== h.id)
    .map((o) => ({ id: o.id, d: haversineKm(h, o) }))
    .filter((x) => x.d <= 2.5)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((x) => x.id);
}

// --add-cities (N3): keep every existing entry exactly as committed (capital-area results don't move) and only add
// candidates for stations outside the capital area. Without the flag the whole set is rebuilt.
if (process.argv.includes("--add-cities")) {
  const cityStations = new Set(read<{ name: string; city?: string }[]>("data/subway/stations.json").filter((s) => s.city).map((s) => s.name));
  const kept = read<Hotspot[]>("data/hotspots.auto.json").filter((h) => !h.stations.some((st) => cityStations.has(st)));
  const added = auto.filter((h) => h.stations.every((st) => cityStations.has(st)));
  fs.writeFileSync(path.join(root, "data/hotspots.auto.json"), JSON.stringify([...kept, ...added], null, 1) + "\n");
  console.log(`--add-cities: kept ${kept.length}, added ${added.length} (hotspots.json untouched)`);
} else {
  fs.writeFileSync(path.join(root, "data/hotspots.json"), JSON.stringify(curated, null, 1) + "\n");
  fs.writeFileSync(path.join(root, "data/hotspots.auto.json"), JSON.stringify(auto, null, 1) + "\n");
}
const byRegion = auto.reduce<Record<string, number>>((m, h) => ((m[h.region] = (m[h.region] ?? 0) + 1), m), {});
console.log(`curated=${curated.length} (retagged ${retagged}) auto=${auto.length} ${JSON.stringify(byRegion)} skippedNear=${skippedNear} total=${all.length}`);
console.log(`stations used as destination: ${new Set(all.flatMap((h) => h.stations)).size}/${stations.length}`);
void stByName;
