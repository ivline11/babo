import { describe, expect, it } from "vitest";
import blurbs from "../../data/area-blurbs.json";
import { recommend, type EngineContext, type Query } from "@/engine";
import { areaBlurb } from "@/lib/blurbs";
import { candidates, getGraph, hotspotById, stations } from "@/lib/data";

describe("area one-liners (feedback M1-1.2)", () => {
  it("hand-written lines belong to real areas and stay short", () => {
    for (const [id, line] of Object.entries(blurbs)) {
      expect(hotspotById.has(id), id).toBe(true);
      expect(line.length, line).toBeLessThanOrEqual(22);
      expect(line, line).toMatch(/요$/);
    }
  });

  it("every candidate gets a line, and none claims late hours we have no data for", () => {
    for (const h of candidates) {
      const line = areaBlurb(h);
      expect(line, h.label).toBeTruthy();
      expect(line).not.toMatch(/늦게|밤/);
    }
  });
});

describe("no '가장 먼 사람도 N분' (feedback M1-1.1)", () => {
  it("never appears, for two or more people, on any card", () => {
    const clock = { hour: 19, weekday: 6 };
    const ctx: EngineContext = { graph: getGraph(), hotspots: candidates, stations, clock, target: clock, weeklyTop: [] };
    for (const names of [["수원", "잠실"], ["신촌", "잠실", "부평"], ["홍대입구", "강남", "건대입구"], ["의정부", "사당"]]) {
      const q: Query = { origins: names.map((station) => ({ kind: "station", station })), when: "custom", vibe: "any", budget: "any" };
      const r = recommend(ctx, q);
      for (const c of [...r.recommendations, ...r.originPicks, ...r.more]) expect(c.reasons.join(" ")).not.toContain("가장 먼");
    }
  });
});
