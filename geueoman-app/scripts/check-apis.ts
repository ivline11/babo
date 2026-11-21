/**
 * Live check of every configured key (§10 Day 1). Prints field names so zod schemas can be locked.
 * Run: pnpm check:apis   (reads .env.local)
 */
import path from "node:path";

try { process.loadEnvFile?.(path.resolve(__dirname, "../.env.local")); } catch { /* no .env.local */ }
const e = process.env;
type Result = { name: string; ok: boolean; note: string };
const results: Result[] = [];

async function check(name: string, key: string | undefined, fn: () => Promise<string>) {
  if (!key) return results.push({ name, ok: false, note: "key missing" });
  try {
    results.push({ name, ok: true, note: await fn() });
  } catch (err) {
    results.push({ name, ok: false, note: (err as Error).message });
  }
}
async function json(url: string, init?: RequestInit) {
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch {
    throw new Error("network error"); // never echo the URL: keys live in it
  }
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
const supabaseUrl = e.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");

async function main() {
  await check("seoul citydata_ppltn", e.SEOUL_OPENAPI_KEY, async () => {
    const d = await json(`http://openapi.seoul.go.kr:8088/${e.SEOUL_OPENAPI_KEY}/json/citydata_ppltn/1/5/${encodeURIComponent("강남역")}`);
    const row = d["SeoulRtd.citydata_ppltn"]?.[0];
    if (!row) throw new Error(`unexpected: ${JSON.stringify(d).slice(0, 200)}`);
    return `fields: ${Object.keys(row).join(", ")} | level=${row.AREA_CONGEST_LVL}`;
  });
  const kakao = { Authorization: `KakaoAK ${e.KAKAO_REST_API_KEY}` };
  await check("kakao keyword", e.KAKAO_REST_API_KEY, async () => {
    const d = await json(`https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent("성수역")}&category_group_code=SW8`, { headers: kakao });
    return `${d.documents.length} docs, first=${d.documents[0]?.place_name}`;
  });
  await check("kakao category", e.KAKAO_REST_API_KEY, async () => {
    const d = await json(`https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CE7&x=127.0559&y=37.5446&radius=500`, { headers: kakao });
    return `${d.documents.length} cafes near 성수`;
  });
  await check("odsay", e.ODSAY_API_KEY, async () => {
    const base = e.ODSAY_PROXY_URL || "https://api.odsay.com/v1/api";
    const d = await json(`${base}/searchPubTransPathT?SX=126.9369&SY=37.5552&EX=127.1&EY=37.5133&OPT=0&apiKey=${encodeURIComponent(e.ODSAY_API_KEY!)}`, {
      headers: { Referer: e.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000" },
    });
    if (d.error) throw new Error(JSON.stringify(d.error).slice(0, 200) + " (Server key → IP allow-list; Web key → domain)");
    return `신촌→잠실 ${d.result.path[0].info.totalTime}분`;
  });
  await check("supabase", e.SUPABASE_SERVICE_ROLE_KEY && supabaseUrl, async () => {
    const r = await fetch(`${supabaseUrl}/rest/v1/shares?select=id&limit=1`, { headers: { apikey: e.SUPABASE_SERVICE_ROLE_KEY! } });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 160)} (run supabase/migrations/0001_init.sql?)`);
    return "shares table reachable";
  });
  await check("seoul culturalEventInfo", e.SEOUL_OPENAPI_KEY, async () => {
    const d = await json(`http://openapi.seoul.go.kr:8088/${e.SEOUL_OPENAPI_KEY}/json/culturalEventInfo/1/2/`);
    const row = d.culturalEventInfo?.row?.[0];
    if (!row) throw new Error(`unexpected: ${JSON.stringify(d).slice(0, 200)}`);
    return `fields: ${Object.keys(row).join(", ")}`;
  });
  const DK = e.DATA_GO_KR_KEY || e.TOUR_API_KEY; // one 공공데이터포털 key (TOUR_API_KEY = legacy name)
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10).replaceAll("-", "");
  await check("tourapi festival", DK, async () => {
    const base = e.TOUR_API_BASE || "https://apis.data.go.kr/B551011/KorService2/searchFestival2";
    const counts: string[] = [];
    for (const [name, code] of [["서울", 11], ["경기", 41], ["인천", 28]] as const) {
      const d = await json(`${base}?MobileOS=ETC&MobileApp=geueoman&_type=json&numOfRows=1&pageNo=1&lDongRegnCd=${code}&eventStartDate=${today}&serviceKey=${DK}`);
      const n = Number(d.response?.body?.totalCount ?? NaN);
      if (!Number.isFinite(n)) throw new Error(`unexpected: ${JSON.stringify(d).slice(0, 160)}`);
      counts.push(`${name} ${n}`);
    }
    if (counts.every((c) => c.endsWith(" 0"))) throw new Error(`0 rows everywhere (${counts.join(", ")}) — check lDongRegnCd`);
    return counts.join(" · ");
  });
  await check("culture info (KCISA)", DK, async () => {
    const r = await fetch(`https://apis.data.go.kr/B553457/cultureinfo/period2?serviceKey=${DK}&from=${today}&to=${today}&PageNo=1&numOfrows=1`);
    const t = await r.text();
    const n = t.match(/<totalCount>(\d+)<\/totalCount>/)?.[1];
    if (!r.ok || !n) throw new Error(`HTTP ${r.status} ${t.slice(0, 120)}`);
    return `${n} events today (all regions)`;
  });
  await check("holidays (특일)", DK, async () => {
    const d = await json(`https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?solYear=${today.slice(0, 4)}&numOfRows=100&_type=json&ServiceKey=${DK}`);
    const items = d.response?.body?.items?.item;
    const n = Array.isArray(items) ? items.length : items ? 1 : 0;
    if (!n) throw new Error("no holidays returned");
    return `${n} holidays in ${today.slice(0, 4)}`;
  });
  await check("weather (기상청 단기예보)", DK, async () => {
    const d = await json(`https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst?pageNo=1&numOfRows=1&dataType=JSON&base_date=${today}&base_time=0500&nx=60&ny=127&serviceKey=${DK}`);
    if (d.response?.header?.resultCode !== "00") throw new Error(JSON.stringify(d.response?.header));
    return "ok (Seoul grid 60,127)";
  });
  await check("상권정보 (SEMAS)", DK, async () => {
    const d = await json(`https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInRadius?radius=300&cx=127.0559&cy=37.5446&numOfRows=1&pageNo=1&type=json&serviceKey=${DK}`);
    const n = d.body?.totalCount;
    if (!n) throw new Error(`unexpected: ${JSON.stringify(d).slice(0, 160)}`);
    return `${n} stores within 300 m of 성수`;
  });
  await check("anthropic", e.ANTHROPIC_API_KEY, async () => {
    const r = await fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": e.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return "key valid";
  });
  for (const r of results) console.log(`${r.ok ? "✔" : "✘"} ${r.name.padEnd(22)} ${r.note}`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}
main();
