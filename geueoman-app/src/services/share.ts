import "server-only";
import { customAlphabet } from "nanoid";
import { CONFIG, type Query } from "@/engine";
import { areaById, kstClock, stationByName } from "@/lib/data";
import { db } from "@/lib/supabase";
import { decodeQuery, type StoredQuery } from "@/lib/schemas";
import { fromStoredQuery, scoreForHotspots } from "./recommend";
import { hotspotPoint, planService } from "./plan";
import { keywordSearch } from "@/adapters/kakaoLocal";
import { AREA_TABS, distanceM, resolveTarget } from "@/engine";
import { HOLIDAYS } from "@/lib/holidays";
import { listEvents } from "./events";

// No "x": stateless fallback ids start with "x" (and are much longer).
const newId = customAlphabet("23456789abcdefghjkmnpqrstuvwyz", 8);
const isStateless = (id: string) => id.startsWith("x") && id.length > 8;

export type ShareStop = { label: string; name: string; lat: number; lng: number; url: string; at?: string; walkMin?: number };
export type ShareItem = {
  hotspotId: string;
  label: string;
  district: string;
  station: string;
  travel: { originLabel: string; minutes: number }[];
  stops: ShareStop[];
};
export type ShareView = {
  id: string;
  /** s = [] for a route shared without stations ("만날 동네 정했어" without friends' stations). */
  query: StoredQuery;
  items: ShareItem[];
  viaDart: boolean;
  decided: string;
  persisted: boolean;
  reactions: Record<string, number>;
};

/** Monday of the current KST week, YYYY-MM-DD. */
export function weekStart(now = new Date()): string {
  const k = new Date(now.getTime() + 9 * 3600_000);
  const day = (k.getUTCDay() + 6) % 7;
  k.setUTCDate(k.getUTCDate() - day);
  return k.toISOString().slice(0, 10);
}

async function buildItems(q: Query, ids: string[], withPlan: boolean): Promise<ShareItem[]> {
  // A route shared from the area screen may have no stations: no travel bars then.
  const rows = q.origins.length
    ? scoreForHotspots(q, ids)
    : ids.map((id) => areaById(id)).filter((h) => !!h).map((hotspot) => ({ hotspot, travel: [] as { originLabel: string; minutes: number }[] }));
  const date = kstClock().date;
  return Promise.all(
    rows.map(async (r) => {
      const plan = withPlan ? await planService(r.hotspot, q.vibe, q.budget, date, q.age) : null;
      return {
        hotspotId: r.hotspot.id,
        label: r.hotspot.label,
        district: r.hotspot.district,
        station: r.hotspot.stations[0],
        travel: r.travel.map((t) => ({ originLabel: t.originLabel, minutes: t.minutes })),
        // Kakao policy: keep only id-level fields needed to render the share.
        stops: (plan?.stops ?? [])
          .filter((s) => s.place)
          .map((s) => ({ label: s.label, name: s.place!.name, lat: s.place!.lat, lng: s.place!.lng, url: s.place!.url })),
      };
    }),
  );
}

function statelessId(queryId: string, ids: string[], viaDart: boolean) {
  return "x" + Buffer.from(JSON.stringify({ q: queryId, h: ids, d: viaDart ? 1 : 0 }), "utf8").toString("base64url");
}

/** Query stored for a route shared without stations. */
const NO_ORIGINS: StoredQuery = { s: [], w: "now", v: "any", b: "any" };

