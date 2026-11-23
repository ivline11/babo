import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { cached, HOUR } from "./cache";
import { getJson } from "./http";
import { allowCalls } from "./budget";

const SubPath = z.object({
  trafficType: z.number(), // 1 subway, 2 bus, 3 walk
  sectionTime: z.number(),
  startName: z.string().optional(),
  endName: z.string().optional(),
  lane: z.array(z.object({ name: z.string().optional(), busNo: z.string().optional() })).optional(),
});
const Resp = z.object({
  result: z.object({
    path: z.array(
      z.object({
        info: z.object({ totalTime: z.number(), payment: z.number().optional(), busTransitCount: z.number().optional(), subwayTransitCount: z.number().optional() }),
        subPath: z.array(SubPath),
      }),
    ).min(1),
  }),
});

export type Leg = { mode: "subway" | "bus" | "walk"; minutes: number; from?: string; to?: string; line?: string };
export type Route = { totalMin: number; fare?: number; transfers: number; legs: Leg[] };

export function odsayEnabled() {
  return !!env.odsayKey && !env.disableExternal;
}

/** Web key (domain allow-list) by default; ODSAY_PROXY_URL for a fixed-IP proxy (§6.5). */
/** mode "subway" = rail only (matches the card minutes); "all" = bus included (checklist stage 27). */
export async function transitRoute(from: { lat: number; lng: number }, to: { lat: number; lng: number }, mode: "subway" | "all" = "subway"): Promise<Route | null> {
  if (!odsayEnabled()) return null;
  const key = `odsay:${mode}:${from.lat.toFixed(4)},${from.lng.toFixed(4)}>${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  return cached(key, 6 * HOUR, async () => {
    if (!(await allowCalls("odsay"))) throw new Error("budget"); // not cached; caller shows the graph estimate
    const base = env.odsayProxyUrl ?? "https://api.odsay.com/v1/api";
    const u = `${base}/searchPubTransPathT?SX=${from.lng}&SY=${from.lat}&EX=${to.lng}&EY=${to.lat}&OPT=0&SearchPathType=${mode === "all" ? 0 : 1}&apiKey=${encodeURIComponent(env.odsayKey!)}`;
    const r = await getJson("odsay", u, Resp, { timeoutMs: 4000, headers: { Referer: env.siteUrl } });
    const p = r.result.path[0];
    const legs: Leg[] = p.subPath
      .filter((s) => s.sectionTime > 0)
      .map((s) => ({
        mode: s.trafficType === 1 ? "subway" : s.trafficType === 2 ? "bus" : "walk",
        minutes: s.sectionTime,
        from: s.startName,
        to: s.endName,
        line: s.lane?.[0]?.name ?? s.lane?.[0]?.busNo,
      }));
    return { totalMin: p.info.totalTime, fare: p.info.payment, transfers: (p.info.busTransitCount ?? 0) + (p.info.subwayTransitCount ?? 0) - 1, legs };
  }).catch(() => null);
}
