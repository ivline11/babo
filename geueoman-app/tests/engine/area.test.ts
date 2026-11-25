import { describe, expect, it } from "vitest";
import { classify, isBarPath, isStationKiosk, planAround, ROUTE_TEMPLATE, routeLegs, suggestOrder, type AreaPlace as AP, markHot, sortPlaces, TAB_BY_ID, tabForPlanSlot, tabForVibe, type AreaPlace, type RouteStop } from "@/engine/area";

const place = (id: string, o: Partial<AreaPlace> = {}): AreaPlace => ({
  id, name: id, path: "", category: "", lat: 37.5, lng: 127, url: "", tab: "food", sub: null, distM: 100, blog: null, hot: false, ...o,
});

describe("area tabs (checklist v2 B)", () => {
  it("opens on the tab that matches the chosen vibe", () => {
    expect(tabForVibe("drink")).toBe("drink");
    expect(tabForVibe("date")).toBe("cafe");
    expect(tabForVibe("culture")).toBe("culture");
    expect(tabForVibe("any")).toBe("food");
  });

  it("puts places under chips by their Kakao category path", () => {
    const indoor = TAB_BY_ID.get("indoor")!;
    expect(classify(indoor, "가정,생활 > 여가시설 > 방탈출카페")).toBe("escape");
    expect(classify(TAB_BY_ID.get("shop")!, "가정,생활 > 여가시설 > 뽑기방 > 랜덤캡슐토이")).toBe("gacha");
    expect(classify(indoor, "가정,생활 > 여가시설 > 뽑기방")).toBe("claw");
    expect(classify(indoor, "가정,생활 > 여가시설 > 보드카페 > 레드버튼")).toBe("board");
    const drink = TAB_BY_ID.get("drink")!;
    expect(classify(drink, "음식점 > 술집 > 와인바")).toBe("wine");
  });

  it("drops loose keyword hits whose category fits nothing in the tab", () => {
    const indoor = TAB_BY_ID.get("indoor")!;
    expect(classify(indoor, "음식점 > 술집 > 칵테일바", "board")).toBeUndefined();
    // Category searches keep unmatched places (they still belong to the tab).
    expect(classify(TAB_BY_ID.get("food")!, "음식점 > 도시락")).toBeNull();
  });

  it("moves bars out of the restaurant list", () => {
    expect(isBarPath("음식점 > 술집 > 호프,요리주점")).toBe(true);
    expect(isBarPath("음식점 > 한식 > 육류,고기")).toBe(false);
  });

  it("orders 🔥 first, then nearer, chains last", () => {
    const list = markHot([
      place("near", { distM: 50, blog: 10 }),
      place("hot", { distM: 400, blog: 900 }),
      place("far", { distM: 600, blog: 5 }),
      place("스타벅스 성수점", { distM: 10, blog: 2000 }),
    ]);
    expect(sortPlaces(list).map((p) => p.id)).toEqual(["hot", "near", "far", "스타벅스 성수점"]);
  });

  it("marks nothing hot without blog counts", () => {
    expect(markHot([place("a"), place("b")]).some((p) => p.hot)).toBe(false);
  });
});


const stop = (id: string, tab: RouteStop["tab"], lat: number, sub: string | null = null): RouteStop => ({ id, name: id, lat, lng: 127, url: "", tab, sub });

describe("route (checklist v2 C/F)", () => {
  it("keeps the group's own order and only reports walking minutes", () => {
    const from = { lat: 37.5, lng: 127 };
    const legs = routeLegs([stop("bar", "drink", 37.501), stop("meal", "food", 37.5)], from);
    expect(legs.map((x) => x.id)).toEqual(["bar", "meal"]);
    expect(legs[0].walkMin).toBeGreaterThan(0);
    expect(legs[1].walkMin).toBeGreaterThan(0);
    expect(Object.keys(legs[0])).not.toContain("start");
  });

  it("suggests eat → cafe → do → drink only when asked", () => {
    const r = suggestOrder([stop("bar", "drink", 37.5), stop("escape", "indoor", 37.5, "escape"), stop("cafe", "cafe", 37.5), stop("meal", "food", 37.5)]);
    expect(r.map((x) => x.id)).toEqual(["meal", "cafe", "escape", "bar"]);
  });

  it("within a stage, suggests the nearer place first", () => {
    const from = { lat: 37.5, lng: 127 };
    const r = suggestOrder([stop("far", "indoor", 37.51), stop("near", "indoor", 37.501)], from);
    expect(r.map((x) => x.id)).toEqual(["near", "far"]);
  });

  it("seeds tabs from course slot labels", () => {
    expect(tabForPlanSlot("식사")).toBe("food");
    expect(tabForPlanSlot("2차")).toBe("drink");
    expect(tabForPlanSlot("전시")).toBe("culture");
    expect(tabForPlanSlot("사진")).toBe("exp");
  });
});