export async function createShare(input: { queryId?: string; hotspotIds: string[]; viaDart: boolean; anonId?: string; clientHash?: string; route?: ShareStop[] }) {
  // Stations are optional when sharing a route (checklist E3): then there is nothing to sign and no Meet Map count.
  if (!input.queryId && !input.route) return { error: "공유할 동선을 담아 주세요" } as const;
  const sq = input.queryId ? decodeQuery(input.queryId) : NO_ORIGINS;
  if (!sq) return { error: "결과가 오래됐어요. 다시 찾아 주세요" } as const;
  const ids = [...new Set(input.hotspotIds)].filter((id) => !!areaById(id)).slice(0, 3);
  if (!ids.length) return { error: "공유할 장소를 골라 주세요" } as const;

  const client = db();
  if (!client) return input.queryId ? ({ shareId: statelessId(input.queryId, ids, input.viaDart) } as const) : ({ error: "지금은 동선을 공유할 수 없어요" } as const);

  const q = fromStoredQuery(sq);
  // A route built on the area screen replaces the automatic plan (one place only). Client text is never
  // stored: every stop is re-found on Kakao and only Kakao's own name/coordinates are kept.
  const meetDate = resolveTarget(q.when, q.at, kstClock(), HOLIDAYS).date;
  const route = input.route && ids.length === 1 ? await verifyRoute(ids[0], input.route, meetDate) : undefined;
  if (input.route && !route) return { error: "동선을 확인하지 못했어요. 다시 담아 주세요" } as const;
  const items = await buildItems(q, ids, !route);
  if (route) items[0].stops = route;
  const districts = [...new Set(sq.s.map((s) => stationByName.get(s)?.district).filter((d): d is string => !!d))];
  const id = newId();
  const row = { id, anon_id: input.anonId ?? null, query: sq, origin_districts: districts, items, decided_hotspot: ids[0], via_dart: input.viaDart };
  let { error } = await client.from("shares").insert({ ...row, client_hash: input.clientHash ?? null });
  if (error && /client_hash/.test(error.message)) ({ error } = await client.from("shares").insert(row)); // migration 0002 not applied yet
  if (error) {
    console.error("[share] insert failed");
    return input.queryId ? ({ shareId: statelessId(input.queryId, ids, input.viaDart) } as const) : ({ error: "링크를 못 만들었어요. 조금 있다 다시 해 주세요" } as const);
  }
  // Meet Map: count a device's meet-up at a place at most once per week (re-sharing the same result doesn't inflate it).
  if (districts.length && (await countsForMeetMap(input.clientHash, input.anonId, ids[0]))) {
    await client.rpc("add_meet_edges", { p_week: weekStart(), p_districts: districts, p_hotspot: ids[0], p_vibe: sq.v });
  }
  return { shareId: id } as const;
}

export async function getShare(id: string): Promise<ShareView | null> {
  if (isStateless(id)) {
    try {
      const raw = JSON.parse(Buffer.from(id.slice(1), "base64url").toString("utf8")) as { q: string; h: string[]; d: number };
      const sq = decodeQuery(raw.q);
      const ids = (raw.h ?? []).filter((h) => !!areaById(h)).slice(0, 3);
      if (!sq || !ids.length) return null;
      const items = await buildItems(fromStoredQuery(sq), ids, true);
      return { id, query: sq, items, viaDart: !!raw.d, decided: ids[0], persisted: false, reactions: {} };
    } catch {
      return null;
    }
  }
  if (!/^[a-z0-9]{8}$/.test(id)) return null;
  const client = db();
  if (!client) return null;
  const { data } = await client.from("shares").select("id,query,items,via_dart,decided_hotspot").eq("id", id).maybeSingle();
  if (!data) return null;
  return {
    id,
    query: data.query,
    items: data.items,
    viaDart: data.via_dart,
    decided: data.decided_hotspot,
    persisted: true,
    reactions: await reactionCounts(id),
  };
}

export async function reactionCounts(shareId: string): Promise<Record<string, number>> {
  const client = db();
  if (!client) return {};
  const { data } = await client.from("share_reactions").select("hotspot_id").eq("share_id", shareId);
  const out: Record<string, number> = {};
  for (const r of data ?? []) out[r.hotspot_id] = (out[r.hotspot_id] ?? 0) + 1;
  return out;
}

