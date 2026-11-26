/**
 * Names people use for each 번화가 in data/hubs.json (instead of "청당동 번화가"), via Kakao Local:
 *   1. a street people named (테마거리 · 먹자골목 · 카페거리) within 400 m → "신부문화거리"
 *   2. a landmark everyone knows within 400 m (역 · 터미널 · 백화점 · 대학교 · 대형마트 · 시장) → "불당동 · 갤러리아 앞"
 *   3. else the road at its centre → "청당동 · 청수14로 일대"
 * Then a local nickname replaces the 동 when people use one there (불당동 → 신불당): chain shops name their branch
 * after what locals call the spot ("스타벅스 천안신불당점"), so the branch names within 400 m are counted, and a
 * nickname is kept only when it is frequent there and Naver blogs use it too ("신불당 맛집").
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
const nickPath = path.join(root, "data/.hub-nick-cache.json");
/** `nick` = the decision (a nickname or null) once it could be made; missing = not decided yet (Naver was down). */
const nickCache: Record<string, { tokens: [string, number][]; nick?: string | null }> =
  fs.existsSync(nickPath) && !process.argv.includes("--fresh") ? JSON.parse(fs.readFileSync(nickPath, "utf8")) : {};
const NAVER = { id: process.env.NAVER_CLIENT_ID, secret: process.env.NAVER_CLIENT_SECRET };
const overrides: Record<string, string> = fs.existsSync(overridePath) ? JSON.parse(fs.readFileSync(overridePath, "utf8")) : {};
const headers = { Authorization: `KakaoAK ${KAKAO}` };
const distM = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const q = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(q));
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function kakao(url: string): Promise<{ documents: Doc[] }> {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
const near = (h: Hub, extra: Record<string, string>) =>
  new URLSearchParams({ x: String(h.lng), y: String(h.lat), radius: "400", size: "15", sort: "distance", ...extra });

const STREET_CAT = /테마거리|먹자골목|카페거리|번화가|문화거리|맛집거리|패션거리/;
const ODD = /주민센터|행정복지센터|초등학교|초교$|뷰앞$|뷰$|리더스|중학교|고등학교|우체국|병원|의원|아파트|정류장|교회|은행|파출소|보건소|빌딩|주차장|출구|센터$|안전센터|체육센터|승강장/;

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
    // "수성못역 대구3호선", "서면역 부산1호선", "부전역 동해선" → the station alone.
    if (hit) return tidy(hit.place_name.replace(/\s*((부산|대구|광주|대전|인천)?\d+호선|동해선|[가-힣]+경전철)$/, ""));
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

/** Apartment, building and institution names show up in branch names too; they are not what people call an area. */
const NOT_AREA = /지웰|아이파크|호반|아리스타|자이|푸르지오|래미안|편한세상|힐스테이트|캐슬|센트레빌|더샵|파크|프라자|플라자|타워|빌딩|센터|시청|구청|역$|터미널|병원|대학|학교|호$|DT|\d|CGV|롯데|이마트|홈플러스|중앙$|사거리/;

/** Blog posts for a query; null when Naver can't answer (no key, quota spent): then nothing is decided. */
async function blogTotal(q: string): Promise<number | null> {
  if (!NAVER.id || !NAVER.secret) return null;
  const r = await fetch(`https://naverapihub.apigw.ntruss.com/search/v1/blog?query=${encodeURIComponent(q)}&display=1&start=1&format=json`, {
    headers: { "X-NCP-APIGW-API-KEY-ID": NAVER.id, "X-NCP-APIGW-API-KEY": NAVER.secret },
  });
  if (!r.ok) return null;
  return ((await r.json()) as { total?: number }).total ?? 0;
}

/**
 * What locals call the spot, from chain branch names within 400 m ("…천안신불당점" → 신불당). A nickname is a
 * 동 name with a prefix (신불당, 구서면) or a named 길 (송리단길); it must be ≥ 5 shops and ≥ 25 % of the
 * area-like branch names, and blogs must use it ("신불당 맛집" ≥ 5,000 posts).
 */
async function branchTokens(h: Hub): Promise<[string, number][]> {
  const count: Record<string, number> = {};
  const city = h.sigungu.replace(/(시|군|구).*$/, "").slice(0, 2);
  for (const code of ["FD6", "CE7", "CS2"]) {
    for (const page of [1, 2, 3]) {
      const r = await fetch(`https://dapi.kakao.com/v2/local/search/category.json?${near(h, { category_group_code: code, page: String(page) })}`, { headers });
      if (!r.ok) break;
      const d = (await r.json()) as { documents: Doc[]; meta?: { is_end?: boolean } };
      for (const x of d.documents) {
        const parts = x.place_name.trim().split(/\s+/);
        const m = parts.length > 1 ? parts[parts.length - 1].match(/^(.+?)점$/) : null;
        if (!m) continue;
        const t = m[1].replace(new RegExp(`^${city}`), "").replace(/(본|직영|역)$/, "").replace(/동$/, "");
        if (t.length >= 2 && !NOT_AREA.test(t)) count[t] = (count[t] ?? 0) + 1;
      }
      if (d.meta?.is_end) break;
      await sleep(60);
    }
  }
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 6) as [string, number][];
}

