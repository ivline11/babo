import "server-only";
import { createHash } from "node:crypto";

/**
 * Salted hash of client IP + user agent (24 hex chars). The raw IP is never stored or logged.
 * Used instead of the client-chosen device id to dedupe Meet Map counts and 👍 (checklist 24단계 ⑤).
 */
export function clientHash(req: Request): string {
  const h = req.headers;
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  const ua = h.get("user-agent") ?? "";
  const salt = process.env.QUERY_SIGNING_SECRET || process.env.CRON_SECRET || "dev-salt";
  return createHash("sha256").update(`${salt}|${ip}|${ua}`).digest("hex").slice(0, 24);
}
