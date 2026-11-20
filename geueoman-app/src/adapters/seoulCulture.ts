import "server-only";
import { z } from "zod";
import type { EventItem } from "@/engine";
import { env } from "@/lib/env";
import { eventId, fixCoords, ymd } from "@/lib/eventsNormalize";
import { getJson } from "./http";

/** Seoul cultural events (OA-15486, service `culturalEventInfo`). Field names: confirm with a real response. */
const Row = z.object({
  CODENAME: z.string().optional().default(""),
  TITLE: z.string(),
  PLACE: z.string().optional().default(""),
  STRTDATE: z.string().optional(),
  END_DATE: z.string().optional(),
  LAT: z.union([z.string(), z.number()]).optional(),
  LOT: z.union([z.string(), z.number()]).optional(),
  ORG_LINK: z.string().optional().default(""),
  HMPG_ADDR: z.string().optional().default(""),
});
const Resp = z.object({ culturalEventInfo: z.object({ row: z.array(Row) }) });

export async function fetchSeoulCulture(): Promise<Partial<EventItem>[]> {
  if (!env.seoulKey || env.disableExternal) return [];
  const out: Partial<EventItem>[] = [];
  for (let start = 1; start <= 3000; start += 1000) {
    const url = `http://openapi.seoul.go.kr:8088/${env.seoulKey}/json/culturalEventInfo/${start}/${start + 999}/`;
    try {
      const r = await getJson("seoul-culture", url, Resp, { timeoutMs: 15000 });
      for (const it of r.culturalEventInfo.row) {
        const p = fixCoords(it.LAT, it.LOT);
        const link = it.ORG_LINK || it.HMPG_ADDR;
        if (!p || !link) continue;
        out.push({
          id: eventId("seoul", `${it.TITLE}|${it.STRTDATE}|${it.PLACE}`),
          source: "seoul",
          title: it.TITLE,
          startsOn: ymd(it.STRTDATE) ?? undefined,
          endsOn: ymd(it.END_DATE) ?? undefined,
          ...p,
          placeName: it.PLACE,
          url: link,
          category: it.CODENAME,
        });
      }
      if (r.culturalEventInfo.row.length < 1000) break;
    } catch {
      break;
    }
  }
  return out;
}
