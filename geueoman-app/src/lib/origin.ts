/**
 * Checklist V5-1: an origin is a station, or "near stations" when people start from home, work or their GPS.
 * URLs, shares and stored queries keep only station names and walking minutes — never coordinates or the
 * address someone typed.
 *
 * Token grammar (one origin): "신촌" | "신촌+8" | "신촌+8/이대+11/아현+12" (up to 3 stations, walking minutes).
 * Shared by client screens and the server (pure, no I/O).
 */
import type { Origin } from "@/engine/types";
import { resolveStation } from "./lines";

export type OriginStop = { station: string; walk: number };
export const MAX_NEAR = 3;
export const MAX_WALK = 30;

/** Stops of a token, station names resolved (aliases → graph keys). null when any station is unknown. */
export function parseOrigin(token: string, resolve: (s: string) => string | null = resolveStation): OriginStop[] | null {
  const parts = token.trim().split("/").filter(Boolean).slice(0, MAX_NEAR);
  if (!parts.length) return null;
  const out: OriginStop[] = [];
  for (const p of parts) {
    const m = /^(.+?)(?:\+(\d{1,2}))?$/.exec(p.trim());
    if (!m) return null;
    const st = resolve(m[1]);
    if (!st) return null;
    const walk = Math.min(MAX_WALK, Number(m[2] ?? 0));
    if (!out.some((o) => o.station === st)) out.push({ station: st, walk });
  }
  return out;
}

/** Canonical token for stops (a plain station name when there is no walk). */
export function formatOrigin(stops: OriginStop[]): string {
  if (stops.length === 1 && stops[0].walk === 0) return stops[0].station;
  return stops
    .slice(0, MAX_NEAR)
    .map((s) => `${s.station}+${Math.round(s.walk)}`)
    .join("/");
}

/** Canonical form of whatever is in an input field, or null when it is not a valid origin. */
export function canonicalOrigin(input: string): string | null {
  const stops = parseOrigin(input);
  return stops ? formatOrigin(stops) : null;
}

export const isNearToken = (token: string) => /\+\d/.test(token);

/** First (closest) station of a token, for colours, districts and last trains. */
export function originStation(token: string): string | null {
  return parseOrigin(token)?.[0]?.station ?? null;
}

/** What people see: "신촌" or "신촌 근처". */
export function originLabel(token: string): string {
  const stops = parseOrigin(token);
  // Never echo an unparsed token (it could be any text): a neutral label instead.
  if (!stops) return "출발지";
  return stops.length === 1 && stops[0].walk === 0 ? stops[0].station : `${stops[0].station} 근처`;
}

/** Engine origin for a token. Unknown names stay a station origin so the engine reports them by name. */
export function toEngineOrigin(token: string, resolve: (s: string) => string | null = resolveStation): Origin {
  const stops = parseOrigin(token, resolve);
  if (!stops) return { kind: "station", station: token.trim() };
  if (stops.length === 1 && stops[0].walk === 0) return { kind: "station", station: stops[0].station };
  return { kind: "near", stops };
}

/** Token for an engine origin (GPS is resolved by the caller first). */
export function fromEngineOrigin(o: Origin): string | null {
  if (o.kind === "station") return o.station;
  if (o.kind === "near") return formatOrigin(o.stops);
  return null;
}
