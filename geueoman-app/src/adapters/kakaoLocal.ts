import "server-only";
import { z } from "zod";
import type { AreaQuery, PlacePoint } from "@/engine";
import { env } from "@/lib/env";
import { cached, HOUR } from "./cache";
import { getJson } from "./http";
import { allowCalls } from "./budget";

const Doc = z.object({
  id: z.string(),
  place_name: z.string(),
  category_name: z.string().default(""),
  category_group_code: z.string().optional().default(""),
  address_name: z.string().default(""),
  road_address_name: z.string().optional().default(""),
  x: z.string(),
  y: z.string(),
  place_url: z.string().default(""),
});
const SearchResp = z.object({ documents: z.array(Doc), meta: z.object({ is_end: z.boolean() }).partial().optional() });
const AddrResp = z.object({
  documents: z.array(z.object({ address: z.object({ region_1depth_name: z.string(), region_2depth_name: z.string(), region_3depth_name: z.string() }).nullable() })),
});

const BASE = "https://dapi.kakao.com/v2/local";
export function kakaoEnabled() {
  return !!env.kakaoRestKey && !env.disableExternal;
}
const headers = () => ({ Authorization: `KakaoAK ${env.kakaoRestKey}` });

function toPoint(d: z.infer<typeof Doc>, i: number): PlacePoint {
  return { id: d.id, name: d.place_name, category: d.category_name.split(" > ").slice(-1)[0] ?? "", lat: Number(d.y), lng: Number(d.x), url: d.place_url, accuracyRank: i };
}

export async function categorySearch(code: string, lat: number, lng: number, radius: number): Promise<PlacePoint[]> {
  if (!kakaoEnabled()) return [];
  const key = `kakao:cat:${code}:${lat.toFixed(4)},${lng.toFixed(4)}:${radius}`;
  return cached(key, 12 * HOUR, async () => {
    const u = new URL(`${BASE}/search/category.json`);
    Object.entries({ category_group_code: code, x: String(lng), y: String(lat), radius: String(radius), sort: "accuracy", size: "15" }).forEach(([k, v]) => u.searchParams.set(k, v));
    if (!(await allowCalls("kakao"))) throw new Error("budget"); // not cached; caller falls back
    const r = await getJson("kakao-category", u.toString(), SearchResp, { headers: headers() });
    return r.documents.map(toPoint);
  }).catch(() => []);
}

export async function keywordSearch(query: string, opts: { lat?: number; lng?: number; radius?: number; category?: string } = {}): Promise<PlacePoint[]> {
  if (!kakaoEnabled()) return [];
  const key = `kakao:kw:${query}:${opts.lat?.toFixed(4)},${opts.lng?.toFixed(4)}:${opts.radius}:${opts.category}`;
  return cached(key, 12 * HOUR, async () => {
    const u = new URL(`${BASE}/search/keyword.json`);
    u.searchParams.set("query", query);
    u.searchParams.set("size", "15");
    if (opts.lat != null && opts.lng != null) {
      u.searchParams.set("x", String(opts.lng));
      u.searchParams.set("y", String(opts.lat));
      if (opts.radius) u.searchParams.set("radius", String(opts.radius));
    }
    if (opts.category) u.searchParams.set("category_group_code", opts.category);
    if (!(await allowCalls("kakao"))) throw new Error("budget"); // not cached; caller falls back
    const r = await getJson("kakao-keyword", u.toString(), SearchResp, { headers: headers() });
    return r.documents.map(toPoint);
  }).catch(() => []);
}

/** Station coordinates when data/subway/stations.json is missing an entry. */
export async function stationPoint(name: string): Promise<{ lat: number; lng: number } | null> {
  const base = name.replace(/\(.*\)$/, "");
  const r = await keywordSearch(`${base}역`, { category: "SW8" });
  const hit = r.find((p) => p.name.startsWith(`${base}역`)) ?? r[0];
  return hit ? { lat: hit.lat, lng: hit.lng } : null;
}

