import "server-only";
import { z } from "zod";
import type { EventItem } from "@/engine";
import { env } from "@/lib/env";
import { eventId, fixCoords, ymd } from "@/lib/eventsNormalize";
import { getJson } from "./http";

/**
 * Korea Tourism Organization TourAPI — festival search (data.go.kr, §6.6).
 * Service path/version may change (KorService1 → KorService2): confirm with `pnpm check:apis`.
 */
const BASE = process.env.TOUR_API_BASE ?? "https://apis.data.go.kr/B551011/KorService2/searchFestival2";
/**
 * 법정동 시도 코드: 서울 11, 경기 41, 인천 28, and the subway cities (N3) 부산 26, 대구 27, 대전 30, 12 = 전남광주통합특별시
 * (광주 29 returns nothing since the merger). `areaCode` returns 0 rows on KorService2 (being retired). Events are
 * matched to places by distance later, so 전남 festivals far from 광주 simply never show.
 */
const REGIONS = [11, 41, 28, 26, 27, 30, 12];

const Item = z.object({
  contentid: z.union([z.string(), z.number()]),
  title: z.string(),
  addr1: z.string().optional().default(""),
  mapx: z.union([z.string(), z.number()]).optional(),
  mapy: z.union([z.string(), z.number()]).optional(),
  eventstartdate: z.union([z.string(), z.number()]),
  eventenddate: z.union([z.string(), z.number()]),
});
const Resp = z.object({
  response: z.object({
    body: z.object({
      items: z.union([z.object({ item: z.union([z.array(Item), Item]) }), z.literal("")]),
    }),
  }),
});

export async function fetchTourFestivals(fromDate: string): Promise<Partial<EventItem>[]> {
  if (!env.dataGoKrKey || env.disableExternal) return [];
  const out: Partial<EventItem>[] = [];
  for (const region of REGIONS) {
    const u = new URL(BASE);
    Object.entries({ MobileOS: "ETC", MobileApp: "geueoman", _type: "json", numOfRows: "200", pageNo: "1", lDongRegnCd: String(region), eventStartDate: fromDate.replaceAll("-", "") }).forEach(([k, v]) => u.searchParams.set(k, v));
    // data.go.kr keys are often already URL-encoded; append raw.
    const url = `${u.toString()}&serviceKey=${env.dataGoKrKey}`;
    try {
      const r = await getJson("tourapi", url, Resp, { timeoutMs: 8000 });
      const items = r.response.body.items === "" ? [] : r.response.body.items.item;
      for (const it of Array.isArray(items) ? items : [items]) {
        const p = fixCoords(it.mapy, it.mapx);
        if (!p) continue;
        out.push({
          id: eventId("tour", String(it.contentid)),
          source: "tour",
          title: it.title,
          startsOn: ymd(String(it.eventstartdate)) ?? undefined,
          endsOn: ymd(String(it.eventenddate)) ?? undefined,
          ...p,
          placeName: it.addr1,
          url: `https://korean.visitkorea.or.kr/detail/fes_detail.do?cotid=${it.contentid}`,
          category: "축제",
        });
      }
    } catch {
      /* logged by getJson */
    }
  }
  return out;
}
