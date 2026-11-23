import { CHAIN_WORDS, CONFIG, EVENT_CAN_REPLACE, PLAN_SLOTS, PLAN_SLOTS_BY_AGE } from "./config";
import { haversineM, walkMinutes } from "./graph";
import type { EventItem, PlacePoint, Plan, PlanStop, Query, SlotKind } from "./types";

export function planSlots(vibe: Query["vibe"], age?: Query["age"], rainy = false): SlotKind[] {
  // The teen "drink" entry in PLAN_SLOTS_BY_AGE has no bar slots; a teen never falls back to bar slots.
  const slots = (age && PLAN_SLOTS_BY_AGE[age]?.[vibe]) || PLAN_SLOTS[age === "10" && vibe === "drink" ? "any" : vibe];
  if (!rainy) return slots;
  // Rain/snow: outdoor slots (parks, sights) become indoor culture venues.
  return slots.map((s) =>
    (s.type === "keyword" && /공원|산책/.test(s.keyword)) || (s.type === "category" && s.code === "AT4")
      ? { type: "category" as const, code: "CT1" as const, label: "실내 구경" }
      : s,
  );
}

const PRICEY = ["오마카세", "파인다이닝", "호텔", "스테이크하우스", "코스요리"];

/** Events whose date range includes `date` (YYYY-MM-DD) within ~800 m of the point. */
export function eventsNear(events: EventItem[], lat: number, lng: number, date: string, radiusM = 800): EventItem[] {
  return events
    .filter((e) => e.startsOn <= date && date <= e.endsOn && haversineM(lat, lng, e.lat, e.lng) <= radiusM)
    .sort((a, b) => haversineM(lat, lng, a.lat, a.lng) - haversineM(lat, lng, b.lat, b.lng));
}

/**
 * Build a walking-order plan from Kakao candidates per slot.
 * candidates[i] = results for slot i (any order); pure + deterministic.
 */
export function buildPlan(input: {
  vibe: Query["vibe"];
  budget: Query["budget"];
  age?: Query["age"];
  rainy?: boolean;
  start: { lat: number; lng: number };
  candidates: PlacePoint[][];
  events: EventItem[]; // already filtered to date + distance
}): Plan {
  const slots = planSlots(input.vibe, input.age, input.rainy);
  const cheapOnly = input.budget === 1 || input.age === "10";
  const walkWeight = input.age === "40+" ? 1.6 : 1; // 40+: shorter walks between stops
  const used = new Set<string>();
  const stops: PlanStop[] = [];
  let prev = input.start;
  let total = 0;
  const anyCandidates = input.candidates.some((c) => c.length);

  slots.forEach((slot, i) => {
    const isLast = i === slots.length - 1;
    if (isLast && i >= 2 && input.events[0] && EVENT_CAN_REPLACE.includes(input.vibe)) {
      const e = input.events[0];
      const walk = Math.round(walkMinutes(haversineM(prev.lat, prev.lng, e.lat, e.lng)));
      stops.push({ slot: i, label: "오늘 행사", place: null, event: e, walkMin: walk, spares: [] });
      total += walk;
      prev = e;
      return;
    }
    const pool = (input.candidates[i] ?? []).filter(
      (p) => !used.has(p.id) && !(cheapOnly && PRICEY.some((w) => p.name.includes(w) || p.category.includes(w))),
    );
    const scored = pool
      .map((p) => {
        const fromPrev = haversineM(prev.lat, prev.lng, p.lat, p.lng);
        const chain = CHAIN_WORDS.some((w) => p.name.includes(w)) ? 400 : 0;
        return { p, s: fromPrev * walkWeight + p.accuracyRank * 60 + chain };
      })
      .sort((a, b) => a.s - b.s || a.p.id.localeCompare(b.p.id));
    const pick = scored[0]?.p ?? null;
    const spares = scored.slice(1, 1 + CONFIG.planSpares).map((x) => x.p);
    const walk = pick ? Math.round(walkMinutes(haversineM(prev.lat, prev.lng, pick.lat, pick.lng))) : 0;
    if (pick) {
      used.add(pick.id);
      prev = pick;
      total += walk;
    }
    stops.push({ slot: i, label: slot.label, place: pick, walkMin: walk, spares });
  });

  return { stops, totalWalkMin: total, events: input.events, source: anyCandidates ? "kakao" : "none" };
}
