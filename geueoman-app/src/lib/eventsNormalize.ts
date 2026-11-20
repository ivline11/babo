import type { EventItem } from "@/engine/types";

/** Pure helpers for the events job (unit-tested). */

export function ymd(s: string | undefined | null): string | null {
  if (!s) return null;
  const m = String(s).match(/(\d{4})[-.]?(\d{2})[-.]?(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Metro-area bounding box; also fixes swapped lat/lng (seen in Seoul culture data). */
export function fixCoords(a: unknown, b: unknown): { lat: number; lng: number } | null {
  const x = Number(a);
  const y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const ok = (lat: number, lng: number) => lat > 36.5 && lat < 38.5 && lng > 126 && lng < 128;
  if (ok(x, y)) return { lat: x, lng: y };
  if (ok(y, x)) return { lat: y, lng: x };
  return null;
}

export function validEvent(e: Partial<EventItem>, today: string): e is EventItem {
  return !!(
    e.id &&
    e.title &&
    e.startsOn &&
    e.endsOn &&
    e.startsOn <= e.endsOn &&
    e.endsOn >= today &&
    /^https?:\/\//.test(e.url ?? "") &&
    Number.isFinite(e.lat) &&
    Number.isFinite(e.lng)
  );
}

export function eventId(source: string, key: string): string {
  let h = 2166136261;
  for (const c of `${source}|${key}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `${source}-${h.toString(36)}`;
}

/** Saturday on/after the given KST date (for "weekend" queries). */
export function nextSaturday(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const add = (6 - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}
