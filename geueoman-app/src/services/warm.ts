import "server-only";
import { hotspots } from "@/lib/data";
import type { AreaTabId } from "@/engine";
import { areaService } from "./area";

/** Tabs people open first; the rest load on demand. */
const WARM_TABS: AreaTabId[] = ["food", "cafe", "drink", "indoor"];
const ROUTE_TABS: AreaTabId[] = ["food", "cafe", "drink", "indoor", "shop", "culture", "exp", "sport", "outdoor"];

/**
 * Nightly warm-up (checklist F2): fill the shared cache for the 1등급 areas before people wake up, so their first
 * tap is instant. ~13 Kakao + up to 120 Naver calls per area; stops early when the time budget runs out.
 */
export async function warmAreas(budgetMs = 240_000, concurrency = 4): Promise<{ done: number; total: number }> {
  const started = Date.now();
  const tier1 = hotspots.filter((h) => h.destTier === 1);
  const jobs = [
    ...tier1.flatMap((h) => WARM_TABS.map((t) => () => areaService(h, t))),
    // V6: the route rows read every tab's light list.
    ...tier1.flatMap((h) => ROUTE_TABS.map((t) => () => areaService(h, t, undefined, undefined, "light"))),
  ];
  let i = 0;
  let done = 0;
  const worker = async () => {
    while (i < jobs.length && Date.now() - started < budgetMs) {
      const job = jobs[i++];
      await job().then(() => done++).catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return { done, total: jobs.length };
}
