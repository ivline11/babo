import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminToken, checkSecret } from "@/lib/adminAuth";
import { clientHash } from "@/lib/clientHash";

/**
 * Brute-force guard: 5 wrong attempts per client (salted IP hash) per 15 minutes, then refuse; every failure
 * also waits 0.8 s. Per server instance, on top of the Vercel Firewall limit.
 */
const WINDOW_MS = 15 * 60_000;
const MAX_FAILS = 5;
const fails = new Map<string, { n: number; since: number }>();

/** Form POST from /admin/login: sets the HttpOnly admin cookie, never echoes the secret. */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const who = clientHash(req);
  const now = Date.now();
  const f = fails.get(who);
  if (f && now - f.since < WINDOW_MS && f.n >= MAX_FAILS) return NextResponse.redirect(new URL("/admin/login?e=2", url), 303);
  const form = await req.formData().catch(() => null);
  const input = String(form?.get("secret") ?? "");
  if (!checkSecret(input)) {
    fails.set(who, f && now - f.since < WINDOW_MS ? { n: f.n + 1, since: f.since } : { n: 1, since: now });
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.redirect(new URL("/admin/login?e=1", url), 303);
  }
  fails.delete(who);
  const res = NextResponse.redirect(new URL("/admin", url), 303);
  res.cookies.set(ADMIN_COOKIE, adminToken()!, { httpOnly: true, secure: url.protocol === "https:", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
