"use client";

/**
 * Class-sheet log (owner 2026-12-02): the same Google Sheet the mid-term landing page wrote to, the same way — the
 * visitor's browser calls the Apps Script web app with `?action=insert&table=…&data=…`.
 *   tab_master: one row per visit  (id, landingUrl, ip, referer, time_stamp, utm, device)
 *   tab_event : one row per action (id, event, detail, time_stamp)
 * Supabase `analytics` keeps the full record either way; this is a copy for the class dashboard.
 *
 * Privacy (the sheet is public): `ip` is always empty (the app never collects IPs); `landingUrl` keeps only the path
 * (share ids masked as /s/:id) and ?src/?utm (result URLs carry station names); `referer` is the other site's origin only. Skipped for automated browsers (E2E) and localhost, so tests never write rows.
 */
const SCRIPT =
  process.env.NEXT_PUBLIC_SHEET_SCRIPT_URL ||
  "https://script.google.com/macros/s/AKfycbwATt0KyrRYnPUfUta5zatJ-3__cj_38od5o0lL-BYs8EKP2PRNRvKalWmEmmcmn7kt-A/exec";

function counted(): boolean {
  try {
    if (navigator.webdriver) return false;
    const h = location.hostname;
    return h !== "localhost" && h !== "127.0.0.1" && !h.endsWith(".local");
  } catch {
    return false;
  }
}

/** The sheet runs a cell that starts with = + - @ as a formula: keep ours plain text. */
const cell = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.slice(0, max) : v == null ? "" : String(v).slice(0, max);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

/** "YYYY-MM-DD HH:mm:ss" in KST, whatever the device's time zone. */
function kstStamp(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().replace("T", " ").slice(0, 19);
}

function insert(table: "tab_master" | "tab_event", row: Record<string, string>) {
  if (!SCRIPT || !counted()) return;
  const url = `${SCRIPT}?action=insert&table=${table}&data=${encodeURIComponent(JSON.stringify(row))}`;
  // no-cors: the script runs on the request itself; we never need the answer.
  fetch(url, { mode: "no-cors", keepalive: true }).catch(() => {});
}

export function sheetVisit(id: string, src: string) {
  try {
    const q = new URLSearchParams(location.search);
    const keep = new URLSearchParams();
    for (const k of ["src", "utm"]) {
      const v = q.get(k);
      // Same rule as ?src: short id-like tags only, anything else is dropped.
      if (v && /^[a-z0-9_-]{1,40}$/i.test(v)) keep.set(k, v);
    }
    // The sheet is public: a share id would open that share (with its stations), so it is masked.
    const path = location.pathname.replace(/^\/s\/[^/]+/, "/s/:id");
    const landingUrl = `${location.origin}${path}${keep.size ? `?${keep}` : ""}`;
    // Only where the visit came from (site), never the full address.
    let referer = "";
    try {
      const r = document.referrer ? new URL(document.referrer) : null;
      if (r && r.origin !== location.origin) referer = r.origin;
    } catch {
      /* unparsable referrer → empty */
    }
    insert("tab_master", {
      id: cell(id, 12),
      landingUrl: cell(landingUrl, 200),
      ip: "",
      referer: cell(referer, 100),
      time_stamp: kstStamp(),
      utm: cell(keep.get("utm") ?? (src !== "direct" ? src : ""), 40),
      device: /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ? "mobile" : "desktop",
    });
  } catch {
    /* ignore */
  }
}

export function sheetEvent(id: string, event: string, props: Record<string, unknown>) {
  const detail = props.hotspot ?? props.area ?? props.channel ?? props.tab ?? props.vibe ?? "";
  insert("tab_event", { id: cell(id, 12), event: cell(event, 30), detail: cell(detail, 60), time_stamp: kstStamp() });
}
