import "server-only";

/** Per-instance in-memory TTL cache (Kakao policy: ≤ 24 h). */
const store = new Map<string, { v: unknown; exp: number }>();
const MAX = 5000;

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.exp > Date.now()) return hit.v as T;
  const v = await load();
  if (store.size >= MAX) store.delete(store.keys().next().value as string);
  store.set(key, { v, exp: Date.now() + ttlMs });
  return v;
}

export const MIN = 60_000;
export const HOUR = 60 * MIN;
