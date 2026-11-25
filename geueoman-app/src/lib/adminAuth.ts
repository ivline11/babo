import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { env } from "./env";

/**
 * Admin pages: the secret is typed once into /admin/login and becomes an HttpOnly cookie holding an HMAC of it,
 * so it never travels in a URL (browser history, logs). ADMIN_SECRET, falling back to CRON_SECRET.
 */
export const ADMIN_COOKIE = "gm_admin";

function secret(): string | undefined {
  return env.adminSecret || env.cronSecret;
}

export function adminToken(): string | null {
  const s = secret();
  return s ? createHmac("sha256", s).update("geueoman-admin-v1").digest("base64url") : null;
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function checkSecret(input: string): boolean {
  const s = secret();
  return !!s && !!input && same(input, s);
}

export async function isAdmin(): Promise<boolean> {
  const t = adminToken();
  const c = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!t && !!c && same(c, t);
}
