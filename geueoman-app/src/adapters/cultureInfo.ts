import "server-only";
import type { EventItem } from "@/engine";
import { env } from "@/lib/env";
import { eventId, fixCoords, ymd } from "@/lib/eventsNormalize";
import { keywordSearch } from "./kakaoLocal";

/**
 * 한국문화정보원_한눈에보는문화정보조회서비스 (data.go.kr B553457/cultureinfo): performances and
 * exhibitions nationwide. XML only. Page size is `numOfrows` (other names are ignored).
 * The list has no link; `detail2` gives `url`. Items without a link or a place we can locate are dropped.
 */
const BASE = "https://apis.data.go.kr/B553457/cultureinfo";
// Capital area + the subway cities (N3). 광주 may come as "광주" or under the merged 전남광주 name.
const METRO = new Set(["서울", "경기", "인천", "부산", "대구", "대전", "광주", "전남광주통합특별시", "전남광주"]);
const MAX_DETAIL = 250; // detail calls per run (quota)

const tag = (xml: string, t: string) => xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1]?.trim() ?? "";
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", middot: "·", nbsp: " ", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…" };
/** Decodes named and numeric entities; double-escaped "&amp;middot;" too. */
export const unescapeXml = (s: string): string =>
  s
    .replace(/&amp;(?=[a-z]+;|#\d+;)/g, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&([a-z]+);/g, (m, n) => ENTITIES[n] ?? m);
const unescape = unescapeXml;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The portal enforces a per-second limit (HTTP 429): space calls out and back off on 429. */
async function getXml(url: string, timeoutMs = 10000): Promise<string> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (r.status === 429) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error("HTTP 429 (rate limit)");
}
const SPACING_MS = 350;

type ListItem = { seq: string; title: string; start: string; end: string; area: string; sigungu: string; place: string; realm: string; gpsX: string; gpsY: string };

export function parseCultureList(xml: string): ListItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
    seq: tag(it, "seq"),
    title: unescape(tag(it, "title")),
    start: tag(it, "startDate"),
    end: tag(it, "endDate"),
    area: tag(it, "area"),
    sigungu: tag(it, "sigungu"),
    place: unescape(tag(it, "place")),
    realm: tag(it, "realmName"),
    gpsX: tag(it, "gpsX"),
    gpsY: tag(it, "gpsY"),
  }));
}

export async function fetchCultureInfo(from: string, to: string): Promise<Partial<EventItem>[]> {
  if (!env.dataGoKrKey || env.disableExternal) return [];
  const key = env.dataGoKrKey;
  const f = from.replaceAll("-", "");
  const t = to.replaceAll("-", "");
  const metro: ListItem[] = [];
  try {
    for (let page = 1; page <= 20; page++) {
      const xml = await getXml(`${BASE}/period2?serviceKey=${key}&from=${f}&to=${t}&PageNo=${page}&numOfrows=100`);
      const items = parseCultureList(xml);
      await sleep(SPACING_MS);
      metro.push(...items.filter((i) => METRO.has(i.area)));
      if (items.length < 100) break;
    }
  } catch (e) {
    console.warn(`[culture-info] list failed: ${(e as Error).message}`);
  }

  const out: Partial<EventItem>[] = [];
  let failed = 0;
  for (const it of metro.slice(0, MAX_DETAIL)) {
    await sleep(SPACING_MS);
    try {
      const detail = await getXml(`${BASE}/detail2?serviceKey=${key}&seq=${it.seq}`);
      const url = unescape(tag(detail, "url"));
      if (!/^https?:\/\//.test(url)) continue;
      let p = fixCoords(it.gpsY || tag(detail, "gpsY"), it.gpsX || tag(detail, "gpsX"));
      const placeName = it.place || unescape(tag(detail, "placeAddr"));
      if (!p && placeName) {
        const [hit] = await keywordSearch(`${it.sigungu || it.area} ${placeName}`.trim());
        if (hit) p = fixCoords(hit.lat, hit.lng);
      }
      if (!p) continue;
      out.push({
        id: eventId("kcisa", it.seq),
        source: "kcisa",
        title: it.title,
        startsOn: ymd(it.start) ?? undefined,
        endsOn: ymd(it.end) ?? undefined,
        ...p,
        placeName,
        url,
        category: it.realm || "공연·전시",
      });
    } catch {
      failed++;
    }
  }
  if (failed) console.warn(`[culture-info] ${failed} detail calls failed`);
  return out;
}
