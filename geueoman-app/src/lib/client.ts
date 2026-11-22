"use client";
import type { AgeGroup, Budget, Query, VibeQuery, When } from "@/engine/types";
import { normalizeWhen } from "@/engine/time";

export const EVENTS = [
  "view", "recommend", "card_open", "plan_open", "stop_swap", "place_click", "event_click", "dart", "select",
  "share_create", "share_open", "share_cta_click", "share_react", "map_open", "map_item_click", "gps_allow", "gps_deny",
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

/** Fire-and-forget analytics (no PII: never send stations with GPS, never coordinates). */
export function track(event: TrackEvent, props: Record<string, string | number | boolean | null> = {}) {
  try {
    const body = JSON.stringify({ event, props, anonId: anonId() });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    else fetch("/api/track", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch {
    /* ignore */
  }
}

export type FormState = { origins: string[]; when: When; at?: string; vibe: VibeQuery; budget: Budget; age?: AgeGroup };

export function formToParams(f: FormState): string {
  const p = new URLSearchParams();
  p.set("o", f.origins.map((o) => o.trim()).filter(Boolean).join(","));
  if (f.when !== "now") p.set("w", f.when);
  if (f.when === "custom" && f.at) p.set("t", f.at);
  if (f.vibe !== "any") p.set("v", f.vibe);
  if (f.budget !== "any") p.set("b", String(f.budget));
  if (f.age) p.set("a", f.age);
  return p.toString();
}

export function paramsToForm(p: URLSearchParams): FormState {
  const when = normalizeWhen(p.get("w"));
  const t = p.get("t");
  const at = when === "custom" && t && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) ? t : undefined;
  const vibe = (["any", "date", "drink", "cafe", "food", "walk", "culture", "shop"] as const).find((v) => v === p.get("v")) ?? "any";
  const b = p.get("b");
  const budget: Budget = b && /^[1-5]$/.test(b) ? (Number(b) as 1 | 2 | 3 | 4 | 5) : "any";
  const age = (["10", "20", "30", "40+"] as const).find((a) => a === p.get("a"));
  const origins = (p.get("o") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  return { origins, when: when === "custom" && !at ? "now" : when, at, vibe, budget, age };
}

export function formToQuery(f: FormState): Query {
  return {
    origins: f.origins.map((station) => ({ kind: "station" as const, station })),
    when: f.when,
    ...(f.when === "custom" && f.at ? { at: f.at } : {}),
    vibe: f.vibe,
    budget: f.budget,
    ...(f.age ? { age: f.age } : {}),
  };
}

/* ---------- per-device conveniences (localStorage; the app works without them) ---------- */

const read = <T>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode etc. */
  }
};

/** Places this device marked "가봤어요" — excluded from future picks (max 30, newest kept). */
export const visited = {
  list: (): string[] => read<string[]>("gm_visited", []),
  add: (id: string) => write("gm_visited", [id, ...visited.list().filter((x) => x !== id)].slice(0, 30)),
  clear: () => write("gm_visited", []),
};

/** Last origin stations, to prefill the main screen on the next visit. */
export const lastOrigins = {
  get: (): string[] => read<string[]>("gm_last_origins", []),
  set: (o: string[]) => write("gm_last_origins", o.slice(0, 8)),
};
