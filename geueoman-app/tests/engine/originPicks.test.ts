import { describe, expect, it } from "vitest";
import { getGraph, hotspots } from "@/lib/data";
import { recommend, type Query } from "@/engine";

const graph = getGraph();
const sat = { hour: 19, weekday: 6 };
const run = (origins: string[], vibe: Query["vibe"] = "any", extra: Partial<Query> = {}) =>
  recommend(
    { graph, hotspots, stations: [], clock: sat, target: sat, weeklyTop: [] },
    { origins: origins.map((station) => ({ kind: "station", station })), when: "custom", vibe, budget: "any", ...extra },
  );

describe("각자 출발점 (origin picks)", () => {
  it("강남+합정 offers both home stations; its own person only walks", () => {
    const { originPicks } = run(["강남", "합정"]);
    expect(originPicks.map((r) => r.originSpot?.originLabel).sort()).toEqual(["강남", "합정"]);
    for (const r of originPicks) {
      const own = r.travel.find((t) => t.originLabel === r.originSpot!.originLabel)!;
      // Only the walk from their own station to the area's 번화가 (V3-6), no train.
      expect(own.minutes).toBe(r.hotspot.walkIn ?? 0);
      expect(r.reasons[0]).toMatch(new RegExp(`^${r.originSpot!.originLabel}에서 (바로|걸어서 \\d+분)$`));
    }
  });

  it("ranks come after the main picks and never repeat them", () => {
    const { recommendations, originPicks } = run(["강남", "합정"]);
    expect(originPicks.map((r) => r.rank)).toEqual([4, 5]);
    const main = new Set(recommendations.map((r) => r.hotspot.id));
    for (const r of originPicks) expect(main.has(r.hotspot.id)).toBe(false);
  });

  it("is hidden when no origin station is a curated destination", () => {
    expect(run(["봉천", "신대방"]).originPicks).toEqual([]);
  });

  it("never offers a generated place, and nothing for a single origin", () => {
    for (const o of [["천안", "인천"], ["신촌", "잠실", "수원"], ["홍대입구", "성수"]]) {
      for (const r of run(o).originPicks) expect(r.hotspot.auto).toBeFalsy();
    }
    expect(run(["강남"]).originPicks).toEqual([]);
  });

  it("keeps at most two cards for bigger groups", () => {
    expect(run(["신촌", "잠실", "강남", "합정"]).originPicks.length).toBeLessThanOrEqual(2);
  });

  it("respects the vibe", () => {
    for (const r of run(["강남", "합정"], "walk").originPicks) expect(r.hotspot.vibes).toContain("walk");
  });
});
