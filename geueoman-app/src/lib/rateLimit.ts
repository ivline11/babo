import "server-only";

/**
 * Per-client request limit for endpoints that spend a shared third-party quota (/api/start → Kakao). In memory per
 * server instance: not exact across instances, but it stops one client from draining the daily budget the whole
 * app depends on. Keyed by the salted client hash (never the raw IP).
 */
const hits = new Map<string, number[]>();

export function allowRequest(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  // Keep the map small: drop idle clients now and then.
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return true;
}
