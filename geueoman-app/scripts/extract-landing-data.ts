/**
 * Ports reusable data from the landing page (../index.html):
 *   EDGES → data/subway/edges.json
 *   AREAS → data/hotspots.draft.json (input for data/hotspots.json curation)
 * Run: pnpm data:extract
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.resolve(root, "../index.html"), "utf8");

function grab(name: string, re: RegExp): string {
  const m = html.match(re);
  if (!m) throw new Error(`${name} not found in landing page`);
  return m[1];
}

// EDGES is a JSON object literal on one line.
const edgesSrc = grab("EDGES", /var EDGES = (\{[^\n]*?\});\n/);
const edges = JSON.parse(edgesSrc) as Record<string, string>;

const stations = new Set<string>();
for (const line of Object.keys(edges)) {
  for (const item of edges[line].split(";")) {
    const [a, b] = item.split(",");
    stations.add(a);
    stations.add(b);
  }
}
const lineCount = Object.keys(edges).length;
console.log(`lines=${lineCount} stations=${stations.size}`);
if (lineCount !== 24) throw new Error(`expected 24 lines, got ${lineCount}`);
if (stations.size !== 640) throw new Error(`expected 640 stations, got ${stations.size}`);

fs.mkdirSync(path.join(root, "data/subway"), { recursive: true });
fs.writeFileSync(path.join(root, "data/subway/edges.json"), JSON.stringify(edges, null, 1) + "\n");

// AREAS: JS array literal + a forEach that appends metro-area hotspots.
const areasSrc = grab("AREAS", /var AREAS = (\[[\s\S]*?\n\]);/);
const metroSrc = grab("metro list", /\n(\[\['수원역'[\s\S]*?\]\])\.forEach/);
type LandingArea = {
  name: string;
  label: string;
  st: string;
  base: number;
  p: number;
  v: string;
  ag: number;
  alt: string[];
  metro?: boolean;
};
const areas = new Function(`return ${areasSrc}`)() as LandingArea[];
const metro = new Function(`return ${metroSrc}`)() as [string, string][];
for (const [name, st] of metro) {
  areas.push({ name, label: name, st, metro: true, base: 2, p: 2, v: "food cafe drink shop date", ag: 0, alt: [] });
}
const missing = areas.filter((a) => !stations.has(a.st));
if (missing.length) throw new Error(`area stations missing in graph: ${missing.map((a) => a.st).join(", ")}`);
console.log(`areas=${areas.length}`);
fs.writeFileSync(path.join(root, "data/hotspots.draft.json"), JSON.stringify(areas, null, 1) + "\n");
