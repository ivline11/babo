import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { kmaBase, toKmaGrid } from "@/lib/kmaGrid";
import { cached, HOUR } from "./cache";
import { getJson } from "./http";

/** 기상청 단기예보 (VilageFcstInfoService_2.0/getVilageFcst): ~3 days ahead, hourly, 5 km grid. */
const Item = z.object({ category: z.string(), fcstDate: z.string(), fcstTime: z.string(), fcstValue: z.string() });
const Resp = z.object({ response: z.object({ header: z.object({ resultCode: z.string() }), body: z.object({ items: z.object({ item: z.array(Item) }) }).optional() }) });

export type Weather = { tempC: number | null; pop: number | null; sky: "맑음" | "구름많음" | "흐림" | null; precip: "비" | "비/눈" | "눈" | "소나기" | null; rainy: boolean; source: "기상청" };

const SKY: Record<string, Weather["sky"]> = { "1": "맑음", "3": "구름많음", "4": "흐림" };
const PTY: Record<string, Weather["precip"]> = { "1": "비", "2": "비/눈", "3": "눈", "4": "소나기" };

export async function forecastAt(
  point: { lat: number; lng: number },
  target: { date: string; hour: number },
  now: { date: string; hour: number; minute: number },
): Promise<Weather | null> {
  if (!env.dataGoKrKey || env.disableExternal) return null;
  const { nx, ny } = toKmaGrid(point.lat, point.lng);
  const base = kmaBase(now);
  try {
    const items = await cached(`kma:${nx},${ny}:${base.base_date}${base.base_time}`, HOUR, async () => {
      const u = `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst?pageNo=1&numOfRows=1000&dataType=JSON&base_date=${base.base_date}&base_time=${base.base_time}&nx=${nx}&ny=${ny}&serviceKey=${env.dataGoKrKey}`;
      const d = await getJson("kma-forecast", u, Resp, { timeoutMs: 2500 });
      return d.response.body?.items.item ?? [];
    });
    const date = target.date.replaceAll("-", "");
    const time = `${String(target.hour).padStart(2, "0")}00`;
    const at = items.filter((i) => i.fcstDate === date && i.fcstTime === time);
    if (!at.length) return null; // beyond the forecast range → show nothing (never guess)
    const v = (c: string) => at.find((i) => i.category === c)?.fcstValue;
    const pop = v("POP") != null ? Number(v("POP")) : null;
    const precip = PTY[v("PTY") ?? "0"] ?? null;
    return { tempC: v("TMP") != null ? Number(v("TMP")) : null, pop, sky: SKY[v("SKY") ?? ""] ?? null, precip, rainy: !!precip || (pop ?? 0) >= 60, source: "기상청" };
  } catch {
    return null;
  }
}
