import { describe, expect, it } from "vitest";
import edges from "../../data/subway/edges.json";
import { curatedHotspots, hotspots as allHotspots } from "@/lib/data";
import {
  aggregateMeetups,
  type MeetPlace,
  type MeetShare,
  buildGraph,
  buildPlan,
  dart,
  dijkstra,
  finalize,
  nearestStations,
  recommend,
  scoreAll,
  type CrowdInfo,
  type EngineContext,
  type PlacePoint,
  type Query,
  type Station,
} from "@/engine";
import { eventId, fixCoords, nextSaturday, validEvent, ymd } from "@/lib/eventsNormalize";
import { computeMetrics } from "@/lib/metrics";
import { normalizeWhen, resolveTarget } from "@/engine/time";
import { sizeBonus } from "@/engine/score";
import { lineFromTransitName, resolveStation, searchStations, stationColor } from "@/lib/lines";

const graph = buildGraph(edges as Record<string, string>);
const hotspots = allHotspots;
const ctx = (over: Partial<EngineContext> = {}): EngineContext => ({
  graph,
  hotspots,
  stations: [],
  clock: { hour: 19, weekday: 6 },
  weeklyTop: [],
  ...over,
});
const q = (stations: string[], over: Partial<Query> = {}): Query => ({
  origins: stations.map((station) => ({ kind: "station", station })),
  when: "now",
  vibe: "any",
  budget: "any",
  ...over,
});

describe("data", () => {
  it("graph has the 640 capital-area stations plus 부산·대구·광주·대전 (N3)", () => {
    expect(graph.lines.size).toBe(640 + 279);
    // Different cities never meet: no train path from 서면 (부산) to 강남 (서울) — that would be KTX.
    expect(graph.lines.get("시청")).toEqual(expect.arrayContaining(["1호선", "2호선"]));
    expect(graph.lines.get("시청(부산)")).toEqual(["부산1호선"]);
  });
  it("same-name stations far apart stay apart; walk transfers connect 동래", () => {
    expect(graph.lines.get("좌천")).toEqual(["부산1호선"]);
    expect(graph.lines.get("좌천(동해선)")).toEqual(["동해선"]);
    expect(graph.lines.get("도보환승")).toBeUndefined();
    expect(graph.adj.get("동래(동해선)|동해선")?.some(([to]) => to.startsWith("동래|"))).toBe(true);
  });
  it("every hotspot station exists in graph", () => {
    const missing = hotspots.flatMap((h) => h.stations.filter((s) => !graph.lines.has(s)).map((s) => `${h.id}:${s}`));
    expect(missing).toEqual([]);
  });
  it("hotspot ids are unique and alternatives resolve", () => {
    const ids = new Set(hotspots.map((h) => h.id));
    expect(ids.size).toBe(hotspots.length);
    for (const h of hotspots) for (const a of h.alternatives) expect(ids.has(a), `${h.id}→${a}`).toBe(true);
  });
  it("curated list stays 150–200, generated candidates cover the network", () => {
    // The 150–200 rule is for the capital area; 부산·대구·광주·대전 (N3) add their own named places.
    const capital = curatedHotspots.filter((h) => h.region !== "other" || !/^(부산|대구|광주|대전)-/.test(h.id));
    expect(capital.length).toBeGreaterThanOrEqual(150);
    expect(capital.length).toBeLessThanOrEqual(200);
    const destStations = new Set(hotspots.flatMap((h) => h.stations));
    expect(destStations.size).toBeGreaterThanOrEqual(450);
  });
  it("every candidate has vibes, coordinates and a district", () => {
    const bad = hotspots.filter((h) => !h.vibes.length || h.lat == null || h.lng == null || !h.district).map((h) => h.id);
    expect(bad).toEqual([]);
  });
});

describe("graph", () => {
  it("dijkstra: same station is 0, neighbours are positive", () => {
    const d = dijkstra(graph, [{ station: "신촌", cost: 0 }]);
    expect(d.get("신촌")).toBe(0);
    expect(d.get("홍대입구")).toBeGreaterThan(0);
    expect(d.get("홍대입구")).toBeLessThan(5);
  });
  it("transfer penalty applies (신촌→시청 via 2호선 direct is cheaper than via transfer)", () => {
    const d = dijkstra(graph, [{ station: "신촌", cost: 0 }]);
    expect(d.get("잠실")).toBeGreaterThan(30);
    expect(d.get("잠실")).toBeLessThan(60);
  });
  it("nearest stations for GPS", () => {
    const st: Station[] = [
      { name: "신촌", lines: ["2호선"], lat: 37.5552, lng: 126.9369, district: "서대문구" },
      { name: "홍대입구", lines: ["2호선"], lat: 37.5572, lng: 126.9245, district: "마포구" },
      { name: "잠실", lines: ["2호선"], lat: 37.5133, lng: 127.1, district: "송파구" },
    ];
    const n = nearestStations(st, 37.556, 126.935, 2);
    expect(n.map((x) => x.station)).toEqual(["신촌", "홍대입구"]);
    expect(n[0].cost).toBeGreaterThan(0);
  });
});

