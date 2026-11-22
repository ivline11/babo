import type { Clock, Query } from "./types";

/** A concrete meeting time in KST. */
export type Target = Clock & { date: string; minute: number };

const DAY_HOUR = 14;
const EVE_HOUR = 19;

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const isWeekend = (wd: number) => wd === 0 || wd === 6;

/**
 * Turn the 언제 choice into a concrete KST date/hour. Pure: `now` is injected.
 * "평일 낮/저녁" = today if it's a weekday and that time hasn't passed, else the next weekday; same for 주말.
 */
export function resolveTarget(when: Query["when"], at: string | undefined, now: Target, holidays: ReadonlySet<string> = new Set()): Target {
  const t = resolveTargetRaw(when, at, now, holidays);
  return holidays.has(t.date) ? { ...t, holiday: true } : t;
}

function resolveTargetRaw(when: Query["when"], at: string | undefined, now: Target, holidays: ReadonlySet<string>): Target {
  if (when === "custom" && at) {
    const m = at.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
    if (m) return { date: m[1], hour: Number(m[2]), minute: Number(m[3]), weekday: weekdayOf(m[1]) };
  }
  if (when === "now" || when === "custom") return now;
  const wantWeekend = when === "weekend_day" || when === "weekend_eve";
  const hour = when.endsWith("_day") ? DAY_HOUR : EVE_HOUR;
  for (let i = 0; i < 8; i++) {
    const date = addDays(now.date, i);
    const wd = weekdayOf(date);
    // Public holidays count as weekend days: never a "평일" slot, fine for a "주말" slot.
    if ((isWeekend(wd) || holidays.has(date)) !== wantWeekend) continue;
    if (i === 0 && now.hour * 60 + now.minute > hour * 60 + 30) continue; // today's slot already passed
    return { date, hour, minute: 0, weekday: wd };
  }
  return now;
}

/** Legacy URL values from before 2026-11-21. */
export function normalizeWhen(w: string | null | undefined): Query["when"] {
  switch (w) {
    case "tonight":
      return "weekday_eve";
    case "weekend":
      return "weekend_day";
    case "weekday_day":
    case "weekday_eve":
    case "weekend_day":
    case "weekend_eve":
    case "custom":
      return w;
    default:
      return "now";
  }
}
