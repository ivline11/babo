"use client";
import { sheetEvent, sheetVisit } from "./sheetLog";

export const EVENTS = [
  "view", "recommend", "card_open", "plan_open", "stop_swap", "place_click", "event_click", "dart", "select",
  "share_create", "share_open", "share_cta_click", "share_react", "map_open", "map_item_click", "gps_allow", "gps_deny", "skip", "area_tab", "route_add", "route_share", "area_search", "save", "directions",
    // Final-presentation funnel (2026-12-02): the two main buttons, recorded on the click itself.
    "find_click", "area_browse",
] as const;
export type TrackEvent = (typeof EVENTS)[number];

export function anonId(): string {
  try {
    let id = localStorage.getItem("gm_anon");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("gm_anon", id);
    }
    return id;
  } catch {
    return "no-storage";
  }
}

/**
 * Where this device first came from: `?src=insta` on promotion links (first touch, kept on the device).
 * Lets the funnel be split by channel. Anything else counts as "direct".
 */
export function source(): string {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("src");
    const saved = localStorage.getItem("gm_src");
    if (saved) return saved;
    const v = fromUrl && /^[a-z0-9_-]{1,20}$/i.test(fromUrl) ? fromUrl.toLowerCase() : "direct";
    localStorage.setItem("gm_src", v);
    return v;
  } catch {
    return "direct";
  }
}

/** Fire-and-forget analytics (no PII: never send stations with GPS, never coordinates). */
export function track(event: TrackEvent, props: Record<string, string | number | boolean | null> = {}) {
  try {
    const src = source();
    const id = anonId();
    const body = JSON.stringify({ event, props: { src, ...props }, anonId: id });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    else fetch("/api/track", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
    // Class sheet (tab_master / tab_event), straight from the browser like the mid-term landing page.
    if (event === "view" || event === "share_open") sheetVisit(id, src);
    sheetEvent(id, event, props);
  } catch {
    /* ignore */
  }
}

export { formToParams, formToQuery, paramsToForm, type FormState } from "./form";

/* ---------- per-device conveniences (localStorage; the app works without them) ---------- */

export const read = <T>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
export const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode etc. */
  }
};

/** Last origin stations, to prefill the main screen on the next visit. */
export const lastOrigins = {
  get: (): string[] => read<string[]>("gm_last_origins", []),
  set: (o: string[]) => write("gm_last_origins", o.slice(0, 8)),
};
