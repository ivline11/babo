"use client";
import { useEffect, useState } from "react";
import type { Target } from "@/engine/time";

export const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

/** Calendar arithmetic on "YYYY-MM-DD" (no time zones involved). */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** "이번 주말": today on a Saturday or Sunday, else the coming Saturday. */
export const thisWeekend = (date: string) => (weekdayOf(date) === 0 ? date : addDays(date, 6 - weekdayOf(date)));

/** Current KST time as an engine Target (browser clock, shifted to KST). */
export function kstNow(d = new Date()): Target {
  const k = new Date(d.getTime() + 9 * 3600_000);
  return { date: k.toISOString().slice(0, 10), hour: k.getUTCHours(), minute: k.getUTCMinutes(), weekday: k.getUTCDay() };
}

/** 24-hour, like the clock in the sheet (feedback 2.3): "14:00". */
export function formatClock(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** "11월 24일 (월) 14:00" */
export function formatTarget(t: Target, withTime = true): string {
  const [, m, d] = t.date.split("-").map(Number);
  return `${m}월 ${d}일 (${WEEKDAY[t.weekday]})${withTime ? ` ${formatClock(t.hour, t.minute)}` : ""}`;
}

/** Live KST clock, ticking on the minute. Null on the server render to avoid hydration mismatch. */
export function useKstNow(): Target | null {
  const [now, setNow] = useState<Target | null>(null);
  useEffect(() => {
    setNow(kstNow());
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(kstNow());
      t = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    t = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    return () => clearTimeout(t);
  }, []);
  return now;
}
