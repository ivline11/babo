import { expect, it } from "vitest";
import { formatTarget } from "@/lib/when";

it("shows a 24-hour clock (feedback 2.3)", () => {
  expect(formatTarget({ date: "2026-12-12", weekday: 6, hour: 19, minute: 37 })).toBe("12월 12일 (토) 19:37");
  expect(formatTarget({ date: "2026-12-12", weekday: 6, hour: 0, minute: 0 })).toBe("12월 12일 (토) 00:00");
});