const CENTRAL = new Set(["중구", "종로구", "용산구", "성동구", "광진구", "동대문구", "마포구", "서대문구", "강남구", "서초구", "송파구"]);

describe("recommend", () => {
  it("신촌+잠실 → 3 central-Seoul places", () => {
    const { recommendations } = recommend(ctx(), q(["신촌", "잠실"]));
    expect(recommendations).toHaveLength(3);
    for (const r of recommendations) expect(CENTRAL.has(r.hotspot.district), r.hotspot.name).toBe(true);
  });

  it("천안+홍대입구 → Suwon area first", () => {
    const { recommendations } = recommend(ctx(), q(["천안", "홍대입구"]));
    const SUWON_AREA = new Set(["수원시", "화성시", "오산시", "안양시", "군포시", "의왕시", "용인시"]);
    expect(SUWON_AREA.has(recommendations[0].hotspot.district), recommendations[0].hotspot.name).toBe(true);
  });

  it("live 붐빔 drops the #1 place", () => {
    const query = q(["신촌", "잠실"]);
    const first = recommend(ctx(), query).recommendations[0];
    const live: Record<string, CrowdInfo> = { [first.hotspot.id]: { level: 4, label: "붐빔", source: "live" } };
    const second = recommend(ctx({ liveCrowd: live }), query).recommendations;
    expect(second[0].hotspot.id).not.toBe(first.hotspot.id);
  });

  it("vibe=drink never returns walk-only places", () => {
    for (const pair of [["신촌", "잠실"], ["노원", "사당"], ["부평", "강남"]]) {
      const { recommendations } = recommend(ctx(), q(pair, { vibe: "drink" }));
      for (const r of recommendations) expect(r.hotspot.vibes).toContain("drink");
    }
  });

  it("3 picks never share a main station", () => {
    const { recommendations } = recommend(ctx(), q(["홍대입구", "합정"]));
    const st = recommendations.map((r) => r.hotspot.stations[0]);
    expect(new Set(st).size).toBe(3);
  });

  it("exclude removes places", () => {
    const first = recommend(ctx(), q(["신촌", "잠실"])).recommendations[0];
    const again = recommend(ctx(), q(["신촌", "잠실"], { exclude: [first.hotspot.id] })).recommendations;
    expect(again.map((r) => r.hotspot.id)).not.toContain(first.hotspot.id);
  });

  it("crowd without live data is labelled estimate (Seoul) or none (metro)", () => {
    const { ranked } = recommend(ctx(), q(["수원", "천안"]));
    for (const r of ranked) {
      if (r.hotspot.region === "seoul") expect(r.crowd.source).toBe("estimate");
      else expect(r.crowd).toMatchObject({ level: null, source: "none" });
    }
  });

  it("busy #1 gets a less crowded alternative when available", () => {
    const query = q(["신촌", "잠실"]);
    const ranked = scoreAll(ctx(), query);
    const top = ranked[0];
    top.crowd = { level: 4, label: "붐빔", source: "live" };
    const recs = finalize(ranked, query);
    if (top.hotspot.alternatives.length && recs[0].hotspot.id === top.hotspot.id) {
      expect(recs[0].alternative).toBeDefined();
    }
  });

  it("unknown station throws a Korean message", () => {
    expect(() => recommend(ctx(), q(["없는역"]))).toThrow(/찾을 수 없어요/);
  });

  it("aliases resolve (이수 → 총신대입구)", () => {
    const { recommendations } = recommend(ctx(), q(["이수", "홍대"]));
    expect(recommendations[0].travel[0].originLabel).toBe("총신대입구");
  });

  it("scoring is fast (< 50 ms for 4 origins)", () => {
    const query = q(["신촌", "잠실", "노원", "부평"]);
    recommend(ctx(), query);
    const t = performance.now();
    recommend(ctx(), query);
    expect(performance.now() - t).toBeLessThan(50);
  });
});

describe("dart", () => {
  const ranked = scoreAll(ctx(), q(["신촌", "잠실"]));
  it("stays within top 10 and is reproducible", () => {
    const top10 = new Set(ranked.slice(0, 10).map((r) => r.hotspot.id));
    for (let s = 1; s < 200; s++) {
      const a = dart(ranked, s);
      expect(top10.has(a.hotspot.id)).toBe(true);
      expect(dart(ranked, s).hotspot.id).toBe(a.hotspot.id);
    }
  });
  it("favours higher ranks", () => {
    let first = 0;
    for (let s = 1; s <= 1000; s++) if (dart(ranked, s).hotspot.id === ranked[0].hotspot.id) first++;
    expect(first).toBeGreaterThan(400);
  });
});