/** GPS → district (구/시). The coordinates are not stored anywhere. */
export async function coordToDistrict(lat: number, lng: number): Promise<string | null> {
  if (!kakaoEnabled()) return null;
  const u = `${BASE}/geo/coord2address.json?x=${lng}&y=${lat}`;
  try {
    if (!(await allowCalls("kakao"))) throw new Error("budget"); // not cached; caller falls back
    const r = await getJson("kakao-coord2address", u, AddrResp, { headers: headers() });
    return r.documents[0]?.address?.region_2depth_name.split(" ")[0] ?? null;
  } catch {
    return null;
  }
}

export type RawPlace = { id: string; name: string; path: string; lat: number; lng: number; url: string; addr?: string };

/**
 * One area query, up to `pages` × 15 places within `radius` of the point (Kakao caps a query at 45).
 * Cached 12 h (Kakao policy: ≤ 24 h). Empty on any failure.
 */
export async function searchArea(q: AreaQuery, lat: number, lng: number, radius: number, pages = 3): Promise<RawPlace[]> {
  if (!kakaoEnabled()) return [];
  const id = q.kind === "category" ? `c:${q.code}` : `k:${q.keyword}:${q.code ?? ""}`;
  const key = `kakao:area:${id}:${lat.toFixed(4)},${lng.toFixed(4)}:${radius}:${pages}`;
  return cached(key, 12 * HOUR, async () => {
    const one = async (page: number): Promise<{ places: RawPlace[]; end: boolean }> => {
      const u = new URL(`${BASE}/search/${q.kind === "category" ? "category" : "keyword"}.json`);
      const params: Record<string, string> = { x: String(lng), y: String(lat), radius: String(radius), size: "15", page: String(page), sort: "accuracy" };
      if (q.kind === "category") params.category_group_code = q.code;
      else {
        params.query = q.keyword;
        if (q.code) params.category_group_code = q.code;
      }
      Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
      if (!(await allowCalls("kakao"))) return { places: [], end: true };
      const r = await getJson("kakao-area", u.toString(), SearchResp, { headers: headers() });
      return { places: r.documents.map((d) => ({ id: d.id, name: d.place_name, path: d.category_name, lat: Number(d.y), lng: Number(d.x), url: d.place_url, addr: d.road_address_name || d.address_name })), end: r.meta?.is_end !== false };
    };
    // All pages at once (one round trip; a page past the end just comes back empty or repeats, deduped below).
    const all = await Promise.all(Array.from({ length: pages }, (_, i) => (i === 0 ? one(1) : one(i + 1).catch(() => ({ places: [], end: true })))));
    const seen = new Set<string>();
    return all.flatMap((r) => r.places).filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  }).catch(() => []);
}

const AddressResp = z.object({
  documents: z.array(z.object({ address_name: z.string(), x: z.string(), y: z.string(), road_address: z.object({ building_name: z.string().optional().default("") }).nullable().optional() })),
});
export type FoundPlace = { name: string; address: string; lat: number; lng: number };

/**
 * V5-1 "출발지 찾기": places and addresses people type for their own start (apartment, office, school).
 * Deliberately NOT cached: queries can be someone's home address, so they never reach the shared cache table.
 */
export async function lookupStart(query: string): Promise<FoundPlace[]> {
  if (!kakaoEnabled()) return [];
  const kw = new URL(`${BASE}/search/keyword.json`);
  kw.searchParams.set("query", query);
  kw.searchParams.set("size", "10");
  const ad = new URL(`${BASE}/search/address.json`);
  ad.searchParams.set("query", query);
  ad.searchParams.set("size", "5");
  if (!(await allowCalls("kakao", 2))) return [];
  const [places, addrs] = await Promise.all([
    getJson("kakao-keyword", kw.toString(), SearchResp, { headers: headers(), timeoutMs: 3000 }).catch(() => null),
    getJson("kakao-address", ad.toString(), AddressResp, { headers: headers(), timeoutMs: 3000 }).catch(() => null),
  ]);
  const out: FoundPlace[] = [
    ...(addrs?.documents ?? []).map((d) => ({ name: d.road_address?.building_name || d.address_name, address: d.address_name, lat: Number(d.y), lng: Number(d.x) })),
    ...(places?.documents ?? []).map((d) => ({ name: d.place_name, address: d.road_address_name || d.address_name, lat: Number(d.y), lng: Number(d.x) })),
  ];
  const seen = new Set<string>();
  return out.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && !seen.has(`${p.name}|${p.address}`) && (seen.add(`${p.name}|${p.address}`), true));
}
