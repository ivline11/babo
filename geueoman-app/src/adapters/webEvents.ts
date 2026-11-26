import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { EventItem } from "@/engine";
import { env } from "@/lib/env";
import { eventId, ymd } from "@/lib/eventsNormalize";
import { keywordSearch } from "./kakaoLocal";

/**
 * Pop-ups / brand events / markets that public APIs miss (§6.6).
 * Claude's server-side web search finds pages; structured output returns the events.
 * Only items whose URL appeared in the actual search results are kept (no invented sources),
 * and only items with explicit dates and a place Kakao can geocode.
 */
const Extracted = z.object({
  events: z.array(
    z.object({
      title: z.string(),
      place: z.string(),
      startsOn: z.string(),
      endsOn: z.string(),
      url: z.string(),
      category: z.string(),
    }),
  ),
});

const SYSTEM = `You collect real, dated events in Korean city neighbourhoods (Seoul area, Busan, Daegu, Gwangju, Daejeon) for a meetup app.
Search the web, then return only events that:
- take place in or right next to the given neighbourhood,
- have explicit start and end dates (YYYY-MM-DD) overlapping the given date range,
- come from a page you actually found in search results (copy its exact URL).
Skip anything undated, rumoured, sold out, or without a source page. Returning an empty list is fine.
category is one short Korean word such as 팝업, 전시, 마켓, 공연, 축제.
Titles and place names stay in Korean as written on the source page.`;

let client: Anthropic | null = null;

function searchResultUrls(content: Anthropic.Beta.BetaContentBlock[]): Set<string> {
  const urls = new Set<string>();
  for (const b of content) {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content) if (r.type === "web_search_result") urls.add(r.url);
    }
  }
  return urls;
}

export async function fetchWebEvents(area: string, from: string, to: string): Promise<Partial<EventItem>[]> {
  if (!env.anthropicKey || env.disableExternal) return [];
  client ??= new Anthropic({ apiKey: env.anthropicKey });

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: "user", content: `동네: ${area}\n기간: ${from} ~ ${to}\n이 동네에서 이 기간에 열리는 팝업스토어, 전시, 마켓, 공연을 찾아주세요.` },
  ];
  const seen = new Set<string>();
  let parsed: z.infer<typeof Extracted> | null = null;

  try {
    for (let turn = 0; turn < 3; turn++) {
      const res = await client.beta.messages.parse({
        model: env.eventsModel,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: SYSTEM,
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: "KR", city: "Seoul", timezone: "Asia/Seoul" } }],
        output_config: { effort: "low", format: betaZodOutputFormat(Extracted) },
        messages,
      });
      for (const u of searchResultUrls(res.content)) seen.add(u);
      if (res.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: res.content });
        continue;
      }
      if (res.stop_reason === "refusal") {
        console.warn(`[web-events] refused for ${area}: ${res.stop_details?.category ?? "unknown"}`);
        return [];
      }
      parsed = res.parsed_output ?? null;
      break;
    }
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.warn(`[web-events] API ${e.status} for ${area}`);
    else console.warn(`[web-events] failed for ${area}: ${(e as Error).name}`);
    return [];
  }
  if (!parsed) return [];

  const out: Partial<EventItem>[] = [];
  for (const ev of parsed.events) {
    if (!seen.has(ev.url)) continue; // URL must come from real search results
    const startsOn = ymd(ev.startsOn);
    const endsOn = ymd(ev.endsOn);
    if (!startsOn || !endsOn) continue;
    const [hit] = await keywordSearch(`${area} ${ev.place}`);
    if (!hit) continue;
    out.push({
      id: eventId("web", `${ev.title}|${startsOn}|${ev.place}`),
      source: "web",
      title: ev.title,
      startsOn,
      endsOn,
      lat: hit.lat,
      lng: hit.lng,
      placeName: ev.place,
      url: ev.url,
      category: ev.category,
    });
  }
  return out;
}
