import "server-only";
import { siteUrl } from "./site";

/** Server env. Every key is optional: missing keys disable that adapter and trigger fallbacks. */
const e = process.env;
export const env = {
  seoulKey: e.SEOUL_OPENAPI_KEY || undefined,
  kakaoRestKey: e.KAKAO_REST_API_KEY || undefined,
  /** Naver search API (blog post counts for 🔥). */
  naverClientId: e.NAVER_CLIENT_ID || undefined,
  naverClientSecret: e.NAVER_CLIENT_SECRET || undefined,
  /**
   * 🔥 marks on the area lists (Naver blog counts). Off unless HOT_MARKS=on (owner 2026-11-26: switched off for now —
   * the daily Naver budget ran out and the marks are a rough signal). The code stays; set HOT_MARKS=on to bring them back.
   */
  hotMarks: e.HOT_MARKS === "on",
  odsayKey: e.ODSAY_API_KEY || undefined,
  /** One 공공데이터포털 key for every data.go.kr dataset. TOUR_API_KEY is the legacy name, still accepted. */
  dataGoKrKey: e.DATA_GO_KR_KEY || e.TOUR_API_KEY || undefined,
  anthropicKey: e.ANTHROPIC_API_KEY || undefined,
  eventsModel: e.EVENTS_LLM_MODEL || "claude-sonnet-5-5",
  odsayProxyUrl: e.ODSAY_PROXY_URL || undefined,
  // Accept the project URL with or without a pasted "/rest/v1/" suffix.
  supabaseUrl: e.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "") || undefined,
  supabaseServiceKey: e.SUPABASE_SERVICE_ROLE_KEY || undefined,
  cronSecret: e.CRON_SECRET || undefined,
  /** Admin pages (/admin). Falls back to CRON_SECRET; set its own value so the cron secret is never typed anywhere. */
  adminSecret: e.ADMIN_SECRET || undefined,
  siteUrl: siteUrl(),
  /** Set DISABLE_EXTERNAL_APIS=1 to verify fallbacks (Day 4 exit test). */
  disableExternal: e.DISABLE_EXTERNAL_APIS === "1",
  /** Public Google Sheet for the final-presentation funnel (Apps Script web app URL + shared token). Optional. */
  sheetWebhookUrl: e.GSHEET_WEBHOOK_URL || undefined,
  sheetToken: e.GSHEET_TOKEN || undefined,
};
