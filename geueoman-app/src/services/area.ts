import "server-only";
import { classify, distanceM, isBarPath, markHot, sortPlaces, TAB_BY_ID, type AreaPlace, type AreaTabId, type Hotspot } from "@/engine";
import { searchArea, type RawPlace } from "@/adapters/kakaoLocal";
import { blogCount } from "@/adapters/naverBlog";
import { hotspotPoint } from "./plan";
import { cached, HOUR, MIN } from "@/adapters/cache";

/** Search radius around the station (m): a 10–15 minute walk. */
const RADIUS = 1000;
/** Places checked against Naver per list (nearest first); keeps the 25k/day budget safe. */
const BLOG_CHECKS = 30;
/** Longest a list waits for Naver before showing without the missing 🔥 marks. */
const BLOG_WAIT_MS = 1200;

export type AreaResult = {
  center: { lat: number; lng: number } | null;
  tab: AreaTabId;
  sub: string | null;
  places: AreaPlace[];
  /** Places per sub chip in this list (chips with 0 still show; they search on tap). */
  counts: Record<string, number>;
  hotSource: "naver" | "none";
  /** Some 🔥 counts were still on their way: keep this result only briefly. */
  partial?: boolean;
};

/**
 * Places for one tab (and optionally one sub chip) around a hotspot (checklist B3/B4).
 * Kakao gives at most 45 per query, so a tab merges its base queries; a chip searches its own keyword.
 */
/**
 * One tab (or chip) of one area, shared by every server for 20 h (checklist F1; Kakao allows ≤ 24 h).
 * Only non-empty results are kept so a Kakao hiccup is retried next time.
 */
export async function areaService(
  h: Hotspot,
  tabId: AreaTabId,
  subId?: string | null,
  around?: { lat: number; lng: number },
  mode: "full" | "light" = "full",
): Promise<AreaResult> {
  const a = around ? `${around.lat.toFixed(3)},${around.lng.toFixed(3)}` : "";
  const key = `area:v1:${h.id}:${tabId}:${subId ?? ""}:${a}:${mode}`;
  const r = await cached(key, 20 * HOUR, async () => {
    const res = await areaUncached(h, tabId, subId, around, mode);
    if (!res.places.length) throw Object.assign(new Error("empty"), { res });
    return res;
  }, { shared: true, ttlFor: (v) => (v.partial ? 3 * MIN : 20 * HOUR) }).catch((e: Error & { res?: AreaResult }) => {
    if (e.res) return e.res;
    throw e;
  });
  return r;
}

async function areaUncached(
  h: Hotspot,
  tabId: AreaTabId,
  subId?: string | null,
  around?: { lat: number; lng: number },
  /** "light": the tab's broad query only (or its first chips when it has none) — for route building. */
  mode: "full" | "light" = "full",
): Promise<AreaResult> {
  const tab = TAB_BY_ID.get(tabId)!;
  const sub = subId ? (tab.subs.find((s) => s.id === subId) ?? null) : null;
  const station = await hotspotPoint(h);
  // "이 지역에서 다시 검색" (E5) searches around the map centre; distances are then from that centre.
  const center = around ?? station;
  if (!center || !station) return { center: station, tab: tabId, sub: sub?.id ?? null, places: [], counts: {}, hotSource: "none" };

  // A tab shows its broad search (all restaurants, all cafes …) or, for tabs without one, its first chips.
  // Each chip is its own search (up to 45 places), loaded only when tapped (checklist G2: fewer calls).
  const jobs: { q: Parameters<typeof searchArea>[0]; by?: string; pages: number }[] = sub
    ? [{ q: sub.query, by: sub.id, pages: 3 }]
    : mode === "light"
      ? tab.base.length
        ? tab.base.map((q) => ({ q, pages: 2 }))
        : tab.subs.slice(0, 4).map((s) => ({ q: s.query, by: s.id, pages: 1 }))
      : tab.base.length
        ? tab.base.map((q) => ({ q, pages: 3 }))
        : tab.subs.slice(0, 4).map((s) => ({ q: s.query, by: s.id, pages: 1 }));
  const found = await Promise.all(jobs.map(async (j) => (await searchArea(j.q, center.lat, center.lng, RADIUS, j.pages)).map((p) => ({ p, by: j.by }))));

  const seen = new Map<string, { p: RawPlace; by?: string }>();
  for (const { p, by } of found.flat()) if (!seen.has(p.id)) seen.set(p.id, { p, by });
  let places: AreaPlace[] = [...seen.values()]
    // Bars come back from the restaurant search too; they live in the 술 tab.
    .filter(({ p }) => (tabId === "food" ? !isBarPath(p.path) : true))
    .map(({ p, by }) => ({
      id: p.id,
      name: p.name,
      path: p.path,
      category: p.path.split(" > ").slice(-1)[0] ?? "",
      lat: p.lat,
      lng: p.lng,
      url: p.url,
      tab: tabId,
      sub: classify(tab, p.path, by) as string | null,
      keep: classify(tab, p.path, by) !== undefined,
      distM: distanceM(center, p),
      blog: null,
      hot: false,
    }))
    .filter((p) => p.keep && (!sub || p.sub === sub.id))
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    .map(({ keep, ...p }) => p);

  // 🔥: blog posts for the nearest places ("성수 ○○식당"). Without a Naver key the list is just by distance.
  const area = h.label.split(/[·\s(]/)[0];
  const nearest = [...places].sort((a, b) => a.distM - b.distM).slice(0, BLOG_CHECKS);
  // At most ~1.2 s for 🔥: late answers are dropped here but still land in the cache for the next request.
  const got = new Map<number, number | null>();
  const calls = nearest.map((p, i) => blogCount(`${area} ${p.name}`).then((n) => void got.set(i, n)));
  await Promise.race([Promise.all(calls), new Promise((r) => setTimeout(r, BLOG_WAIT_MS))]);
  const counts = nearest.map((_, i) => got.get(i) ?? null);
  const partial = got.size < nearest.length;
  const blogById = new Map(nearest.map((p, i) => [p.id, counts[i]]));
  const hotSource = counts.some((c) => c != null) ? "naver" : "none";
  places = sortPlaces(markHot(places.map((p) => ({ ...p, blog: blogById.get(p.id) ?? null }))));

  const subCounts: Record<string, number> = {};
  for (const p of places) if (p.sub) subCounts[p.sub] = (subCounts[p.sub] ?? 0) + 1;
  return { center: station, tab: tabId, sub: sub?.id ?? null, places, counts: subCounts, hotSource, ...(partial ? { partial } : {}) };
}
