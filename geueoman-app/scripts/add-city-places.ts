/**
 * Checklist N3-4: the places people actually meet at in 부산·대구·광주·대전, as curated areas (station-area
 * candidates are always tier 3; these are the 1등급 destinations of their city, like 홍대·성수 in Seoul).
 * Tags, price and age come from the station counts (tagSource "profile"), the 번화가 centre from build-districts
 * (it looks the name up near the station). Station-area candidates on the same stations are dropped.
 * Idempotent: re-running replaces these entries. Run: pnpm tsx scripts/add-city-places.ts, then pnpm data:districts
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;

/** [id, name to look up, label, stations (first = main), tier 1?] — 👤 reviewed list goes here. */
const PLACES: [string, string, string, string[], boolean][] = [
  ["부산-서면", "서면", "서면", ["서면", "부전"], true],
  ["부산-전포카페거리", "전포카페거리", "전포카페거리", ["전포", "서면"], true],
  ["부산-해운대", "해운대해수욕장", "해운대", ["해운대", "중동(부산)"], true],
  ["부산-광안리", "광안리해수욕장", "광안리", ["광안", "금련산"], true],
  ["부산-남포동", "남포동", "남포동", ["남포", "자갈치"], true],
  ["부산-부산대", "부산대학교 정문", "부산대 앞", ["부산대", "온천장"], true],
  ["부산-경성대부경대", "경성대학교", "경성대·부경대", ["경성대·부경대"], true],
  ["부산-센텀시티", "센텀시티", "센텀시티", ["센텀시티", "벡스코"], true],
  ["대구-동성로", "동성로", "동성로", ["중앙로(대구)", "반월당"], true],
  ["대구-수성못", "수성못", "수성못", ["수성못"], true],
  ["대구-김광석길", "김광석다시그리기길", "김광석길", ["경대병원", "반월당"], true],
  ["광주-충장로", "충장로", "충장로·동명동", ["문화전당", "금남로4가"], true],
  ["광주-상무지구", "상무지구", "상무지구", ["상무"], true],
  ["대전-둔산동", "둔산동", "둔산동", ["시청(대전)", "정부청사"], true],
  ["대전-은행동", "으능정이문화의거리", "은행동·으능정이", ["중앙로(대전)"], true],
  ["대전-유성온천", "유성온천", "유성온천", ["유성온천"], false],
];

type St = { name: string; lat: number; lng: number; district: string; city?: string };
const stations = new Map(read<St[]>("data/subway/stations.json").map((s) => [s.name, s]));
const curated = read<Record<string, unknown>[]>("data/hotspots.json");
const auto = read<{ id: string; stations: string[] }[]>("data/hotspots.auto.json");
const tiers = read<{ _how: string; tier1: Record<string, string> }>("data/dest-tiers.json");
const ids = new Set(PLACES.map((p) => p[0]));

const added = PLACES.map(([id, name, label, sts, t1]) => {
  const st = stations.get(sts[0]);
  if (!st || sts.some((s) => !stations.has(s))) throw new Error(`${id}: unknown station in ${sts.join(",")}`);
  if (t1) tiers.tier1[id] = label;
  else delete tiers.tier1[id];
  return {
    id, name, label, stations: sts, lat: st.lat, lng: st.lng, region: "other", district: st.district,
    vibes: ["food", "cafe"], priceLevel: 2, ageBias: { "10": 0.5, "20": 0.5, "30": 0.5, "40+": 0.5 },
    baseCrowd: 3, alternatives: [], curated: true, tagSource: "profile",
  };
});
const taken = new Set(added.flatMap((h) => h.stations));
// A dropped station candidate's id is replaced by the city place on that station wherever it was an alternative.
const replacedBy = new Map(auto.filter((h) => taken.has(h.stations[0])).map((h) => [h.id, added.find((p) => p.stations.includes(h.stations[0]))!.id]));
const keptAuto = auto
  .filter((h) => !taken.has(h.stations[0]))
  .map((h) => {
    const alts = (h as { alternatives?: string[] }).alternatives;
    return alts ? { ...h, alternatives: [...new Set(alts.map((a) => replacedBy.get(a) ?? a))] } : h;
  });
fs.writeFileSync(path.join(root, "data/hotspots.json"), JSON.stringify([...curated.filter((h) => !ids.has(h.id as string)), ...added], null, 1) + "\n");
fs.writeFileSync(path.join(root, "data/hotspots.auto.json"), JSON.stringify(keptAuto, null, 1) + "\n");
fs.writeFileSync(path.join(root, "data/dest-tiers.json"), JSON.stringify(tiers, null, 1) + "\n");
console.log(`city places: ${added.length} (tier 1: ${PLACES.filter((p) => p[4]).length}); station candidates dropped on their stations: ${auto.length - keptAuto.length}`);
