import { describe, expect, it } from "vitest";
import { companionFit, type Hotspot, type Query } from "@/engine";
import { ageForEngine, formToQuery, paramsToForm } from "@/lib/form";

const h = (vibes: string[], strength: Record<string, number>) => ({ id: "x", vibes, vibeStrength: strength }) as unknown as Hotspot;
const q = (companion?: Query["companion"]): Query => ({ origins: [], when: "now", vibe: "any", budget: "any", companion });

describe("누구랑 (2026-11-27)", () => {
  it("연인 favours date spots, 가족 keeps away from drinking streets", () => {
    const date = h(["cafe", "date"], { date: 0.9, cafe: 0.8 });
    const bar = h(["drink"], { drink: 0.9 });
    expect(companionFit(date, q("couple"))).toBeGreaterThan(companionFit(bar, q("couple")));
    expect(companionFit(bar, q("family"))).toBeLessThan(0);
    expect(companionFit(bar, q("friends"))).toBe(0);
  });
  it("old 데이트 links open as 연인, ages 40+ score as one bucket, 예산 is ignored", () => {
    const f = paramsToForm(new URLSearchParams("o=신촌,잠실&v=date&a=50&b=4"));
    expect(f.companion).toBe("couple");
    expect(f.vibe).toBe("any");
    expect(f.age).toBe("50");
    expect(f.budget).toBe("any");
    expect(formToQuery(f).age).toBe("40+");
    expect(ageForEngine("60+")).toBe("40+");
    expect(paramsToForm(new URLSearchParams("a=40%2B")).age).toBe("40");
  });
});
