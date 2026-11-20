import "server-only";
import type { z } from "zod";

export class AdapterError extends Error {}

/**
 * fetch + timeout + zod. Never logs the URL (Seoul keys live in the path).
 * `name` is a short label for logs.
 */
export async function getJson<S extends z.ZodTypeAny>(
  name: string,
  url: string,
  schema: S,
  opts: { headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<z.infer<S>> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 2500);
  try {
    const res = await fetch(url, { headers: opts.headers, signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new AdapterError(`${name}: HTTP ${res.status}`);
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) throw new AdapterError(`${name}: unexpected response shape`);
    return parsed.data;
  } catch (e) {
    const msg = e instanceof AdapterError ? e.message : `${name}: ${(e as Error).name}`;
    console.warn(`[adapter] ${msg}`);
    throw new AdapterError(msg);
  } finally {
    clearTimeout(t);
  }
}
