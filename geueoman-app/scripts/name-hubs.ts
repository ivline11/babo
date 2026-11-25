/**
 * Names people use for each 번화가 in data/hubs.json (instead of "청당동 번화가"), via Kakao Local:
 *   1. a street people named (테마거리 · 먹자골목 · 카페거리) within 400 m → "신부문화거리"
 *   2. a landmark everyone knows within 400 m (역 · 터미널 · 백화점 · 대학교 · 대형마트 · 시장) → "불당동 · 갤러리아 앞"
 *   3. else the road at its centre → "청당동 · 청수14로 일대"
 * data/hub-names.json (hand-written { hubId: name }) always wins. Same names in one city get 북쪽/남쪽 etc.
 * Run: pnpm data:hub-names (after data:hubs; ~5 Kakao calls per 번화가, cached in data/.hub-names-cache.json)
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
try {
  process.loadEnvFile?.(path.join(root, ".env.local"));
} catch {
  /* no .env.local */
}
const KAKAO = process.env.KAKAO_REST_API_KEY;
if (!KAKAO) {
  console.error("KAKAO_REST_API_KEY missing (.env.local)");
  process.exit(1);
}

type Hub = { id: string; label: string; name: string; dong: string; ldong?: string; sigungu: string; lat: number; lng: number };
type Doc = { place_name: string; category_name: string; category_group_code: string; distance: string };
type Named = { label: string; how: "street" | "landmark" | "road" | "keep" };

