import "server-only";
import { z } from "zod";
import { CROWD_FROM_LABEL, type CrowdInfo } from "@/engine";
import { env } from "@/lib/env";
import { cached, MIN } from "./cache";
import { getJson } from "./http";
import { allowCalls } from "./budget";

/**
 * Seoul real-time city data, population service (§6.3). One place per call.
 * Field names follow the published spec — confirm with `pnpm check:apis` and tighten if needed.
 */
const Row = z.object({
  AREA_NM: z.string(),
  AREA_CONGEST_LVL: z.string(),
  AREA_CONGEST_MSG: z.string().optional(),
  AREA_PPLTN_MIN: z.union([z.string(), z.number()]).optional(),
  AREA_PPLTN_MAX: z.union([z.string(), z.number()]).optional(),
  PPLTN_TIME: z.string().optional(),
  PPLTN_RATE_10: z.coerce.number().optional(),
  PPLTN_RATE_20: z.coerce.number().optional(),
  PPLTN_RATE_30: z.coerce.number().optional(),
  PPLTN_RATE_40: z.coerce.number().optional(),
  PPLTN_RATE_50: z.coerce.number().optional(),
  PPLTN_RATE_60: z.coerce.number().optional(),
  PPLTN_RATE_70: z.coerce.number().optional(),
});
const Resp = z.object({ "SeoulRtd.citydata_ppltn": z.array(Row).min(1) });

export function seoulEnabled() {
  return !!env.seoulKey && !env.disableExternal;
}

export async function fetchCrowd(placeName: string, timeoutMs = 2500): Promise<CrowdInfo | null> {
  if (!seoulEnabled()) return null;
  return cached(`seoul:${placeName}`, 5 * MIN, async () => {
    const url = `http://openapi.seoul.go.kr:8088/${env.seoulKey}/json/citydata_ppltn/1/5/${encodeURIComponent(placeName)}`;
    const body = await getJson("seoul-citydata", url, Resp, { timeoutMs });
    const r = body["SeoulRtd.citydata_ppltn"][0];
    const level = CROWD_FROM_LABEL[r.AREA_CONGEST_LVL.trim()];
    if (!level) return null;
    const ageRates =
      r.PPLTN_RATE_20 != null
        ? {
            "10": r.PPLTN_RATE_10 ?? 0,
            "20": r.PPLTN_RATE_20 ?? 0,
            "30": r.PPLTN_RATE_30 ?? 0,
            "40+": (r.PPLTN_RATE_40 ?? 0) + (r.PPLTN_RATE_50 ?? 0) + (r.PPLTN_RATE_60 ?? 0) + (r.PPLTN_RATE_70 ?? 0),
          }
        : undefined;
    return { level, label: r.AREA_CONGEST_LVL.trim(), source: "live" as const, updatedAt: r.PPLTN_TIME, ageRates };
  }).catch(() => null);
}

/** Fetch many in parallel with one overall cap; whatever isn't back in time is omitted. */
export async function fetchCrowdMany(places: { id: string; name: string }[], capMs = 2500): Promise<Record<string, CrowdInfo>> {
  const out: Record<string, CrowdInfo> = {};
  if (!seoulEnabled() || !places.length) return out;
  if (!(await allowCalls("seoul", places.length))) return out; // over budget → estimates
  const all = Promise.all(
    places.map(async (p) => {
      const c = await fetchCrowd(p.name, capMs);
      if (c) out[p.id] = c;
    }),
  );
  await Promise.race([all, new Promise((r) => setTimeout(r, capMs))]);
  return { ...out };
}
