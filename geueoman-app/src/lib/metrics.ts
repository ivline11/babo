/** Pure product-metric aggregation for /admin (§9). Rows come from the `analytics` table. */
export type Row = { anon_id: string | null; event: string; created_at: string };

const kstDay = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const ratio = (a: number, b: number) => (b ? a / b : null);

export function computeMetrics(rows: Row[]) {
  const users = (ev: string) => new Set(rows.filter((r) => r.event === ev && r.anon_id).map((r) => r.anon_id!));
  const count = (ev: string) => rows.filter((r) => r.event === ev).length;

  const viewers = users("view");
  const recommenders = users("recommend");
  const activated = [...viewers].filter((u) => recommenders.has(u)).length;

  // Retention: of anon ids first seen on day d, how many came back on d+1 / d+7.
  const days = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.anon_id) continue;
    const s = days.get(r.anon_id) ?? new Set<string>();
    s.add(kstDay(r.created_at));
    days.set(r.anon_id, s);
  }
  const lastDay = rows.reduce((m, r) => (kstDay(r.created_at) > m ? kstDay(r.created_at) : m), "");
  const plus = (d: string, n: number) => {
    const x = new Date(`${d}T00:00:00Z`);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const retention = (n: number) => {
    let cohort = 0;
    let back = 0;
    for (const set of days.values()) {
      const first = [...set].sort()[0];
      if (plus(first, n) > lastDay) continue; // not observable yet
      cohort++;
      if (set.has(plus(first, n))) back++;
    }
    return { cohort, rate: ratio(back, cohort) };
  };

  return {
    users: viewers.size,
    activation: ratio(activated, viewers.size),
    recommendToPlan: ratio(count("plan_open"), count("recommend")),
    shareRate: ratio(count("share_create"), count("recommend")),
    opensPerShare: ratio(count("share_open"), count("share_create")),
    ctaRate: ratio(count("share_cta_click"), count("share_open")),
    d1: retention(1),
    d7: retention(7),
    counts: Object.fromEntries([...new Set(rows.map((r) => r.event))].sort().map((e) => [e, count(e)])),
  };
}
