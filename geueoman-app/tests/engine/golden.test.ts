import { describe, expect, it } from "vitest";
import goldens from "../golden/queries.json";
import { candidates as hotspots, getGraph } from "@/lib/data";
import { recommend, type Query } from "@/engine";

/** Same fixed clocks as scripts/eval.ts. */
const CLOCKS: Record<string, { hour: number; weekday: number }> = {
  weekday_day: { hour: 14, weekday: 3 },
  weekday_eve: { hour: 19, weekday: 3 },
  weekend_day: { hour: 14, weekday: 6 },
  sat_eve: { hour: 19, weekday: 6 },
  weekend_eve: { hour: 19, weekday: 0 },
};

type G = { id: string; origins: string[]; vibe: Query["vibe"]; when: string; age?: Query["age"]; budget?: Query["budget"] };
const graph = getGraph();
const run = (g: G) => {
  const c = CLOCKS[g.when];
  return recommend(
    { graph, hotspots, stations: [], clock: c, target: c, weeklyTop: [] },
    { origins: g.origins.map((station) => ({ kind: "station", station })), when: "custom", vibe: g.vibe, budget: g.budget ?? "any", ...(g.age ? { age: g.age } : {}) },
  ).recommendations;
};
const results = (goldens as G[]).map((g) => ({ g, recs: run(g) }));
const labels = (id: string) => results.find((r) => r.g.id === id)!.recs.map((r) => r.hotspot.label);

describe("golden set (checklist R)", () => {
  it("every query returns 3 places", () => {
    for (const { g, recs } of results) expect(recs, g.id).toHaveLength(3);
  });
  it("a generated place is never #1 and at most one is shown", () => {
    for (const { g, recs } of results) {
      expect(recs[0].hotspot.auto, g.id).toBeFalsy();
      expect(recs.filter((r) => r.hotspot.auto).length, g.id).toBeLessThanOrEqual(1);
    }
  });
  it("at least 25 of 30 results include a tier-1 destination", () => {
    expect(results.filter(({ recs }) => recs.some((r) => r.hotspot.destTier === 1)).length).toBeGreaterThanOrEqual(25);
  });
  it("no pick is closed at the meeting time", () => {
    for (const { g, recs } of results) for (const r of recs) expect(r.reasons, `${g.id} ${r.hotspot.label}`).not.toContain("약속 시간엔 문을 닫아요");
  });
  // Awkward v1 picks found by hand-testing on 2026-11-23 (상왕십리·신설동·봉천·신대방·노량진 1위·의왕·당정).
  it("v1 feedback regressions stay fixed", () => {
    expect(labels("g01")).not.toEqual(expect.arrayContaining(["상왕십리"]));
    expect(labels("g01")).not.toEqual(expect.arrayContaining(["신설동"]));
    expect(labels("g02")).not.toContain("봉천");
    expect(labels("g04")).not.toContain("신대방");
    expect(labels("g05")[0]).not.toBe("노량진");
    for (const bad of ["의왕", "당정"]) expect(labels("g06")).not.toContain(bad);
  });
  it("generated places never claim a judgement like 데이트하기 좋아요", () => {
    for (const { recs } of results) for (const r of recs.filter((x) => x.hotspot.auto)) expect(r.reasons.join(" ")).not.toMatch(/좋아요|많아요|있어요/);
  });
});
