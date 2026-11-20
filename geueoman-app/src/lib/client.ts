"use client";
import type { AgeGroup, Query, VibeQuery, When } from "@/engine/types";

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

export type FormState = { origins: string[]; when: When; vibe: VibeQuery; budget: Query["budget"]; age?: AgeGroup };

export function formToParams(f: FormState): string {
  const p = new URLSearchParams();
  p.set("o", f.origins.map((o) => o.trim()).filter(Boolean).join(","));
  if (f.when !== "now") p.set("w", f.when);
  if (f.vibe !== "any") p.set("v", f.vibe);
  if (f.budget !== "any") p.set("b", String(f.budget));
  if (f.age) p.set("a", f.age);
  return p.toString();
}

export function paramsToForm(p: URLSearchParams): FormState {
  const when = (["now", "tonight", "weekend"] as const).find((w) => w === p.get("w")) ?? "now";
  const vibe = (["any", "date", "drink", "cafe", "food", "walk", "culture", "shop"] as const).find((v) => v === p.get("v")) ?? "any";
  const b = p.get("b");
  const budget = b === "1" || b === "2" || b === "3" ? (Number(b) as 1 | 2 | 3) : "any";
  const age = (["10", "20", "30", "40+"] as const).find((a) => a === p.get("a"));
  const origins = (p.get("o") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  return { origins, when, vibe, budget, age };
}

export function formToQuery(f: FormState): Query {
  return {
    origins: f.origins.map((station) => ({ kind: "station" as const, station })),
    when: f.when,
    vibe: f.vibe,
    budget: f.budget,
    ...(f.age ? { age: f.age } : {}),
  };
}
