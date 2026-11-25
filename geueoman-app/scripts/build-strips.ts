/**
 * Checklist V3-5: areas whose 번화가 centres are within JOIN_M of each other are one strip (one place to meet),
 * e.g. 성수 (curated) + "성수역 일대" (generated). A strip shares its members' stations, takes its best tier, and
 * never shows twice in one result.
 * Output: data/strips.json { members: { [hotspotId]: stripId }, strips: { [stripId]: { label, members, stations } } }
 * Run: pnpm data:strips (after data:districts)
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;
type H = { id: string; label: string; stations: string[] };
const curated = read<H[]>("data/hotspots.json");
const auto = read<H[]>("data/hotspots.auto.json");
const districts = read<Record<string, { lat: number; lng: number; shops: number }>>("data/districts.json");
const tier1 = new Set(Object.keys(read<{ tier1: Record<string, string> }>("data/dest-tiers.json").tier1));

export const JOIN_M = 350;
const dist = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const s = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(s));
};

const all = [...curated.map((h) => ({ ...h, rank: tier1.has(h.id) ? 0 : 1 })), ...auto.map((h) => ({ ...h, rank: 2 }))].filter((h) => districts[h.id]);
const parent = new Map(all.map((h) => [h.id, h.id]));
const find = (x: string): string => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x)!)), parent.get(x)!));
for (let i = 0; i < all.length; i++)
  for (let j = i + 1; j < all.length; j++) if (dist(districts[all[i].id], districts[all[j].id]) <= JOIN_M) parent.set(find(all[i].id), find(all[j].id));

const groups = new Map<string, typeof all>();
for (const h of all) groups.set(find(h.id), [...(groups.get(find(h.id)) ?? []), h]);
const members: Record<string, string> = {};
const strips: Record<string, { label: string; members: string[]; stations: string[] }> = {};
for (const g of groups.values()) {
  if (g.length < 2) continue;
  // The strip is named after its best member: 1등급 > curated > generated, then the busiest.
  g.sort((a, b) => a.rank - b.rank || districts[b.id].shops - districts[a.id].shops);
  const id = g[0].id;
  strips[id] = { label: g[0].label, members: g.map((h) => h.id), stations: [...new Set(g.map((h) => h.stations[0]))] };
  for (const h of g) members[h.id] = id;
}
fs.writeFileSync(path.join(root, "data/strips.json"), JSON.stringify({ members, strips }, null, 1) + "\n");
console.log(`${Object.keys(strips).length} strips, ${Object.keys(members).length} areas grouped`);
for (const s of Object.values(strips).slice(0, 40)) console.log(`${s.label}: ${s.members.length} areas, stations ${s.stations.join("·")}`);