/**
 * Count a share in the Meet Map only once per client per place per week, and never from a burst
 * (≥ 5 shares from one client in 10 minutes). Client = server-side IP+UA hash; falls back to the device id
 * when migration 0002 isn't applied. Fails closed.
 */
async function countsForMeetMap(clientHash: string | undefined, anonId: string | undefined, hotspotId: string): Promise<boolean> {
  const client = db();
  if (!client) return false;
  const byHash = !!clientHash;
  const col = byHash ? "client_hash" : "anon_id";
  const val = byHash ? clientHash! : anonId;
  if (!val || val === "no-storage") return false;
  const week = await client
    .from("shares")
    .select("id", { count: "exact", head: true })
    .eq(col, val)
    .eq("decided_hotspot", hotspotId)
    .gte("created_at", `${weekStart()}T00:00:00+09:00`);
  if (week.error && byHash) return countsForMeetMap(undefined, anonId, hotspotId); // column missing → device id
  if (week.error || week.count == null || week.count > 1) return false;
  const burst = await client
    .from("shares")
    .select("id", { count: "exact", head: true })
    .eq(col, val)
    .gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString());
  if (burst.error || burst.count == null || burst.count >= 5) return false;
  return true;
}

export async function react(shareId: string, hotspotId: string, anonId: string) {
  const client = db();
  if (!client || isStateless(shareId)) return null;
  // Only places that are actually on this share can receive a reaction.
  const { data: share } = await client.from("shares").select("items").eq("id", shareId).maybeSingle();
  const allowed = new Set(((share?.items ?? []) as { hotspotId: string }[]).map((i) => i.hotspotId));
  if (!allowed.has(hotspotId)) return null;
  await client.from("share_reactions").upsert({ share_id: shareId, hotspot_id: hotspotId, anon_id: anonId }, { ignoreDuplicates: true });
  return reactionCounts(shareId);
}

export const MEETMAP_MIN = CONFIG.meetMapMinCount;

const STOP_LABELS = new Set([...AREA_TABS.map((t) => t.label), "행사"]);
const AT = /^오[전후] \d{1,2}:\d{2}$/;

/**
 * Route stops from the client → stops built from Kakao data only. Each stop must be a Kakao place
 * (found again by name near the area, same id) within 2 km of the area's station; otherwise the route is refused.
 * Labels and times must have the app's own format.
 */
async function verifyRoute(hotspotId: string, stops: ShareStop[], date: string): Promise<ShareStop[] | undefined> {
  const h = areaById(hotspotId);
  const center = h ? await hotspotPoint(h) : null;
  if (!center) return undefined;
  const out = await Promise.all(
    stops.map(async (st) => {
      if (st.label === "행사") {
        // Event stops must be one of our own collected events for the meeting day (title/place from our data).
        const ev = (await listEvents(date)).find((e) => e.url === st.url);
        if (!ev || distanceM(center, ev) > 2000 || (st.at && !AT.test(st.at))) return null;
        return { label: "행사", name: ev.title, lat: ev.lat, lng: ev.lng, url: ev.url, ...(st.at ? { at: st.at } : {}), ...(st.walkMin != null ? { walkMin: st.walkMin } : {}) };
      }
      const id = st.url.match(/^https?:\/\/place\.map\.kakao\.com\/(\d+)$/)?.[1];
      if (!id || !STOP_LABELS.has(st.label) || (st.at && !AT.test(st.at))) return null;
      const hit = (await keywordSearch(st.name, { lat: center.lat, lng: center.lng, radius: 2000 })).find((p) => p.id === id);
      if (!hit || distanceM(center, hit) > 2000) return null;
      return { label: st.label, name: hit.name, lat: hit.lat, lng: hit.lng, url: hit.url, ...(st.at ? { at: st.at } : {}), ...(st.walkMin != null ? { walkMin: st.walkMin } : {}) };
    }),
  );
  return out.every((x) => x) ? (out as ShareStop[]) : undefined;
}
