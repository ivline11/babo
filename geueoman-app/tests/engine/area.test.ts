import { describe, expect, it } from "vitest";
import { buildRoute, classify, clockLabel, isBarPath, markHot, sortPlaces, TAB_BY_ID, tabForPlanSlot, tabForVibe, type AreaPlace, type RouteStop } from "@/engine/area";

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
    expect(classify(indoor, "가정,생활 > 여가시설 > 뽑기방 > 랜덤캡슐토이")).toBe("gacha");
    expect(classify(indoor, "가정,생활 > 여가시설 > 뽑기방")).toBe("claw");
    expect(classify(indoor, "가정,생활 > 여가시설 > 보드카페 > 레드버튼")).toBe("board");
    const drink = TAB_BY_ID.get("drink")!;
    expect(classify(drink, "음식점 > 술집 > 와인바")).toBe("wine");
  });

  it("drops loose keyword hits whose category fits nothing in the tab", () => {
    const indoor = TAB_BY_ID.get("indoor")!;
    expect(classify(indoor, "음식점 > 술집 > 칵테일바", "board")).toBeUndefined();
    // Category searches keep unmatched places (they still belong to the tab).
    expect(classify(TAB_BY_ID.get("food")!, "음식점 > 뷔페")).toBeNull();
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

describe("route timeline (checklist v2 C)", () => {
  it("orders eat → cafe → do → drink regardless of the order they were added", () => {
    const r = buildRoute([stop("bar", "drink", 37.5), stop("escape", "indoor", 37.5, "escape"), stop("cafe", "cafe", 37.5), stop("meal", "food", 37.5)], 19 * 60);
    expect(r.map((x) => x.id)).toEqual(["meal", "cafe", "escape", "bar"]);
  });

  it("lays stops on a clock from the meeting time with stay and walking minutes", () => {
    const from = { lat: 37.5, lng: 127 };
    const r = buildRoute([stop("meal", "food", 37.5), stop("cafe", "cafe", 37.501)], 19 * 60, from);
    expect(r[0].start).toBe(19 * 60);
    expect(r[0].end).toBe(20 * 60);
    expect(r[1].walkMin).toBeGreaterThan(0);
    expect(r[1].start).toBe(r[0].end + r[1].walkMin);
  });

  it("within a stage, goes to the nearer place first", () => {
    const from = { lat: 37.5, lng: 127 };
    const r = buildRoute([stop("far", "indoor", 37.51), stop("near", "indoor", 37.501)], 600, from);
    expect(r.map((x) => x.id)).toEqual(["near", "far"]);
  });

  it("uses sub-specific stays (movies are long, photo booths short)", () => {
    const r = buildRoute([stop("movie", "culture", 37.5, "cinema"), stop("photo", "indoor", 37.5, "photo")], 0);
    const byId = Object.fromEntries(r.map((x) => [x.id, x.end - x.start]));
    expect(byId.movie).toBeGreaterThan(byId.photo);
  });

  it("formats clock labels and seeds tabs from course slot labels", () => {
    expect(clockLabel(19 * 60 + 5)).toBe("오후 7:05");
    expect(clockLabel(24 * 60 + 30)).toBe("오전 12:30");
    expect(tabForPlanSlot("식사")).toBe("food");
    expect(tabForPlanSlot("2차")).toBe("drink");
    expect(tabForPlanSlot("전시")).toBe("culture");
  });
});

describe("v2 follow-ups (checklist E)", () => {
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

  it("times event stops at an hour and keeps them in the play stage", () => {
    const r = buildRoute([{ id: "e", name: "팝업", lat: 37.5, lng: 127, url: "", tab: "culture", sub: null, event: true }, stop("meal", "food", 37.5)], 600);
    expect(r.map((x) => x.id)).toEqual(["meal", "e"]);
    expect(r[1].end - r[1].start).toBe(60);
  });
});
