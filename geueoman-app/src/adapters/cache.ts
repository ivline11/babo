import "server-only";
import { db } from "@/lib/supabase";

/**
 * Two-level TTL cache. Level 1: this server's memory. Level 2 (opt-in, `shared`): the Supabase `api_cache` table,
 * so every Vercel instance reuses a result (checklist F1). Kakao policy: nothing is kept longer than 24 h.
 * The shared level fails open: no table, no DB or a slow DB just means the memory cache alone.
 */
const store = new Map<string, { v: unknown; exp: number }>();
const MAX = 5000;
const DB_TIMEOUT_MS = 400;
let sharedOff = false; // table missing (migration 0003 not run) → stop asking until the next cold start

function remember(key: string, v: unknown, exp: number) {
  if (store.size >= MAX) store.delete(store.keys().next().value as string);
  store.set(key, { v, exp });
}

const withTimeout = <T>(p: PromiseLike<T>) => Promise.race([Promise.resolve(p), new Promise<null>((r) => setTimeout(() => r(null), DB_TIMEOUT_MS))]);

async function readShared(key: string): Promise<{ v: unknown; exp: number } | null> {
  const client = db();
  if (!client || sharedOff) return null;
  try {
    const res = await withTimeout(client.from("api_cache").select("value,expires_at").eq("key", key).gt("expires_at", new Date().toISOString()).maybeSingle());
    if (!res) return null;
    if (res.error) {
      if (/api_cache/.test(res.error.message)) sharedOff = true;
      return null;
    }
    return res.data ? { v: res.data.value, exp: new Date(res.data.expires_at).getTime() } : null;
  } catch {
    return null;
  }
}

async function writeShared(key: string, v: unknown, exp: number) {
  const client = db();
  if (!client || sharedOff) return;
  try {
    await withTimeout(client.from("api_cache").upsert({ key, value: v, expires_at: new Date(exp).toISOString() }));
  } catch {
    /* memory copy is enough */
  }
}

export async function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  opts: { shared?: boolean; /** Shorter life for a partial result (e.g. 🔥 counts still missing). */ ttlFor?: (v: T) => number } = {},
): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.exp > Date.now()) return hit.v as T;
  if (opts.shared) {
    const s = await readShared(key);
    if (s) {
      remember(key, s.v, s.exp);
      return s.v as T;
    }
  }
  const v = await load();
  const life = opts.ttlFor?.(v) ?? ttlMs;
  if (life <= 0) return v; // not worth keeping (e.g. 🔥 counts still on their way)
  const exp = Date.now() + life;
  remember(key, v, exp);
  if (opts.shared) await writeShared(key, v, exp);
  return v;
}

/** Drop expired shared rows (daily cron). */
export async function pruneShared(): Promise<boolean> {
  const client = db();
  if (!client || sharedOff) return false;
  const { error } = await client.from("api_cache").delete().lt("expires_at", new Date().toISOString());
  return !error;
}

export const MIN = 60_000;
export const HOUR = 60 * MIN;
