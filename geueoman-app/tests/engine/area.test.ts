import { describe, expect, it } from "vitest";
import { classify, isBarPath, markHot, sortPlaces, TAB_BY_ID, tabForVibe, type AreaPlace } from "@/engine/area";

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
