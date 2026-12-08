import { describe, expect, it } from "vitest";
import { addDays, formatTarget, thisWeekend, weekdayOf } from "@/lib/when";

describe("dates in the 언제 sheet (feedback 2.3)", () => {
  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(weekdayOf("2026-12-08")).toBe(2);
  });
  it("이번 주말 is today on a weekend day, else the coming Saturday", () => {
    expect(thisWeekend("2026-12-08")).toBe("2026-12-12");
    expect(thisWeekend("2026-12-12")).toBe("2026-12-12");
    expect(thisWeekend("2026-12-13")).toBe("2026-12-13");
  });
  it("shows a 24-hour clock", () => {
    expect(formatTarget({ date: "2026-12-12", weekday: 6, hour: 19, minute: 30 })).toBe("12월 12일 (토) 19:30");
    expect(formatTarget({ date: "2026-12-12", weekday: 6, hour: 0, minute: 0 })).toBe("12월 12일 (토) 00:00");
  });
});
