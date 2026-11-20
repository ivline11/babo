import "server-only";

/** Server env. Every key is optional: missing keys disable that adapter and trigger fallbacks. */
const e = process.env;
export const env = {
  seoulKey: e.SEOUL_OPENAPI_KEY || undefined,
  kakaoRestKey: e.KAKAO_REST_API_KEY || undefined,
  odsayKey: e.ODSAY_API_KEY || undefined,
  tourKey: e.TOUR_API_KEY || undefined,
  anthropicKey: e.ANTHROPIC_API_KEY || undefined,
  eventsModel: e.EVENTS_LLM_MODEL || "claude-sonnet-5-5",
  odsayProxyUrl: e.ODSAY_PROXY_URL || undefined,
  // Accept the project URL with or without a pasted "/rest/v1/" suffix.
  supabaseUrl: e.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "") || undefined,
  supabaseServiceKey: e.SUPABASE_SERVICE_ROLE_KEY || undefined,
  cronSecret: e.CRON_SECRET || undefined,
  siteUrl: e.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  /** Set DISABLE_EXTERNAL_APIS=1 to verify fallbacks (Day 4 exit test). */
  disableExternal: e.DISABLE_EXTERNAL_APIS === "1",
};
