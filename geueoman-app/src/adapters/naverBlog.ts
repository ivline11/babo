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
    const q = encodeURIComponent(query);
    // New keys come from NAVER Cloud "API HUB" (the developers.naver.com search API takes no new apps);
    // keys from the old developer center still work on the old address.
    try {
      const r = await getJson("naver-blog-hub", `https://naverapihub.apigw.ntruss.com/search/v1/blog?query=${q}&display=1&start=1&format=json`, Resp, {
        headers: { "X-NCP-APIGW-API-KEY-ID": env.naverClientId!, "X-NCP-APIGW-API-KEY": env.naverClientSecret! },
        timeoutMs: 2500,
      });
      return r.total;
    } catch {
      const r = await getJson("naver-blog", `https://openapi.naver.com/v1/search/blog.json?display=1&query=${q}`, Resp, {
        headers: { "X-Naver-Client-Id": env.naverClientId!, "X-Naver-Client-Secret": env.naverClientSecret! },
        timeoutMs: 2500,
      });
      return r.total;
    }
  }).catch(() => null);
}
