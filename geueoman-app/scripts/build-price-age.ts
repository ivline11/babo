/**
 * Stage 20: data/station-commerce.json (restaurant mix) → data/station-price.json
 * { [station]: { priceIndex, priceLevel 1..5 (relative), ageBias } }. Pure transform, no API calls.
 * Run: pnpm data:price
 */
import fs from "node:fs";
import path from "node:path";
import { ageBiasFromLean, priceIndex, priceLevelFromIndex, priceThresholds, youthLean, type Mix } from "../src/lib/commerceTags";

const root = path.resolve(__dirname, "..");
const commerce = JSON.parse(fs.readFileSync(path.join(root, "data/station-commerce.json"), "utf8")) as Record<string, { total: number; mix: Mix }>;
const idx = Object.fromEntries(Object.entries(commerce).map(([k, v]) => [k, priceIndex(v.mix)]));
// Bands from capital-area stations only (N3): 부산·대구·광주·대전 are placed on the same bands without moving them.
const capital = new Set((JSON.parse(fs.readFileSync(path.join(root, "data/subway/stations.json"), "utf8")) as { name: string; city?: string }[]).filter((s) => !s.city).map((s) => s.name));
const thresholds = priceThresholds(Object.entries(idx).filter(([k]) => capital.has(k)).map(([, v]) => v).filter((x): x is number => x != null));
const out: Record<string, unknown> = {};
for (const [k, v] of Object.entries(commerce)) {
  const p = idx[k];
  out[k] = { priceIndex: p == null ? null : Math.round(p), priceLevel: p == null ? null : priceLevelFromIndex(p, thresholds), ageBias: ageBiasFromLean(youthLean(v.mix)) };
}
fs.writeFileSync(path.join(root, "data/station-price.json"), JSON.stringify({ thresholds: thresholds.map(Math.round), stations: out }) + "\n");
const lv: Record<string, number> = {};
for (const v of Object.values(out) as { priceLevel: number | null }[]) lv[String(v.priceLevel)] = (lv[String(v.priceLevel)] ?? 0) + 1;
console.log("thresholds", thresholds.map(Math.round), "levels", lv);
