import { describe, expect, it } from "vitest";
import { CONFIG, haversineM, walkMinutes } from "@/engine";
import { areaById, candidates, hotspots, hubAccessMinutes, hubs } from "@/lib/data";

const hubCands = candidates.filter((h) => h.id.startsWith("hub-"));

describe("번화가 away from the subway as candidates (V5-3)", () => {
  it("adds only reachable 번화가, as generated places", () => {
    expect(hubCands.length).toBeGreaterThan(30);
    for (const h of hubCands) {
      const raw = hubs.find((x) => x.id === h.id)!;
      expect(raw.stationM).toBeLessThanOrEqual(CONFIG.hubs.maxStationM);
      expect(h.auto).toBe(true);
      expect(h.destTier).toBe(3);
    }
    expect(candidates.slice(0, hotspots.length)).toEqual(hotspots);
  });

  it("never repeats a street that is already a candidate", () => {
    for (const h of hubCands)
      for (const c of hotspots)
        if (c.lat != null && c.lng != null && c.id !== h.id) expect(haversineM(c.lat, c.lng, h.lat!, h.lng!), `${h.label} ~ ${c.label}`).toBeGreaterThan(300);
  });

  it("walks a short last stretch, takes the bus estimate for a long one", () => {
    expect(hubAccessMinutes(600)).toBe(Math.round(walkMinutes(600)));
    expect(hubAccessMinutes(2400)).toBeLessThan(walkMinutes(2400));
  });

  it("the area screen uses the same minutes as the card", () => {
    for (const h of hubCands.slice(0, 10)) expect(areaById(h.id)?.walkIn).toBe(h.walkIn);
  });
});
