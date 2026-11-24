import "server-only";
import { kstClock } from "@/lib/data";
import { db } from "@/lib/supabase";

/**
 * Daily call budgets for external APIs (checklist 6장 ④). Over budget → callers fall back to estimates.
 * Counters live in Supabase `api_usage` (migration 0002). If the table/DB is unavailable, calls are allowed
 * (fail-open) so the app keeps working, and an in-memory counter still caps each instance.
 */
export type Api = "odsay" | "seoul" | "kakao" | "kcisa" | "naver";
const CAPS: Record<Api, number> = {
  odsay: Number(process.env.BUDGET_ODSAY ?? 900), // free plan: 1,000/day
  seoul: Number(process.env.BUDGET_SEOUL ?? 20000),
  kakao: Number(process.env.BUDGET_KAKAO ?? 90000), // map/local keyword search: 100k/day
  kcisa: Number(process.env.BUDGET_KCISA ?? 5000),
  naver: Number(process.env.BUDGET_NAVER ?? 20000), // search API: 25k/day
};
const local = new Map<string, number>();

export async function allowCalls(api: Api, n = 1): Promise<boolean> {
  const day = kstClock().date;
  const key = `${day}:${api}`;
  const mine = (local.get(key) ?? 0) + n;
  local.set(key, mine);
  if (mine > CAPS[api]) return false;
  const client = db();
  if (!client) return true;
  try {
    const { data, error } = await client.rpc("add_api_usage", { p_api: api, p_n: n, p_day: day });
    if (error || typeof data !== "number") return true;
    if (data > CAPS[api]) {
      console.warn(`[budget] ${api} over daily cap (${data}/${CAPS[api]}) → fallback`);
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export async function usageToday(): Promise<{ api: Api; count: number; cap: number }[]> {
  const client = db();
  const day = kstClock().date;
  const rows = client ? ((await client.from("api_usage").select("api,count").eq("day", day)).data ?? []) : [];
  return (Object.keys(CAPS) as Api[]).map((api) => ({ api, count: rows.find((r) => r.api === api)?.count ?? local.get(`${day}:${api}`) ?? 0, cap: CAPS[api] }));
}
