/** Main-form state ⇄ URL params ⇄ engine query. Shared by client screens and server pages. */
import { COMPANIONS, VIBE_QUERIES, type AgeGroup, type Budget, type Companion, type Query, type VibeQuery, type When } from "@/engine/types";
import { normalizeWhen } from "@/engine/time";
import { parsePicks } from "@/engine/contentRoutes";
import { toEngineOrigin } from "./origin";

/**
 * 나잇대 on screen (2026-11-27): 10대 … 60대+. The area data has four buckets (10 · 20 · 30 · 40+), so 40대 · 50대 ·
 * 60대+ score as "40+"; the choice itself is kept for the screen and links.
 */
export const AGE_CHOICES = ["10", "20", "30", "40", "50", "60+"] as const;
export type AgeChoice = (typeof AGE_CHOICES)[number];
export const AGE_LABEL: Record<AgeChoice, string> = { "10": "10대", "20": "20대", "30": "30대", "40": "40대", "50": "50대", "60+": "60대+" };
export function ageForEngine(a: AgeChoice | undefined): AgeGroup | undefined {
  if (!a) return undefined;
  return a === "10" || a === "20" || a === "30" ? a : "40+";
}

export type FormState = {
  origins: string[];
  when: When;
  at?: string;
  vibe: VibeQuery;
  /** 누구랑 (친구 · 연인 · 동료·모임 · 가족); none = not said. */
  companion?: Companion;
  /** Detail chips under the vibe button ("indoor.escape"), optional (checklist V6-1). */
  picks?: string[];
  /** Not asked on screen any more (2026-11-27); stays "any" unless an old link carries it. */
  budget: Budget;
  age?: AgeChoice;
};

export function formToParams(f: FormState): string {
  const p = new URLSearchParams();
  p.set("o", f.origins.map((o) => o.trim()).filter(Boolean).join(","));
  if (f.when !== "now") p.set("w", f.when);
  if (f.when === "custom" && f.at) p.set("t", f.at);
  if (f.vibe !== "any") p.set("v", f.vibe);
  if (f.companion) p.set("g", f.companion);
  if (f.picks?.length) p.set("k", f.picks.join(","));
  // 예산 is no longer asked (2026-11-27): links don't carry it.
  if (f.age) p.set("a", f.age);
  return p.toString();
}

export function paramsToForm(p: URLSearchParams): FormState {
  const when = normalizeWhen(p.get("w"));
  const t = p.get("t");
  const at = when === "custom" && t && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) ? t : undefined;
  const vibe0 = VIBE_QUERIES.find((v) => v === p.get("v")) ?? "any";
  // 데이트 used to be a "뭐할까" (v=date); since 2026-11-27 it is 누구랑 = 연인. Old links keep working.
  const companion = COMPANIONS.find((c) => c === p.get("g")) ?? (vibe0 === "date" ? "couple" : undefined);
  const vibe = vibe0 === "date" ? "any" : vibe0;
  const b = p.get("b");
  // 예산 removed from the screen (2026-11-27, little weight in the ranking): old links' b= is ignored.
  void b;
  const budget: Budget = "any";
  const picks = parsePicks(p.get("k"));
  const a = p.get("a");
  const age = a === "40+" ? "40" : AGE_CHOICES.find((x) => x === a);
  const origins = (p.get("o") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  return { origins, when: when === "custom" && !at ? "now" : when, at, vibe, ...(companion ? { companion } : {}), ...(picks.length ? { picks } : {}), budget, age };
}

export function formToQuery(f: FormState): Query {
  return {
    origins: f.origins.map((t) => toEngineOrigin(t)),
    when: f.when,
    ...(f.when === "custom" && f.at ? { at: f.at } : {}),
    vibe: f.vibe,
    ...(f.companion ? { companion: f.companion } : {}),
    ...(f.picks?.length ? { picks: f.picks } : {}),
    budget: f.budget,
    ...(f.age ? { age: ageForEngine(f.age) } : {}),
  };
}
