import { COMPANIONS, VIBE_QUERIES } from "@/engine/types";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { normalizeWhen } from "@/engine/time";
import { parsePicks } from "@/engine/contentRoutes";

export const OriginSchema = z.union([
  z.object({ kind: z.literal("station"), station: z.string().trim().min(1).max(30) }),
  z.object({ kind: z.literal("gps"), lat: z.number().min(33).max(39), lng: z.number().min(124).max(132) }),
  z.object({
    kind: z.literal("near"),
    stops: z.array(z.object({ station: z.string().trim().min(1).max(30), walk: z.number().int().min(0).max(30) })).min(1).max(3),
  }),
]);

export const QuerySchema = z.object({
  origins: z.array(OriginSchema).min(1, "출발역을 입력해 주세요").max(8, "출발역은 8개까지 넣을 수 있어요"),
  when: z.string().max(20).optional().transform((w) => normalizeWhen(w)),
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
  vibe: z.enum(VIBE_QUERIES).default("any"),
  companion: z.enum(COMPANIONS).optional(),
  picks: z.array(z.string().max(30)).max(8).optional().transform((p) => (p ? parsePicks(p.join(",")) : undefined)),
  budget: z.union([z.literal("any"), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).default("any"),
  age: z.enum(["10", "20", "30", "40+"]).optional(),
  exclude: z.array(z.string().max(60)).max(50).optional(),
  seed: z.number().int().optional(),
});
export type QueryInput = z.infer<typeof QuerySchema>;

/** Station-only query (GPS and addresses already resolved to stations) encoded into a stateless queryId. */
export const StoredQuerySchema = z.object({
  /** Origin tokens (src/lib/origin.ts): "신촌" or "신촌+8/이대+11" — station names and walking minutes only. */
  s: z.array(z.string().min(1).max(100)).min(1).max(8),
  w: z.string().max(20).transform((w) => normalizeWhen(w)),
  t: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
  v: z.enum(VIBE_QUERIES),
  b: z.union([z.literal("any"), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  a: z.enum(["10", "20", "30", "40+"]).optional(),
  k: z.array(z.string().max(30)).max(4).optional(),
  c: z.enum(COMPANIONS).optional(),
});
export type StoredQuery = z.input<typeof StoredQuerySchema>;

/**
 * queryId = base64url(payload) + "." + HMAC. The signature proves the query came from /api/recommend,
 * so shares (and the Meet Map counts they write) can't be forged from hand-made queries.
 * Secret: QUERY_SIGNING_SECRET, falling back to CRON_SECRET. Without either (local dev), ids are unsigned.
 */
function signingSecret(): string | undefined {
  return process.env.QUERY_SIGNING_SECRET || process.env.CRON_SECRET || undefined;
}
function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url").slice(0, 22);
}

export function encodeQuery(q: StoredQuery): string {
  const payload = Buffer.from(JSON.stringify(q), "utf8").toString("base64url");
  const secret = signingSecret();
  return secret ? `${payload}.${sign(payload, secret)}` : payload;
}

export function decodeQuery(id: string): StoredQuery | null {
  try {
    const [payload, sig] = id.split(".");
    const secret = signingSecret();
    if (secret) {
      const expected = Buffer.from(sign(payload, secret));
      const given = Buffer.from(sig ?? "");
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    }
    const r = StoredQuerySchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export function zodMessage(err: z.ZodError): string {
  return err.issues[0]?.message && !err.issues[0].message.startsWith("Invalid") ? err.issues[0].message : "입력한 내용을 다시 확인해 주세요";
}