/**
 * The nickname among the branch-name tokens: a 동 with 신/구 in front (신불당 for 불당동) or a named 길
 * (송리단길, 가로수길) — city prefixes ("분당서현", "인천용현") are not nicknames. Frequent there and in blogs.
 */
async function chooseNick(tokens: [string, number][], dong: string): Promise<string | null | undefined> {
  const total = tokens.reduce((a, [, n]) => a + n, 0);
  const root = dong.replace(/동$/, "");
  const isNick = (t: string) => (!!root && (t === `신${root}` || t === `구${root}`)) || (/^[가-힣]{2,4}길$/.test(t) && !t.startsWith(root));
  for (const [t, n] of tokens) {
    if (n < 5 || n / total < 0.25 || !isNick(t)) continue;
    const posts = await blogTotal(`${t} 맛집`);
    if (posts === null) return undefined; // can't tell today: decide on a later run
    if (posts >= 5000) return t;
  }
  return null;
}

/** "불당동먹자골목" / "불당동 · 불당25로 일대" with nickname 신불당 → "신불당 먹자골목" / "신불당 · 불당25로 일대". */
export function applyNick(label: string, dong: string, nick: string): string {
  // A named street is the whole name people use ("가로수길").
  if (nick.endsWith("길")) return nick;
  if (!dong) return label;
  if (label.startsWith(`${dong} · `)) return `${nick} · ${label.slice(dong.length + 3)}`;
  if (label.startsWith(dong)) return `${nick} ${label.slice(dong.length).trim()}`;
  return label;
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

  let k = 0;
  for (const h of hubs) {
    if (h.id in nickCache) continue;
    try {
      nickCache[h.id] = { tokens: await branchTokens(h) };
    } catch (e) {
      console.error(`${h.label} nickname: ${(e as Error).message}`);
      continue;
    }
    if (++k % 20 === 0) {
      fs.writeFileSync(nickPath, JSON.stringify(nickCache));
      console.log(`${k} nickname checks`);
    }
  }
  fs.writeFileSync(nickPath, JSON.stringify(nickCache));

  const nickOf = new Map<string, string>();
  for (const h of hubs) {
    const dong = (h.ldong || h.dong || "").replace(/제?\d+동$/, "동");
    const c = nickCache[h.id];
    let nick: string | null | undefined = c && "nick" in c ? c.nick : undefined;
    if (c && nick === undefined) {
      nick = await chooseNick(c.tokens, dong);
      if (nick !== undefined) c.nick = nick;
    }
    if (nick) nickOf.set(h.id, nick);
  }
  // A 번화가 next to one with a nickname (same 동, ≤ 1 km) shares it when its own shops use it at all
  // (신불당's smaller corner has only 2 branch names saying so).
  fs.writeFileSync(nickPath, JSON.stringify(nickCache));
  for (const h of hubs) {
    if (nickOf.has(h.id)) continue;
    const nb = hubs.find((o) => o !== h && nickOf.has(o.id) && (o.ldong || o.dong) === (h.ldong || h.dong) && distM(o, h) <= 1000);
    const nick = nb ? nickOf.get(nb.id)! : null;
    if (nick && !nick.endsWith("길") && nickCache[h.id]?.tokens.some(([t]) => t === nick)) nickOf.set(h.id, nick);
  }
  for (const h of hubs) {
    const base = cache[h.id]?.label ?? h.label;
    const dong = (h.ldong || h.dong || "").replace(/제?\d+동$/, "동");
    const nick = nickOf.get(h.id);
    h.label = overrides[h.id] ?? (nick ? applyNick(base, dong, nick) : base);
  }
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
  const nicks = hubs.filter((h) => nickOf.has(h.id)).map((h) => h.label);
  console.log(`named ${hubs.length} 번화가`, how, `overrides ${Object.keys(overrides).length}`, `nicknames ${nicks.length}:`, nicks.join(", "));
}

if (require.main === module) main();