const hubsPath = path.join(root, "data/hubs.json");
const cachePath = path.join(root, "data/.hub-names-cache.json");
const overridePath = path.join(root, "data/hub-names.json");
const hubs = JSON.parse(fs.readFileSync(hubsPath, "utf8")) as Hub[];
const cache: Record<string, Named> = fs.existsSync(cachePath) && !process.argv.includes("--fresh") ? JSON.parse(fs.readFileSync(cachePath, "utf8")) : {};
const overrides: Record<string, string> = fs.existsSync(overridePath) ? JSON.parse(fs.readFileSync(overridePath, "utf8")) : {};
const headers = { Authorization: `KakaoAK ${KAKAO}` };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function kakao(url: string): Promise<{ documents: Doc[] }> {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
const near = (h: Hub, extra: Record<string, string>) =>
  new URLSearchParams({ x: String(h.lng), y: String(h.lat), radius: "400", size: "15", sort: "distance", ...extra });

const STREET_CAT = /테마거리|먹자골목|카페거리|번화가|문화거리|맛집거리|패션거리/;
const ODD = /주민센터|행정복지센터|초등학교|중학교|고등학교|우체국|병원|의원|아파트|정류장|교회|은행|파출소|보건소|빌딩|주차장|출구|센터$|안전센터|체육센터|승강장/;

/** "아주대대학로 골목형상점가" → "아주대대학로", "송우리시외버스터미널 택시승강장" → "송우리시외버스터미널", "A.B" → "A". */
function tidy(name: string): string {
  return name
    .split(".")[0]
    .replace(/^(.*?터미널).*$/, "$1")
    .replace(/\s*(골목형상점가|음식문화시범거리|상점가|상가번영회|활성화구역)$/, "")
    .replace(/\s+(본점|점)$/, "")
    .trim();
}

async function street(h: Hub, dong: string): Promise<string | null> {
  for (const q of [`${dong} 거리`, `${dong} 골목`, "먹자골목", "카페거리", "문화거리"]) {
    const d = await kakao(`https://dapi.kakao.com/v2/local/search/keyword.json?${near(h, { query: q })}`);
    // A bare 동 name ("화서1동") filed as a street is not a street name.
    const hit = d.documents.find((x) => STREET_CAT.test(x.category_name.split(" > ").slice(-1)[0]) && !/^\S+\d*동$/.test(x.place_name.trim()));
    if (hit) {
      const t = tidy(hit.place_name);
      // "화서1동골목형상점가" tidies down to a bare 동: call it that 동's 골목.
      return /^\S+\d*동$/.test(t) ? `${t} 골목` : t;
    }
    await sleep(60);
  }
  return null;
}

/** Landmarks in the order people use them to say where they are. */
async function landmark(h: Hub): Promise<string | null> {
  const tries: { url: string; ok: (x: Doc) => boolean }[] = [
    { url: `category.json?${near(h, { category_group_code: "SW8" })}`, ok: () => true },
    { url: `keyword.json?${near(h, { query: "터미널" })}`, ok: (x) => /터미널/.test(x.place_name) && /터미널|교통시설/.test(x.category_name) },
    { url: `keyword.json?${near(h, { query: "백화점" })}`, ok: (x) => /백화점/.test(x.category_name) },
    { url: `keyword.json?${near(h, { query: "대학교" })}`, ok: (x) => /대학교$/.test(x.place_name.split(" ")[0]) && /대학교/.test(x.category_name) },
    // Big stores only: small formats (익스프레스, 에브리데이) are not landmarks.
    { url: `category.json?${near(h, { category_group_code: "MT1" })}`, ok: (x) => /이마트|홈플러스|롯데마트|코스트코|트레이더스|아울렛/.test(x.place_name) && !/익스프레스|에브리데이|노브랜드|슈퍼/.test(x.place_name) },
    { url: `keyword.json?${near(h, { query: "시장" })}`, ok: (x) => /전통시장|시장$/.test(x.category_name) && /시장/.test(x.place_name) },
  ];
  for (const t of tries) {
    const d = await kakao(`https://dapi.kakao.com/v2/local/search/${t.url}`);
    const hit = d.documents.find((x) => t.ok(x) && !ODD.test(x.place_name));
    if (hit) return tidy(hit.place_name.replace(/\s*\d+호선$/, ""));
    await sleep(60);
  }
  return null;
}

/** The road at the centre ("청수14로") — what a building's address there would say. */
async function road(h: Hub): Promise<string | null> {
  const r = await fetch(`https://dapi.kakao.com/v2/local/geo/coord2address.json?x=${h.lng}&y=${h.lat}`, { headers });
  if (r.ok) {
    const d = (await r.json()) as { documents: { road_address: { road_name: string } | null }[] };
    const rn = d.documents[0]?.road_address?.road_name;
    if (rn) return rn;
  }
  // The centre often falls between buildings (lot address only): use the nearest shop's road address instead.
  const d = await kakao(`https://dapi.kakao.com/v2/local/search/category.json?${near(h, { category_group_code: "FD6", radius: "300" })}`);
  for (const x of d.documents as (Doc & { road_address_name?: string })[]) {
    const m = x.road_address_name?.match(/\s(\S+?(?:로|길))\s\d/);
    if (m) return m[1];
  }
  return null;
}

async function nameOf(h: Hub): Promise<Named> {
  const dong = (h.ldong || h.dong || "").replace(/제?\d+동$/, "동");
  const root = dong.replace(/동$/, "");
  const s = await street(h, dong);
  if (s) return { label: root && !s.includes(root) ? `${dong} · ${s}` : s, how: "street" };
  // The existing label already carries a meaningful landmark ("신부동 · 천안고속터미널"): keep it.
  if (!h.label.endsWith(" 번화가") && !/ 번화가 \d+$/.test(h.label) && !ODD.test(h.name)) {
    const [d, ...rest] = h.label.split(" · ");
    const kept = rest.length ? `${d} · ${tidy(rest.join(" · "))}` : tidy(h.label);
    // Only a 동 name ("화서1동") or an odd landmark ("…고용센터") is not a name: keep looking.
    if (!/^\S+\d*동$/.test(kept) && !ODD.test(kept)) return { label: kept, how: "keep" };
  }
  const l = await landmark(h);
  if (l) return { label: dong ? `${dong} · ${l} 앞` : `${l} 앞`, how: "landmark" };
  const rd = await road(h);
  if (rd) return { label: dong ? `${dong} · ${rd} 일대` : `${rd} 일대`, how: "road" };
  return { label: h.label.replace(/ \d+$/, ""), how: "keep" };
}

async function main() {
  let n = 0;
  for (const h of hubs) {
    if (cache[h.id]) continue;
    try {
      cache[h.id] = await nameOf(h);
    } catch (e) {
      console.error(`${h.label}: ${(e as Error).message}`);
      continue;
    }
    if (++n % 20 === 0) {
      fs.writeFileSync(cachePath, JSON.stringify(cache));
      console.log(`${n} named`);
    }
  }
  fs.writeFileSync(cachePath, JSON.stringify(cache));

  for (const h of hubs) h.label = overrides[h.id] ?? cache[h.id]?.label ?? h.label;
  // Same name twice in one city (two parts of one long street): say which side.
  const groups = new Map<string, Hub[]>();
  for (const h of hubs) groups.set(`${h.sigungu}|${h.label}`, [...(groups.get(`${h.sigungu}|${h.label}`) ?? []), h]);
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const latSpread = Math.max(...g.map((h) => h.lat)) - Math.min(...g.map((h) => h.lat));
    const lngSpread = Math.max(...g.map((h) => h.lng)) - Math.min(...g.map((h) => h.lng));
    const byLat = latSpread >= lngSpread * 0.8;
    g.sort((a, b) => (byLat ? b.lat - a.lat : a.lng - b.lng));
    const sides = byLat ? (g.length === 2 ? ["북쪽", "남쪽"] : ["북쪽", "가운데", "남쪽"]) : g.length === 2 ? ["서쪽", "동쪽"] : ["서쪽", "가운데", "동쪽"];
    g.forEach((h, i) => (h.label = `${h.label} (${sides[i] ?? i + 1})`));
  }
  fs.writeFileSync(hubsPath, JSON.stringify(hubs, null, 1) + "\n");
  const how = Object.values(cache).reduce<Record<string, number>>((a, c) => ((a[c.how] = (a[c.how] ?? 0) + 1), a), {});
  console.log(`named ${hubs.length} 번화가`, how, `overrides ${Object.keys(overrides).length}`);
}

if (require.main === module) main();