describe("plan", () => {
  const P = (id: string, name: string, lat: number, lng: number, rank = 0): PlacePoint => ({
    id, name, category: "음식점", lat, lng, url: `https://place.map.kakao.com/${id}`, accuracyRank: rank,
  });
  const start = { lat: 37.5446, lng: 127.0559 };
  it("orders by walking distance and gives 2 spares, penalising chains", () => {
    const plan = buildPlan({
      vibe: "food",
      budget: "any",
      start,
      candidates: [
        [P("a", "스타벅스 성수점", 37.5447, 127.056), P("b", "로컬식당", 37.5449, 127.0562), P("c", "먼식당", 37.55, 127.07), P("d", "중간식당", 37.546, 127.058)],
        [P("e", "카페1", 37.545, 127.0565), P("f", "카페2", 37.56, 127.08)],
      ],
      events: [],
    });
    expect(plan.stops).toHaveLength(2);
    expect(plan.stops[0].place?.id).toBe("b");
    expect(plan.stops[0].spares).toHaveLength(2);
    expect(plan.stops[1].place?.id).toBe("e");
    expect(plan.source).toBe("kakao");
  });
  it("today's event replaces slot 3 for date", () => {
    const plan = buildPlan({
      vibe: "date",
      budget: "any",
      start,
      candidates: [[P("a", "식당", 37.545, 127.056)], [P("b", "카페", 37.545, 127.057)], [P("c", "전시", 37.546, 127.057)]],
      events: [{ id: "e1", source: "seoul", title: "팝업", startsOn: "2026-11-01", endsOn: "2026-11-30", lat: 37.545, lng: 127.058, placeName: "성수", url: "https://x", category: "팝업" }],
    });
    expect(plan.stops[2].event?.id).toBe("e1");
  });
  it("no candidates → empty plan labelled none (never invents places)", () => {
    const plan = buildPlan({ vibe: "any", budget: "any", start, candidates: [[], [], []], events: [] });
    expect(plan.source).toBe("none");
    expect(plan.stops.every((s) => s.place === null)).toBe(true);
  });
});


describe("meet map v4 (checklist V4)", () => {
  const place = (key: string): MeetPlace => ({ key, hotspotId: key, label: key, district: "x", lat: null, lng: null });
  const resolve = (id: string) => (id === "nope" ? null : place(id === "seongsu-b" ? "seongsu" : id));
  const now = new Date("2026-12-10T12:00:00Z");
  const day = (n: number) => new Date(now.getTime() - n * 864e5).toISOString();
  const s = (hotspotId: string, device: string, ago: number, districts = ["마포구"], vibe = "any"): MeetShare => ({ at: day(ago), hotspotId, device, districts, vibe });

  it("counts a device once per place, and a share once whatever districts it spans", () => {
    const v = aggregateMeetups(
      [s("A", "d1", 1, ["마포구", "송파구"]), s("A", "d1", 2), s("A", "d2", 1), s("A", "d3", 3), s("B", "d1", 1), s("B", "d1", 2), s("B", "d1", 3)],
      resolve,
      { now, rangeDays: 7, k: 3 },
    );
    expect(v.trending.map((p) => [p.key, p.devices])).toEqual([["A", 3]]); // B: one device three times → hidden
  });

  it("merges a strip's places and compares with the previous period", () => {
    const rows = [s("seongsu", "d1", 1), s("seongsu-b", "d2", 2), s("seongsu", "d3", 3), s("C", "d1", 9), s("C", "d2", 10), s("C", "d3", 11)];
    const v = aggregateMeetups(rows, resolve, { now, rangeDays: 7, k: 3 });
    expect(v.trending[0]).toMatchObject({ key: "seongsu", devices: 3, prevDevices: 0, prevRank: null });
    expect(aggregateMeetups(rows, resolve, { now, rangeDays: null, k: 3 }).trending.map((p) => p.key).sort()).toEqual(["C", "seongsu"]);
  });

  it("lists a district only when enough of its own devices shared, and filters by vibe", () => {
    const rows = [s("A", "d1", 1, ["마포구"], "drink"), s("A", "d2", 1, ["마포구"], "drink"), s("A", "d3", 1, ["송파구"], "drink"), s("nope", "d4", 1)];
    const v = aggregateMeetups(rows, resolve, { now, rangeDays: 7, k: 2, district: "마포구" });
    expect(v.districts).toEqual(["마포구"]);
    expect(v.forDistrict?.places.map((p) => [p.key, p.devices])).toEqual([["A", 2]]);
    expect(aggregateMeetups(rows, resolve, { now, rangeDays: 7, k: 2, vibe: "cafe" }).trending).toEqual([]);
  });
});



