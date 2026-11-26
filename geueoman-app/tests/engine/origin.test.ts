import { describe, expect, it } from "vitest";
import edges from "../../data/subway/edges.json";
import { hotspots } from "@/lib/data";
import { buildGraph, scoreRows, type EngineContext } from "@/engine";
import { canonicalOrigin, formatOrigin, isNearToken, originLabel, originStation, parseOrigin, toEngineOrigin } from "@/lib/origin";
import { decodeQuery, encodeQuery } from "@/lib/schemas";

const graph = buildGraph(edges as Record<string, string>);
const ctx: EngineContext = { graph, hotspots, stations: [], clock: { hour: 19, weekday: 6 }, weeklyTop: [] };

describe("origin tokens (V5-1)", () => {
  it("plain stations stay plain, aliases resolve", () => {
    expect(canonicalOrigin("홍대")).toBe("홍대입구");
    expect(canonicalOrigin("잠실역")).toBe("잠실");
    expect(isNearToken("신촌")).toBe(false);
    expect(toEngineOrigin("신촌")).toEqual({ kind: "station", station: "신촌" });
  });

  it("near tokens keep station names and walking minutes only", () => {
    const t = formatOrigin([
      { station: "신촌", walk: 6 },
      { station: "이대", walk: 11 },
    ]);
    expect(t).toBe("신촌+6/이대+11");
    expect(parseOrigin(t)).toEqual([
      { station: "신촌", walk: 6 },
      { station: "이대", walk: 11 },
    ]);
    expect(originLabel(t)).toBe("신촌 근처");
    expect(originStation(t)).toBe("신촌");
    expect(toEngineOrigin(t)).toEqual({ kind: "near", stops: [{ station: "신촌", walk: 6 }, { station: "이대", walk: 11 }] });
  });

  it("rejects unknown stations, caps walks and stops", () => {
    expect(canonicalOrigin("없는역+5")).toBeNull();
    expect(parseOrigin("신촌+99")).toEqual([{ station: "신촌", walk: 30 }]);
    expect(parseOrigin("신촌+1/이대+2/아현+3/충정로+4")).toHaveLength(3);
    expect(parseOrigin("신촌+1/신촌+5")).toEqual([{ station: "신촌", walk: 1 }]);
  });

  it("survives the signed queryId round trip", () => {
    const id = encodeQuery({ s: ["신촌+6/이대+11", "잠실"], w: "now", v: "any", b: "any" });
    expect(decodeQuery(id)?.s).toEqual(["신촌+6/이대+11", "잠실"]);
  });

  it("engine: walking to the station is part of the trip, the closest useful station wins", () => {
    const area = hotspots.find((h) => h.stations[0] === "잠실" && !h.walkIn) ?? hotspots.find((h) => h.stations[0] === "잠실")!;
    const one = (origin: Parameters<typeof toEngineOrigin>[0]) =>
      scoreRows({ ...ctx, hotspots: [area] }, { origins: [toEngineOrigin(origin)], when: "now", vibe: "any", budget: "any" }).rows[0].travel[0];
    const plain = one("신촌");
    const walk = one("신촌+8");
    expect(walk.minutes).toBe(plain.minutes + 8);
    expect(walk.originLabel).toBe("신촌 근처");
    // A second station that is closer by rail can beat the first despite a longer walk.
    const both = one("신촌+8/잠실+20");
    expect(both.minutes).toBeLessThanOrEqual(Math.min(walk.minutes, 20 + (area.walkIn ?? 0)));
  });
});

import { resolveOrigins, type Query } from "@/engine";
import { getGraph } from "@/lib/data";

describe("near origins are checked (security review 2026-11-26)", () => {
  const ctx = { graph: getGraph(), hotspots, stations: [], clock: { hour: 14, weekday: 3 }, target: { hour: 14, weekday: 3 }, weeklyTop: [] };
  const q = (stops: { station: string; walk: number }[]): Query => ({ origins: [{ kind: "near", stops }], when: "now", vibe: "any", budget: "any" });
  it("refuses a near origin with a made-up station instead of carrying it along", () => {
    expect(() => resolveOrigins(ctx as never, q([{ station: "신촌", walk: 5 }, { station: "<script>", walk: 3 }]))).toThrow();
    expect(resolveOrigins(ctx as never, q([{ station: "신촌", walk: 5 }, { station: "이대", walk: 9 }]))[0].sources).toHaveLength(2);
  });
  it("never echoes an unparsable token as a label", () => {
    expect(originLabel("<b>hi</b>+9999")).toBe("출발지");
  });
});
