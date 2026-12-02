import "server-only";
import { env } from "./env";

/**
 * Final-presentation funnel → public Google Sheet (tab `final_log`, via the Apps Script web app).
 * Only these steps are copied there, renamed to the words used in the hypotheses:
 *   view → visit · find_click → find ("만날 곳 찾기") · area_browse → browse ("둘러보기")
 *   card_open → route ("추천 동선 보기") · share_create / route_share → share
 * Row = time, anonymous device id, step, channel (?src=), one short detail. No names, stations or coordinates.
 * Everything else stays in Supabase `analytics` only. Never blocks or fails the request.
 */
const STEP: Record<string, string> = {
  view: "visit",
  find_click: "find",
  area_browse: "browse",
  card_open: "route",
  share_create: "share",
  route_share: "share",
};

export function funnelStep(event: string): string | null {
  return STEP[event] ?? null;
}

/**
 * Values come from the public /api/track body, so anything could arrive. The sheet is public and Google Sheets runs
 * cells that start with = + - @ as formulas (=IMPORTDATA … could leak or wreck the sheet). So: keep only id-like
 * characters, and put ' in front of anything that could still start a formula.
 */
export function sheetSafe(v: unknown, max: number, fallback = ""): string {
  if (typeof v !== "string") return fallback;
  const kept = v.replace(/[^A-Za-z0-9가-힣_()·.\- ]/g, "").trim().slice(0, max);
  if (!kept) return fallback;
  return /^[=+\-@]/.test(kept) ? `'${kept}` : kept;
}

export async function sendFunnelRow(event: string, anonId: string | undefined, props: Record<string, unknown>): Promise<void> {
  const step = funnelStep(event);
  if (!step || !env.sheetWebhookUrl || !env.sheetToken || !anonId) return;
  const src = typeof props.src === "string" && /^[a-z0-9_-]{1,20}$/i.test(props.src) ? props.src : "direct";
  const detail = typeof props.hotspot === "string" ? props.hotspot : typeof props.area === "string" ? props.area : typeof props.channel === "string" ? props.channel : "";
  const row = {
    ts: new Date(Date.now() + 9 * 3600_000).toISOString().replace("T", " ").slice(0, 19), // KST
    anon_id: sheetSafe(anonId, 12, "anon"),
    step,
    src: sheetSafe(src, 20, "direct"),
    detail: sheetSafe(detail, 60),
  };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 4000);
  try {
    await fetch(env.sheetWebhookUrl, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" }, // Apps Script reads e.postData.contents
      body: JSON.stringify({ token: env.sheetToken, table: "final_log", row }),
      signal: ctrl.signal,
      redirect: "follow",
    });
  } catch {
    /* the sheet is a copy for the presentation; Supabase keeps the full record */
  } finally {
    clearTimeout(t);
  }
}
