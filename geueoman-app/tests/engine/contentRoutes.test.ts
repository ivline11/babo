import { describe, expect, it } from "vitest";
import { contentRoutes, hashSeed } from "@/engine/contentRoutes";
import type { AreaPlace, AreaTabId } from "@/engine/area";

let n = 0;
const p = (tab: AreaTabId, sub: string | null, o: Partial<AreaPlace> = {}): AreaPlace => {
  n++;
  return { id: `${tab}-${sub}-${n}`, name: `${tab}${n}`, path: "", category: "", lat: 37.5 + n * 1e-4, lng: 127, url: "", tab, sub, distM: 100 + n, blog: null, hot: false, ...o };
};

const pool = () => ({
  food: [p("food", "korean"), p("food", "meat"), p("food", "snack"), p("food", "sushi"), p("food", "pizza"), p("food", "korean")],
  cafe: [p("cafe", "cafe"), p("cafe", "dessert"), p("cafe", "cafe"), p("cafe", "bakery")],
  indoor: [p("indoor", "escape"), p("indoor", "karaoke"), p("indoor", "karaoke"), p("indoor", "board")],
  drink: [p("drink", "izakaya"), p("drink", "pocha"), p("drink", "wine")],
  exp: [p("exp", "craft"), p("exp", "photo")],
  culture: [p("culture", "gallery"), p("culture", "cinema")],
  sport: [p("sport", "bowling")],
});

describe("content routes (checklist V6-2)", () => {
  it("gives each pick its own route and one with all picks, before the rest", () => {
    const r = contentRoutes(pool(), { vibe: "play", picks: ["indoor.escape", "indoor.karaoke"], seed: 1 });
    expect(r[0].flow).toContain("방탈출");
    expect(r[1].flow).toContain("노래방");
    expect(r[2].flow).toEqual(expect.arrayContaining(["방탈출", "노래방"]));
    expect(r.slice(0, 3).every((x) => x.picked)).toBe(true);
    expect(r.length).toBeGreaterThanOrEqual(6);
  });

  it("shows only the flow: kinds of stops, food + activity + café", () => {
    const r = contentRoutes(pool(), { vibe: "any", seed: 3 });
    for (const x of r) {
      expect(x.flow.length).toBe(x.stops.length);
      expect(x.flow.some((f) => f === "식사" || f === "카페")).toBe(true);
    }
  });

  it("never gives teens a drink route", () => {
    const r = contentRoutes(pool(), { vibe: "drink", age: "10", seed: 1 });
    expect(r.flatMap((x) => x.stops).some((s) => s.tab === "drink")).toBe(false);
  });

  it("leaves day-only places out of evening routes", () => {
    const r = contentRoutes(pool(), { vibe: "exp", evening: true, seed: 1 });
    expect(r.flatMap((x) => x.flow)).not.toContain("공방");
    expect(r.flatMap((x) => x.flow)).not.toContain("미술관");
  });

  it("puts the chosen vibe's group first and does not reuse an activity place", () => {
    const r = contentRoutes(pool(), { vibe: "sport", seed: 2 });
    expect(r[0].title).toBe("운동 동선");
    const mids = r.map((x) => x.stops.find((s) => s.tab !== "food" && s.tab !== "cafe")?.id).filter(Boolean);
    expect(new Set(mids).size).toBe(mids.length);
  });

  it("drink routes go eat → bar → 2차", () => {
    const r = contentRoutes(pool(), { vibe: "drink", seed: 5 });
    const drink = r.find((x) => x.title === "술 동선")!;
    expect(drink.stops[0].tab).toBe("food");
    expect(drink.stops[1].tab).toBe("drink");
  });

  it("is the same for the same seed and varies the order across seeds", () => {
    const same = pool();
    const a = contentRoutes(same, { vibe: "any", seed: 7 });
    expect(contentRoutes(same, { vibe: "any", seed: 7 })).toEqual(a);
    const shapes = new Set(Array.from({ length: 20 }, (_, i) => contentRoutes(pool(), { vibe: "play", seed: hashSeed(`s${i}`) })[0].flow.join(">")));
    expect(shapes.size).toBeGreaterThan(1);
  });

  it("keeps pricey places back on a small budget", () => {
    const r = contentRoutes({ ...pool(), food: [p("food", "sushi", { distM: 10 }), p("food", "snack", { distM: 300 })] }, { vibe: "any", budget: 2, seed: 1 });
    expect(r[0].stops.find((s) => s.tab === "food")?.sub).toBe("snack");
  });
});

describe("stop order is mixed (owner 2026-11-26)", () => {
  it("does not start every route with 식사", () => {
    const firsts = Array.from({ length: 40 }, (_, i) => contentRoutes(pool(), { vibe: "play", seed: hashSeed(`m${i}`) })).flat().map((r) => r.flow[0]);
    const food = firsts.filter((f) => f === "식사").length / firsts.length;
    expect(food).toBeGreaterThan(0.2);
    expect(food).toBeLessThan(0.65);
  });
});

describe("40대+ walk less (V6-3)", () => {
  it("takes the nearer café over a 🔥 one further from the activity", () => {
    const base = { lat: 37.5, lng: 127 };
    const at = (m: number) => ({ lat: base.lat + m / 111_000, lng: base.lng });
    const pool = {
      indoor: [p("indoor", "board", { ...at(0) })],
      food: [p("food", "korean", { ...at(-100) })],
      cafe: [p("cafe", "cafe", { id: "far-hot", hot: true, ...at(600) }), p("cafe", "cafe", { id: "near", ...at(250) })],
    };
    const pickCafe = (age?: "40+") => contentRoutes(pool, { vibe: "play", age, seed: 1 })[0].stops.find((s) => s.tab === "cafe")?.id;
    expect(pickCafe()).toBe("far-hot");
    expect(pickCafe("40+")).toBe("near");
  });
});

describe("reasons for the new vibes", () => {
  it("never shows an empty reason for 놀거리·운동·체험 (no dangling comma on the card)", async () => {
    const { getGraph, hotspots } = await import("@/lib/data");
    const { recommend } = await import("@/engine");
    const c = { hour: 14, weekday: 3 };
    for (const vibe of ["play", "sport", "exp"] as const) {
      const recs = recommend(
        { graph: getGraph(), hotspots, stations: [], clock: c, target: c, weeklyTop: [] },
        { origins: [{ kind: "station", station: "을지로입구" }, { kind: "station", station: "강남" }], when: "custom", vibe, budget: "any" },
      ).recommendations;
      for (const r of recs) expect(r.reasons.every((x) => x.trim().length > 0), `${vibe} ${r.hotspot.label}`).toBe(true);
    }
  });
});
