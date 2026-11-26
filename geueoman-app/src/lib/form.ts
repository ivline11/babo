/** Main-form state ⇄ URL params ⇄ engine query. Shared by client screens and server pages. */
import { VIBE_QUERIES, type AgeGroup, type Budget, type Query, type VibeQuery, type When } from "@/engine/types";
import { normalizeWhen } from "@/engine/time";
import { parsePicks } from "@/engine/contentRoutes";
import { toEngineOrigin } from "./origin";

export type FormState = {
  origins: string[];
  when: When;
  at?: string;
  vibe: VibeQuery;
  /** Detail chips under the vibe button ("indoor.escape"), optional (checklist V6-1). */
  picks?: string[];
  budget: Budget;
  age?: AgeGroup;
};

export function formToParams(f: FormState): string {
  const p = new URLSearchParams();
  p.set("o", f.origins.map((o) => o.trim()).filter(Boolean).join(","));
  if (f.when !== "now") p.set("w", f.when);
  if (f.when === "custom" && f.at) p.set("t", f.at);
  if (f.vibe !== "any") p.set("v", f.vibe);
  if (f.picks?.length) p.set("k", f.picks.join(","));
  if (f.budget !== "any") p.set("b", String(f.budget));
  if (f.age) p.set("a", f.age);
  return p.toString();
}

export function paramsToForm(p: URLSearchParams): FormState {
  const when = normalizeWhen(p.get("w"));
  const t = p.get("t");
  const at = when === "custom" && t && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) ? t : undefined;
  const vibe = VIBE_QUERIES.find((v) => v === p.get("v")) ?? "any";
  const b = p.get("b");
  // "2만 이하" (b=1) is gone (V6-1): old links open as 2~5만.
  const budget: Budget = b && /^[1-5]$/.test(b) ? (Math.max(2, Number(b)) as 2 | 3 | 4 | 5) : "any";
  const picks = parsePicks(p.get("k"));
  const age = (["10", "20", "30", "40+"] as const).find((a) => a === p.get("a"));
  const origins = (p.get("o") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  return { origins, when: when === "custom" && !at ? "now" : when, at, vibe, ...(picks.length ? { picks } : {}), budget, age };
}

export function formToQuery(f: FormState): Query {
  return {
    origins: f.origins.map((t) => toEngineOrigin(t)),
    when: f.when,
    ...(f.when === "custom" && f.at ? { at: f.at } : {}),
    vibe: f.vibe,
    ...(f.picks?.length ? { picks: f.picks } : {}),
    budget: f.budget,
    ...(f.age ? { age: f.age } : {}),
  };
}