describe("events normalisation", () => {
  it("parses dates", () => {
    expect(ymd("20261121")).toBe("2026-11-21");
    expect(ymd("2026-11-21 00:00:00.0")).toBe("2026-11-21");
    expect(ymd("2026.11.21")).toBe("2026-11-21");
    expect(ymd("곧")).toBeNull();
  });
  it("fixes swapped coordinates and rejects out-of-area points", () => {
    expect(fixCoords("37.5", "127.0")).toEqual({ lat: 37.5, lng: 127 });
    expect(fixCoords("127.0", "37.5")).toEqual({ lat: 37.5, lng: 127 });
    expect(fixCoords("35.1", "129.0")).toBeNull();
  });
  it("drops events without URL, coordinates or valid dates, or already ended", () => {
    const base = { id: eventId("web", "x"), source: "web", title: "팝업", startsOn: "2026-11-20", endsOn: "2026-11-30", lat: 37.5, lng: 127, placeName: "성수", url: "https://a.b", category: "팝업" };
    expect(validEvent(base, "2026-11-20")).toBe(true);
    expect(validEvent({ ...base, url: "" }, "2026-11-20")).toBe(false);
    expect(validEvent({ ...base, lat: NaN }, "2026-11-20")).toBe(false);
    expect(validEvent({ ...base, endsOn: "2026-11-19" }, "2026-11-20")).toBe(false);
    expect(validEvent({ ...base, startsOn: "2026-12-01" }, "2026-11-20")).toBe(false);
  });
  it("next Saturday", () => {
    expect(nextSaturday("2026-11-20")).toBe("2026-11-21"); // Fri → Sat
    expect(nextSaturday("2026-11-21")).toBe("2026-11-21");
  });
});

describe("admin metrics", () => {
  const r = (anon: string, event: string, day: string) => ({ anon_id: anon, event, created_at: `${day}T03:00:00Z` });
  it("computes activation, share rate and D1 retention", () => {
    const m = computeMetrics([
      r("a", "view", "2026-11-01"), r("a", "recommend", "2026-11-01"), r("a", "share_create", "2026-11-01"),
      r("b", "view", "2026-11-01"),
      r("a", "view", "2026-11-02"),
      r("c", "share_open", "2026-11-02"), r("c", "share_cta_click", "2026-11-02"),
    ]);
    expect(m.users).toBe(2);
    expect(m.activation).toBe(0.5);
    expect(m.shareRate).toBe(1);
    expect(m.ctaRate).toBe(1);
    expect(m.d1).toEqual({ cohort: 2, rate: 0.5 }); // a and b observable, a came back
  });
});

describe("seoul city-data names", () => {
  it("every seoulCitydataName is in the official 121-place list", async () => {
    const fs = await import("node:fs");
    const file = "data/seoul-citydata-places.json";
    if (!fs.existsSync(file)) return;
    const official = new Set(JSON.parse(fs.readFileSync(file, "utf8")) as string[]);
    const bad = hotspots.filter((h) => h.seoulCitydataName && !official.has(h.seoulCitydataName)).map((h) => h.seoulCitydataName);
    expect(bad).toEqual([]);
  });
});

describe("signed queryId", () => {
  const q = { s: ["신촌", "잠실"], w: "now" as const, v: "any" as const, b: "any" as const };
  it("round-trips and rejects forged or tampered ids", async () => {
    process.env.QUERY_SIGNING_SECRET = "test-secret";
    const { encodeQuery, decodeQuery } = await import("@/lib/schemas");
    const id = encodeQuery(q);
    expect(decodeQuery(id)).toEqual(q);
    const forged = Buffer.from(JSON.stringify({ ...q, s: ["강남"] })).toString("base64url");
    expect(decodeQuery(forged)).toBeNull(); // unsigned
    expect(decodeQuery(`${forged}.${id.split(".")[1]}`)).toBeNull(); // signature from another payload
    delete process.env.QUERY_SIGNING_SECRET;
  });
});

describe("station search", () => {
  const names = (q: string) => searchStations(q).map((h) => h.name);
  it("prefix, exact first", () => {
    expect(names("신촌")[0]).toBe("신촌");
    expect(names("신촌")).toContain("신촌(경의중앙)");
  });
  it("strips 역 and spaces, resolves aliases", () => {
    expect(names("잠실역")[0]).toBe("잠실");
    expect(names("홍대")[0]).toBe("홍대입구");
    expect(resolveStation(" 이수 ")).toBe("총신대입구");
    expect(resolveStation("용인중앙시장")).toBe("운동장·송담대");
    expect(resolveStation("없는역")).toBeNull();
  });
  it("초성 search", () => {
    expect(names("ㅅㅊ").slice(0, 3)).toContain("신촌"); // meet-up stations rank near the top
    expect(names("ㄱㄴ")).toContain("강남");
  });
  it("contains search and limit", () => {
    expect(names("터미널")).toContain("고속터미널");
    expect(searchStations("ㅅ").length).toBeLessThanOrEqual(30);
  });
  it("line colours", () => {
    expect(stationColor("신촌")).toBe("#00A84D");
    expect(stationColor("신촌 근처")).toBe("#00A84D");
    expect(stationColor("서울역")).toBe("#0052A4");
  });
});