describe("v2 follow-ups (checklist E)", () => {
  it("puts specific food chips before broad ones (회 and 국밥 don't land under 한식)", () => {
    const food = TAB_BY_ID.get("food")!;
    expect(classify(food, "음식점 > 한식 > 해물,생선 > 회")).toBe("seafood");
    expect(classify(food, "음식점 > 한식 > 국밥")).toBe("soup");
    expect(classify(food, "음식점 > 한식 > 육류,고기 > 족발,보쌈")).toBe("meat");
    expect(classify(food, "음식점 > 일식 > 돈까스,우동")).toBe("katsu");
    expect(classify(food, "음식점 > 뷔페 > 한식뷔페")).toBe("buffet");
    expect(classify(food, "음식점 > 한식 > 한정식")).toBe("korean");
    // Found by the broad 한식 chip, but it is a 고깃집 / 국밥집: the specific chip wins.
    expect(classify(food, "음식점 > 한식 > 육류,고기 > 삼겹살", "korean")).toBe("meat");
    expect(classify(food, "음식점 > 한식 > 국밥", "korean")).toBe("soup");
    expect(classify(food, "음식점 > 한식 > 한정식", "korean")).toBe("korean");
    const sport = TAB_BY_ID.get("sport")!;
    expect(classify(sport, "스포츠,레저 > 스포츠시설 > 헬스클럽")).toBe("gym");
    expect(classify(TAB_BY_ID.get("cafe")!, "음식점 > 카페 > 테마카페 > 고양이카페")).toBe("theme");
  });

  it("has shopping and experience tabs with paths Kakao really returns", () => {
    const shop = TAB_BY_ID.get("shop")!;
    expect(classify(shop, "가정,생활 > 상가,아케이드")).toBe("underground");
    expect(classify(shop, "쇼핑,유통 > 미용 > 화장품 > 향수")).toBe("beauty");
    expect(classify(shop, "쇼핑,유통 > 이벤트 > 팝업스토어")).toBe("popup");
    expect(classify(shop, "쇼핑,유통 > 통신판매 > 인터넷쇼핑몰", "mall")).toBeUndefined();
    const exp = TAB_BY_ID.get("exp")!;
    expect(classify(exp, "음식점 > 카페 > 테마카페 > 사주카페")).toBe("fortune");
    expect(classify(exp, "가정,생활 > 사진 > 사진관,포토스튜디오 > 즉석사진")).toBe("photo");
    expect(tabForVibe("shop")).toBe("shop");
  });

  it("puts event stops in the play stage when ordering", () => {
    const r = suggestOrder([{ id: "e", name: "팝업", lat: 37.5, lng: 127, url: "", tab: "culture", sub: null, event: true }, stop("meal", "food", 37.5)]);
    expect(r.map((x) => x.id)).toEqual(["meal", "e"]);
  });
});


const cand = (id: string, tab: AP["tab"], lat: number, lng: number, o: Partial<AP> = {}): AP => ({
  id, name: id, path: "", category: "", lat, lng, url: "", tab, sub: null, distM: 0, blog: null, hot: false, ...o,
});

