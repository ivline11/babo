"use client";
/**
 * Where someone actually starts (checklist N2): the GPS fix or the place/address they picked, rounded to ~100 m.
 * Kept in sessionStorage — this browser tab only, gone when it closes — and used only to ask for a real route
 * (/api/route/from). It never goes into a URL, a share, a stored query or our database: those keep the station
 * token ("신촌+6") as before. Keyed by that token, so a typed station (no spot) simply has no entry.
 */
export type Spot = { lat: number; lng: number; /** What they typed or picked ("창천동 420"), shown on their own screen only. */ name?: string };
const KEY = "gm_here";
const r3 = (x: number) => Math.round(x * 1000) / 1000;

function all(): Record<string, Spot> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<string, Spot>;
  } catch {
    return {};
  }
}

export function rememberSpot(token: string, lat: number, lng: number, name?: string) {
  try {
    const m = all();
    m[token] = { lat: r3(lat), lng: r3(lng), ...(name ? { name: name.slice(0, 40) } : {}) };
    // A handful of starts at most (8 origins).
    const keys = Object.keys(m);
    for (const k of keys.slice(0, Math.max(0, keys.length - 8))) delete m[k];
    sessionStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* private mode: routes fall back to the station */
  }
}

export function spotFor(token: string | undefined | null): Spot | null {
  if (!token) return null;
  return all()[token] ?? null;
}

/** The GPS fix asked for on a "가는 길" sheet when no start has a spot yet. */
export const GPS_KEY = "__gps";