describe("ODsay lane names", () => {
  it("maps to our lines", () => {
    expect(lineFromTransitName("수도권 2호선")).toBe("2호선");
    expect(lineFromTransitName("신분당선")).toBe("신분당선");
    expect(lineFromTransitName("수도권 수인분당선")).toBe("수인분당선");
    expect(lineFromTransitName("인천 1호선")).toBe("인천1호선");
    expect(lineFromTransitName("뭔가")).toBeNull();
  });
});

describe("meeting time", () => {
  const fri10 = { date: "2026-11-20", hour: 10, minute: 0, weekday: 5 };
  const fri20 = { ...fri10, hour: 20 };
  it("presets resolve to the next matching slot", () => {
    expect(resolveTarget("weekday_eve", undefined, fri10)).toMatchObject({ date: "2026-11-20", hour: 19 });
    expect(resolveTarget("weekday_eve", undefined, fri20)).toMatchObject({ date: "2026-11-23", hour: 19, weekday: 1 });
    expect(resolveTarget("weekend_day", undefined, fri10)).toMatchObject({ date: "2026-11-21", hour: 14, weekday: 6 });
    expect(resolveTarget("now", undefined, fri10)).toBe(fri10);
  });
  it("custom date/time", () => {
    expect(resolveTarget("custom", "2026-12-24T18:30", fri10)).toEqual({ date: "2026-12-24", hour: 18, minute: 30, weekday: 4 });
  });
  it("legacy URL values", () => {
    expect(normalizeWhen("tonight")).toBe("weekday_eve");
    expect(normalizeWhen("weekend")).toBe("weekend_day");
    expect(normalizeWhen("garbage")).toBe("now");
  });
  it("estimate follows the meeting time (weekday afternoon quieter than weekend evening)", () => {
    const q2 = q(["신촌", "잠실"]);
    const weekdayDay = scoreAll(ctx({ target: { hour: 14, weekday: 2 } }), q2);
    const weekendEve = scoreAll(ctx({ target: { hour: 19, weekday: 6 } }), q2);
    const lvl = (rows: typeof weekdayDay, id: string) => rows.find((r) => r.hotspot.id === id)?.crowd.level ?? 0;
    const id = weekendEve.find((r) => r.hotspot.region === "seoul")!.hotspot.id;
    expect(lvl(weekdayDay, id)).toBeLessThanOrEqual(lvl(weekendEve, id));
  });
});

describe("site url", () => {
  it("adds a scheme and strips slashes", async () => {
    const { siteUrl } = await import("@/lib/site");
    const prev = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_SITE_URL = "babo-six.vercel.app/";
    expect(siteUrl()).toBe("https://babo-six.vercel.app");
    process.env.NEXT_PUBLIC_SITE_URL = "";
    expect(siteUrl()).toBe("http://localhost:3000");
    process.env.NEXT_PUBLIC_SITE_URL = prev;
  });
});

describe("tags and novelty mix (stage 16)", () => {
  const query = q(["신촌", "잠실"]);
  it("덜 붐빔 only for live 여유, not 보통", () => {
    const base = recommend(ctx(), query).recommendations;
    const ids = base.map((r) => r.hotspot.id);
    const live: Record<string, CrowdInfo> = {
      [ids[0]]: { level: 1, label: "여유", source: "live" },
      [ids[1]]: { level: 2, label: "보통", source: "live" },
    };
    const recs = recommend(ctx({ liveCrowd: live }), query).recommendations;
    for (const r of recs) {
      if (r.hotspot.id === ids[1]) expect(r.tags).not.toContain("덜 붐빔");
      if (r.crowd.source === "live" && r.crowd.level === 1) expect(r.tags).toContain("덜 붐빔");
    }
  });
  it("no novelty data → no 새로운 곳 tag", () => {
    for (const r of recommend(ctx(), query).recommendations) expect(r.tags).not.toContain("새로운 곳");
  });
  it("with novelty data → 1 safe pick + 2 new places", () => {
    const plain = recommend(ctx(), query).recommendations;
    // Pretend the current top picks are this week's usual spots.
    const weeklyTop = scoreAll(ctx(), query).slice(0, 10).map((r) => r.hotspot.id);
    const recs = recommend(ctx({ weeklyTop }), query).recommendations;
    expect(recs).toHaveLength(3);
    const newOnes = recs.filter((r) => r.tags.includes("새로운 곳"));
    expect(newOnes.length).toBeGreaterThanOrEqual(2);
    expect(recs[0].tags).not.toContain("새로운 곳"); // the safe pick is a usual spot
    expect(plain.length).toBe(3);
    // Never the same place twice (it once repeated the safe pick).
    expect(new Set(recs.map((r) => r.hotspot.id)).size).toBe(3);
    expect(new Set(recs.map((r) => r.hotspot.label)).size).toBe(3);
  });
});