describe("route around picked places (checklist v2 G)", () => {
  const meat = stop("고깃집", "food", 37.5);
  it("fills the other stages near the picked place", () => {
    const pool = {
      cafe: [cand("far cafe", "cafe", 37.51, 127), cand("near cafe", "cafe", 37.5005, 127)],
      indoor: [cand("노래방", "indoor", 37.501, 127)],
    };
    const r = planAround([meat], ROUTE_TEMPLATE.any, pool, { hotWeight: 0 });
    expect(r.map((x) => x.id)).toEqual(["고깃집", "near cafe", "노래방"]);
  });

  it("puts the in-between stop on the way between two picks", () => {
    const kara = { ...stop("노래방", "indoor", 37.51), lng: 127 };
    const pool = {
      cafe: [cand("off the path", "cafe", 37.505, 127.01), cand("on the way", "cafe", 37.505, 127)],
    };
    const r = planAround([meat, kara], ROUTE_TEMPLATE.any, pool, { hotWeight: 0 });
    expect(r.map((x) => x.id)).toEqual(["고깃집", "on the way", "노래방"]);
  });

  it("prefers 🔥 when asked, and never swaps a stage the group filled", () => {
    const pool = {
      cafe: [cand("plain", "cafe", 37.5002, 127), cand("hot", "cafe", 37.502, 127, { hot: true })],
      shop: [cand("shop", "shop", 37.5, 127)],
      indoor: [cand("pc", "indoor", 37.5, 127)],
    };
    expect(planAround([meat], ROUTE_TEMPLATE.any, pool, { hotWeight: 500 })[1].id).toBe("hot");
    const kara = stop("노래방", "indoor", 37.5);
    const swapped = planAround([meat, kara], ROUTE_TEMPLATE.any, pool, { hotWeight: 0, swap: { indoor: "shop" } });
    expect(swapped.map((x) => x.tab)).toEqual(["food", "cafe", "indoor"]);
  });
});


describe("번화가 cleanup (checklist V3-3)", () => {
  const station = { lat: 37.4979, lng: 127.0276 };
  it("drops convenience kiosks inside the station", () => {
    expect(isStationKiosk({ name: "GS25 강남역 지하점", path: "가정,생활 > 편의점 > GS25", lat: 37.4980, lng: 127.0277, addr: "서울 강남구 강남대로 지하 396" }, station, "강남")).toBe(true);
    expect(isStationKiosk({ name: "바르다김선생 강남역사점", path: "음식점 > 분식 > 김밥", lat: 37.4981, lng: 127.0275, addr: "서울 강남구 역삼동" }, station, "강남")).toBe(true);
  });
  it("keeps underground malls, real restaurants and shops outside the station", () => {
    expect(isStationKiosk({ name: "강남역 지하쇼핑센터", path: "가정,생활 > 상가,아케이드", lat: 37.4980, lng: 127.0277, addr: "서울 강남구 강남대로 지하 396" }, station, "강남")).toBe(false);
    expect(isStationKiosk({ name: "고깃집", path: "음식점 > 한식 > 육류,고기", lat: 37.4980, lng: 127.0277, addr: "서울 강남구 강남대로 지하 396" }, station, "강남")).toBe(false);
    expect(isStationKiosk({ name: "GS25 강남대로점", path: "가정,생활 > 편의점 > GS25", lat: 37.5, lng: 127.03, addr: "서울 강남구 테헤란로 지하 1" }, station, "강남")).toBe(false);
  });
});

import { needsBooking } from "@/engine/area";
describe("booking marks (checklist V8)", () => {
  it("marks kinds people book ahead, never events or walk-in places", () => {
    expect(needsBooking({ tab: "indoor", sub: "escape" })).toBe(true);
    expect(needsBooking({ tab: "indoor", sub: "karaoke" })).toBe(false);
    expect(needsBooking({ tab: "indoor", sub: "escape", event: true })).toBe(false);
  });
});

import { tabOfPath } from "@/engine/area";
describe("searched places get a tab (owner 2026-11-26)", () => {
  it("puts any Kakao place under the most specific tab", () => {
    expect(tabOfPath("가정,생활 > 여가시설 > 방탈출카페")).toEqual({ tab: "indoor", sub: "escape" });
    expect(tabOfPath("음식점 > 술집 > 와인바")).toEqual({ tab: "drink", sub: "wine" });
    expect(tabOfPath("음식점 > 한식 > 육류,고기")).toEqual({ tab: "food", sub: "meat" });
    expect(tabOfPath("음식점 > 카페 > 커피전문점")).toMatchObject({ tab: "cafe" });
    expect(tabOfPath("여행 > 숙박 > 호텔")).toMatchObject({ tab: "stay" });
    expect(tabOfPath("사무,교육 > 사무실")).toEqual({ tab: "exp", sub: null });
  });
});
