import { describe, expect, it } from "vitest";
import { contentFact, contentKeys, contentStrength, destScore, type Hotspot, type Query } from "@/engine";

const h = (id: string, rank: Record<string, number>, counts: Record<string, number>): Hotspot =>
  ({
    id, name: id, label: id, stations: ["강남"], lat: 37.5, lng: 127, region: "seoul", district: "강남구",
    vibes: ["food"], priceLevel: 3, ageBias: { "10": 0.5, "20": 0.5, "30": 0.5, "40+": 0.5 }, baseCrowd: 2, alternatives: [],
    destTier: 2, contentRank: rank, contentCounts: counts,
  }) as unknown as Hotspot;
const q = (o: Partial<Query>): Query => ({ origins: [], when: "now", vibe: "any", budget: "any", ...o });

const rich = h("rich", { "indoor.escape": 0.95, "indoor.karaoke": 0.9, "group:play": 0.92 }, { "indoor.escape": 12, "indoor.karaoke": 31, "indoor.pc": 5 });
const none = h("none", { "indoor.escape": 0, "indoor.karaoke": 0.3, "group:play": 0.2 }, { "indoor.karaoke": 2 });

describe("content counts in the recommendation (checklist V6-6)", () => {
  it("knows which counts a query is about", () => {
    expect(contentKeys(q({ vibe: "play", picks: ["indoor.escape"] }))).toEqual(["indoor.escape"]);
    expect(contentKeys(q({ vibe: "sport" }))).toEqual(["group:sport"]);
    expect(contentKeys(q({ vibe: "drink", picks: ["drink.wine"] }))).toBeNull();
    expect(contentKeys(q({ vibe: "cafe" }))).toBeNull();
  });

  it("ranks an area with 방탈출 above one without, and only the first one matches", () => {
    const query = q({ vibe: "play", picks: ["indoor.escape"] });
    expect(contentStrength(rich, query)).toBe(0.95);
    const a = destScore(rich, query, undefined, 0);
    const b = destScore(none, query, undefined, 0);
    expect(a.dest).toBeGreaterThan(b.dest);
    expect(a.vibeMatch).toBe(true);
    expect(b.vibeMatch).toBe(false);
  });

  it("falls back to 아무거나 for an area without counts", () => {
    const bare = { ...rich, contentRank: undefined, contentCounts: undefined } as Hotspot;
    expect(contentStrength(bare, q({ vibe: "play" }))).toBeNull();
    expect(destScore(bare, q({ vibe: "play" }), undefined, 0).vibeMatch).toBe(true);
  });

  it("says what they asked for, counted", () => {
    expect(contentFact(rich, q({ vibe: "play", picks: ["indoor.escape", "indoor.karaoke"] }))).toBe("방탈출 12곳 · 노래방 31곳");
    expect(contentFact(rich, q({ vibe: "play" }))).toBe("노래방 31곳 · 방탈출 12곳");
    expect(contentFact(none, q({ vibe: "play", picks: ["indoor.escape"] }))).toBe("");
    const capped = h("capped", { "indoor.karaoke": 1 }, { "indoor.karaoke": 45 });
    expect(contentFact(capped, q({ vibe: "play", picks: ["indoor.karaoke"] }))).toBe("노래방 45곳 이상");
  });
});