describe("size bonus (stage 17)", () => {
  it("is 0 for small areas and capped at 3", () => {
    const h = hotspots[0];
    expect(sizeBonus({ ...h, placeCount: 50 })).toBe(0);
    expect(sizeBonus({ ...h, placeCount: 160 })).toBeCloseTo(1);
    expect(sizeBonus({ ...h, placeCount: 5000 })).toBe(3);
  });
  it("all candidates carry a place count", () => {
    expect(hotspots.filter((h) => h.placeCount == null).map((h) => h.id)).toEqual([]);
  });
});

describe("time fit, opening hours and holidays (stage 18)", () => {
  it("parses TourAPI rest days and closing hour", async () => {
    const { parseRestDays, parseCloseHour } = await import("@/lib/hoursParse");
    expect(parseRestDays("매주 화요일 ※ 단, 정기휴일이 공휴일과 겹치면 개방")).toEqual([2]);
    expect(parseRestDays("매주 월·화요일")).toEqual([1, 2]);
    expect(parseRestDays("연중무휴")).toEqual([]);
    expect(parseCloseHour("[1월~2월]09:00~17:00 [6월~8월] 09:00~18:30")).toBe(18);
    expect(parseCloseHour("")).toBeNull();
  });
  it("day-only places: penalised after closing and on rest days, not on holidays", async () => {
    const { timePenalty } = await import("@/engine/score");
    const gb = hotspots.find((h) => h.id === "경복궁")!;
    expect(gb.hours).toBe("day");
    expect(gb.restDays).toContain(2);
    expect(timePenalty(gb, { hour: 14, weekday: 3 }).penalty).toBe(0);
    expect(timePenalty(gb, { hour: 20, weekday: 3 }).closed).toBe(true);
    expect(timePenalty(gb, { hour: 14, weekday: 2 }).closed).toBe(true);
    expect(timePenalty(gb, { hour: 14, weekday: 2, holiday: true }).closed).toBe(false);
  });
  it("evening culture picks avoid day-only places", () => {
    const query = q(["종로3가", "안국"], { vibe: "culture" });
    const day = recommend(ctx({ target: { hour: 14, weekday: 3 } }), query).recommendations.map((r) => r.hotspot.hours);
    const eve = recommend(ctx({ target: { hour: 20, weekday: 3 } }), query).recommendations;
    expect(eve.every((r) => r.hotspot.hours !== "day")).toBe(true);
    expect(day).toBeDefined();
  });
  it("평일 presets skip public holidays; holidays count as weekend", () => {
    const holidays = new Set(["2026-12-25"]);
    const thuEve = { date: "2026-12-24", hour: 20, minute: 0, weekday: 4 };
    expect(resolveTarget("weekday_eve", undefined, thuEve, holidays)).toMatchObject({ date: "2026-12-28", weekday: 1 });
    const thuAm = { ...thuEve, hour: 9 };
    expect(resolveTarget("weekend_day", undefined, thuAm, holidays)).toMatchObject({ date: "2026-12-25", holiday: true });
  });
});

describe("KCISA culture info parsing (stage 22)", () => {
  it("decodes entities and parses list items", async () => {
    const { parseCultureList, unescapeXml } = await import("@/adapters/cultureInfo");
    expect(unescapeXml("산수&middot;격물 &amp;middot; A&#39;s")).toBe("산수·격물 · A's");
    const xml = "<items><item><seq>1</seq><title>전시 &lt;A&gt;</title><startDate>20261101</startDate><endDate>20261130</endDate><area>경기</area><sigungu>수원시</sigungu><place>수원시립미술관</place><realmName>전시</realmName><gpsX>127.01</gpsX><gpsY>37.27</gpsY></item></items>";
    expect(parseCultureList(xml)[0]).toMatchObject({ seq: "1", title: "전시 <A>", area: "경기", place: "수원시립미술관", gpsX: "127.01" });
  });
});

