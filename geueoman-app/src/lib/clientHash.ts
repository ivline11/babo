import "server-only";
import { createHash } from "node:crypto";

/**
 * Salted hash of the client IP (24 hex chars). The raw IP is never stored or logged.
 * Used instead of the client-chosen device id to dedupe Meet Map counts and 👍 (checklist 24단계 ⑤).
 *
 * IP source, most trusted first: `x-vercel-forwarded-for` / `x-real-ip` (set by the Vercel edge, not by the
 * client), then the right-most `x-forwarded-for` hop (added by the nearest proxy). Never the left-most hop,
 * which the client can forge. The user agent is NOT part of the key: it is attacker-controlled and would let
 * one client mint unlimited identities. Trade-off: people behind one NAT share a 👍.
 */
export function clientIp(req: Request): string {
  const h = req.headers;
  const trusted = h.get("x-vercel-forwarded-for") ?? h.get("x-real-ip");
  if (trusted) return trusted.split(",")[0].trim();
  const hops = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  return hops.length ? hops[hops.length - 1] : "unknown";
}

export function clientHash(req: Request): string {
  const salt = process.env.QUERY_SIGNING_SECRET || process.env.CRON_SECRET || "dev-salt";
  return createHash("sha256").update(`${salt}|${clientIp(req)}`).digest("hex").slice(0, 24);
}
