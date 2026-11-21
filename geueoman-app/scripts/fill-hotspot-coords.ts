/**
 * Fill hotspot lat/lng from data/subway/stations.json (main station). Keeps every curated field.
 * data/hotspots.json is the reviewed source; do NOT re-run build-hotspots.ts (it regenerates from the landing draft).
 * Run: pnpm tsx scripts/fill-hotspot-coords.ts
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const hsPath = path.join(root, "data/hotspots.json");
const hs = JSON.parse(fs.readFileSync(hsPath, "utf8")) as { id: string; stations: string[]; lat: number | null; lng: number | null }[];
const st = new Map(
  (JSON.parse(fs.readFileSync(path.join(root, "data/subway/stations.json"), "utf8")) as { name: string; lat: number; lng: number }[]).map((s) => [s.name, s]),
);
const missing: string[] = [];
for (const h of hs) {
  const s = st.get(h.stations[0]);
  if (!s) {
    missing.push(h.id);
    continue;
  }
  h.lat = s.lat;
  h.lng = s.lng;
}
fs.writeFileSync(hsPath, JSON.stringify(hs, null, 1) + "\n");
// Stations people meet at: boosts them in client autocomplete (src/lib/lines.ts).
fs.writeFileSync(path.join(root, "data/subway/popular-stations.json"), JSON.stringify([...new Set(hs.map((h) => h.stations[0]))].sort()));
console.log(`hotspots=${hs.length} filled=${hs.length - missing.length} missing=${missing.join(",") || 0}`);