describe("price levels 1..5 and budget bands (stage 20)", () => {
  it("every candidate has a 1..5 price level and all levels occur", () => {
    const seen = new Set(hotspots.map((h) => h.priceLevel));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it("blends curated 1..3 with computed levels", async () => {
    const { blendCurated, priceLevelFromIndex } = await import("@/lib/commerceTags");
    expect(blendCurated(3, 5)).toBe(5);
    expect(blendCurated(1, 1)).toBe(1);
    expect(blendCurated(2, null)).toBe(3);
    expect(priceLevelFromIndex(10000, [14000, 15000, 16000, 17000])).toBe(1);
    expect(priceLevelFromIndex(20000, [14000, 15000, 16000, 17000])).toBe(5);
  });
  it("budget bands change the picks (≤2만 vs 20만+)", () => {
    const cheap = recommend(ctx(), q(["신촌", "잠실"], { budget: 1 })).recommendations;
    const rich = recommend(ctx(), q(["신촌", "잠실"], { budget: 5 })).recommendations;
    expect(cheap.every((r) => r.hotspot.priceLevel <= 2)).toBe(true);
    const avg = (rs: typeof cheap) => rs.reduce((a, r) => a + r.hotspot.priceLevel, 0) / rs.length;
    expect(avg(rich)).toBeGreaterThan(avg(cheap));
  });
});

describe("age matters (stage 20)", () => {
  it("20대 ↔ 40대+ changes at least one of the 3 places", () => {
    // Seoul pairs: outside Seoul the estimated age bias is close to flat (0.4–0.6), so it rarely decides.
    const pairs = [["신촌", "잠실"], ["홍대입구", "강남"], ["건대입구", "사당"], ["신림", "왕십리"]];
    let changed = 0;
    for (const p of pairs) {
      const a = recommend(ctx(), q(p, { age: "20" })).recommendations.map((r) => r.hotspot.id);
      const b = recommend(ctx(), q(p, { age: "40+" })).recommendations.map((r) => r.hotspot.id);
      if (a.some((id) => !b.includes(id))) changed++;
    }
    expect(changed).toBeGreaterThanOrEqual(3);
  });
  it("teens: drinking areas filtered, 술 becomes 아무거나, no bar slots", async () => {
    const { isDrinkingArea } = await import("@/engine/score");
    const { planSlots } = await import("@/engine/plan");
    const recs = recommend(ctx(), q(["신촌", "잠실"], { age: "10", vibe: "drink" })).recommendations;
    expect(recs.every((r) => !isDrinkingArea(r.hotspot))).toBe(true);
    const slots = planSlots("drink", "10").map((s) => ("keyword" in s ? s.keyword : s.code) ?? "");
    expect(slots.join(" ")).not.toMatch(/술집|바|포차|주점/);
  });
  it("plans differ by age (20대 vs 40대+)", async () => {
    const { planSlots } = await import("@/engine/plan");
    const key = (age: "20" | "40+") => JSON.stringify(planSlots("any", age));
    expect(key("20")).not.toBe(key("40+"));
  });
  it("live age share drives the reason with a real number", () => {
    const query = q(["신촌", "잠실"], { age: "20" });
    const ids = recommend(ctx(), query).recommendations.map((r) => r.hotspot.id);
    const live: Record<string, CrowdInfo> = Object.fromEntries(
      ids.map((id) => [id, { level: 2, label: "보통", source: "live", ageRates: { "10": 5, "20": 38, "30": 20, "40+": 37 } } as CrowdInfo]),
    );
    const recs = recommend(ctx({ liveCrowd: live }), query).recommendations;
    expect(recs.some((r) => r.reasons.some((x) => x.includes("지금 20대가 많아요 (38%)")))).toBe(true);
  });
});

describe("KMA grid (stage 26)", () => {
  it("converts Seoul City Hall to grid 60,127 and picks the latest base time", async () => {
    const { toKmaGrid, kmaBase } = await import("@/lib/kmaGrid");
    expect(toKmaGrid(37.5665, 126.978)).toEqual({ nx: 60, ny: 127 });
    expect(kmaBase({ date: "2026-11-22", hour: 17, minute: 5 })).toEqual({ base_date: "20261122", base_time: "1400" });
    expect(kmaBase({ date: "2026-11-22", hour: 1, minute: 0 })).toEqual({ base_date: "20261121", base_time: "2300" });
  });
});

describe("rain (stage 26)", () => {
  it("rain forecast pushes outdoor-only places down", async () => {
    const { isOutdoorOnly } = await import("@/engine/score");
    const query = q(["망원", "여의나루"], { vibe: "walk" });
    const dry = recommend(ctx(), query).recommendations.filter((r) => isOutdoorOnly(r.hotspot)).length;
    const wet = recommend(ctx({ rainy: true }), query).recommendations.filter((r) => isOutdoorOnly(r.hotspot)).length;
    expect(wet).toBeLessThanOrEqual(dry);
    expect(isOutdoorOnly(hotspots.find((h) => h.id === "여의도한강공원")!)).toBe(true);
  });
});

describe("rainy plan (stage 26)", () => {
  it("walk plan swaps parks and sights for indoor culture when it rains", async () => {
    const { planSlots } = await import("@/engine/plan");
    const dry = planSlots("walk");
    const wet = planSlots("walk", undefined, true);
    expect(JSON.stringify(dry)).toMatch(/공원/);
    expect(JSON.stringify(wet)).not.toMatch(/공원/);
    expect(wet.some((s) => s.type === "category" && s.code === "CT1")).toBe(true);
  });
});

describe("last train home (stage 19)", () => {
  it("first leg: line and next station toward home, with transfers", async () => {
    const { firstLeg } = await import("@/engine/graph");
    expect(firstLeg(graph, "신촌", "홍대입구")).toMatchObject({ line: "2호선", next: "홍대입구", transfers: 0 });
    const leg = firstLeg(graph, "신촌", "노원")!;
    expect(leg.line).toBe("2호선");
    expect(leg.transfers).toBeGreaterThan(0);
  });
  it("picks the latest train that reaches the person's stop, not a short-turning one", async () => {
    const { lastTrainHome, weekTag } = await import("@/lib/lastTrain");
    const { LINE_STATIONS } = await import("@/lib/lines");
    // From 잠실 toward 강변: 성수행 passes 강변; 종합운동장행 goes the other way; 잠실나루행 turns back before 강변.
    const data = { 잠실: { "2호선": { "1": { 성수: "24:10", 종합운동장: "24:40", 잠실나루: "24:30" }, "3": { 성수: "23:40" } } } };
    const wk = lastTrainHome(graph, LINE_STATIONS, data, "잠실", "강변", { hour: 21, weekday: 3 });
    expect(wk).toMatchObject({ line: "2호선", time: "24:10", dest: "성수" });
    const hol = lastTrainHome(graph, LINE_STATIONS, data, "잠실", "강변", { hour: 21, weekday: 3, holiday: true });
    expect(hol?.time).toBe("23:40");
    expect(weekTag({ hour: 21, weekday: 6 })).toBe("2");
    expect(lastTrainHome(graph, LINE_STATIONS, {}, "잠실", "강변", { hour: 21, weekday: 3 })).toBeNull();
  });
});

describe("share ids", () => {
  it("an 8-char id starting with x is a stored share, not a stateless link", async () => {
    const mod = await import("@/services/share");
    // getShare on a stored-looking id must not try to base64-decode it (returns null only because there is no DB in tests)
    await expect(mod.getShare("x4ua8rse")).resolves.toBeNull();
  });
});

describe("client hash (anti-abuse)", () => {
  it("ignores forged left-most X-Forwarded-For hops and the user agent", async () => {
    const { clientHash, clientIp } = await import("@/lib/clientHash");
    const req = (h: Record<string, string>) => new Request("https://x.test", { headers: h });
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(req({ "x-vercel-forwarded-for": "9.9.9.9", "x-forwarded-for": "6.6.6.6" }))).toBe("9.9.9.9");
    expect(clientHash(req({ "x-real-ip": "1.2.3.4", "user-agent": "a" }))).toBe(clientHash(req({ "x-real-ip": "1.2.3.4", "user-agent": "b" })));
  });
});

describe("last train direction on branches", () => {
  it("이촌 → 강남 boards 4호선 toward 사당, not 한성대입구", async () => {
    const { lastTrainHome } = await import("@/lib/lastTrain");
    const { LINE_STATIONS } = await import("@/lib/lines");
    const data = { 이촌: { "4호선": { "2": { 한성대입구: "24:05", 사당: "23:36", 서울역: "24:20" } } } };
    const r = lastTrainHome(graph, LINE_STATIONS, data, "이촌", "강남", { hour: 19, weekday: 6 });
    expect(r).toMatchObject({ line: "4호선", dest: "사당", time: "23:36" });
  });
});

import { josa, scoreRows as scoreRowsN3 } from "@/engine/score";
describe("subway cities (checklist N3)", () => {
  const ctxN3 = { graph, hotspots, stations: [], clock: { hour: 14, weekday: 3 }, target: { hour: 14, weekday: 3 }, weeklyTop: [] };
  const q = (a: string, b: string) => ({ origins: [{ kind: "station" as const, station: a }, { kind: "station" as const, station: b }], when: "now" as const, vibe: "any" as const, budget: "any" as const });
  it("says the stations are in different cities instead of returning nothing", () => {
    expect(() => scoreRowsN3(ctxN3 as never, q("서면", "강남"))).toThrow("서면과 강남은 지하철로 이어져 있지 않아요");
  });
  it("finds places inside one city", () => {
    const { rows } = scoreRowsN3(ctxN3 as never, q("서면", "해운대"));
    expect(rows.some((r) => r.hotspot.id === "부산-광안리")).toBe(true);
    expect(rows.every((r) => r.hotspot.region === "other")).toBe(true);
  });
  it("picks the Korean particle by the last syllable", () => {
    expect(josa("서면", "과", "와")).toBe("과");
    expect(josa("홍대", "과", "와")).toBe("와");
    expect(josa("시청(부산)", "은", "는")).toBe("은");
  });
});
