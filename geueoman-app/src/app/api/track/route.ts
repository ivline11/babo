import { z } from "zod";
import { after } from "next/server";
import { db } from "@/lib/supabase";
import { sendFunnelRow } from "@/lib/funnelSheet";

const B = z.object({
  event: z.enum([
    "view", "recommend", "card_open", "plan_open", "stop_swap", "place_click", "event_click", "dart", "select",
    "share_create", "share_open", "share_cta_click", "share_react", "map_open", "map_item_click", "gps_allow", "gps_deny", "skip", "area_tab", "route_add", "route_share", "area_search", "save", "directions",
    // Final-presentation funnel (2026-12-02): the two main buttons, recorded on the click itself.
    "find_click", "area_browse",
  ]),
  anonId: z.string().max(64).optional(),
  props: z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean(), z.null()])).optional(),
});

export async function POST(req: Request) {
  const p = B.safeParse(await req.json().catch(() => null));
  if (!p.success) return new Response(null, { status: 400 });
  const client = db();
  if (client) await client.from("analytics").insert({ anon_id: p.data.anonId ?? null, event: p.data.event, props: p.data.props ?? {} });
  // Funnel steps are also copied to the public Google Sheet for the XyZ test, after the response is sent.
  after(() => sendFunnelRow(p.data.event, p.data.anonId, p.data.props ?? {}));
  return new Response(null, { status: 204 });
}
