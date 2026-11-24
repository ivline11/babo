import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { cached, HOUR } from "./cache";
import { getJson } from "./http";
import { allowCalls } from "./budget";

const Resp = z.object({ total: z.number() });

export function naverEnabled() {
  return !!env.naverClientId && !!env.naverClientSecret && !env.disableExternal;
}

/**
 * Number of Naver blog posts for a query ("성수 ○○식당"): the popularity signal behind 🔥 (checklist B5).
 * Null when the key is missing, the budget is spent or the call fails. Cached 24 h.
 */
export async function blogCount(query: string): Promise<number | null> {
  if (!naverEnabled()) return null;
  return cached(`naver:blog:${query}`, 24 * HOUR, async () => {
    if (!(await allowCalls("naver"))) throw new Error("budget");
    const u = `https://openapi.naver.com/v1/search/blog.json?display=1&query=${encodeURIComponent(query)}`;
    const r = await getJson("naver-blog", u, Resp, {
      headers: { "X-Naver-Client-Id": env.naverClientId!, "X-Naver-Client-Secret": env.naverClientSecret! },
      timeoutMs: 2500,
    });
    return r.total;
  }).catch(() => null);
}
