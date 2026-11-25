/**
 * Meet Map v4 (checklist V4): what shared meetups say about where people meet. Pure, testable.
 *
 * Counting (V4-1): every share is one meetup at one place (a 번화가 strip counts as one place), no matter how many
 * districts its people came from, and a device counts once per place per period — re-sharing the same result,
 * or one person sharing many times, doesn't inflate anything.
 * Publishing (V4-3): a place (or a district's list) shows only when at least `k` different devices are behind it.
 */
export type MeetShare = {
  /** ISO time of the share. */
  at: string;
  hotspotId: string;
  /** 구/시 of the people's departure stations. */
  districts: string[];
  /** Salted client hash, else the anonymous device id, else the share id. Never shown. */
  device: string;
  vibe: string;
};

export type MeetPlace = { key: string; label: string; district: string; lat: number | null; lng: number | null; hotspotId: string };

export type RankedPlace = MeetPlace & {
  devices: number;
  /** Same place in the previous period (null when there is no previous period, e.g. "전체"). */
  prevDevices: number | null;
  rank: number;
  prevRank: number | null;
};

export type MeetMapView = {
  /** Different devices that shared a meetup in the period. */
  devices: number;
  trending: RankedPlace[];
  /** "○○ 사람들은 여기서 만나요" for the chosen district. */
  forDistrict: { district: string; places: RankedPlace[] } | null;
  /** Districts with enough devices to have their own list. */
  districts: string[];
};

const DAY = 864e5;

function rank(rows: MeetShare[], resolve: (id: string) => MeetPlace | null, k: number): Map<string, { place: MeetPlace; devices: number }> {
  const seen = new Map<string, { place: MeetPlace; devs: Set<string> }>();
  for (const r of rows) {
    const p = resolve(r.hotspotId);
    if (!p) continue;
    const e = seen.get(p.key) ?? { place: p, devs: new Set<string>() };
    e.devs.add(r.device);
    seen.set(p.key, e);
  }
  const out = new Map<string, { place: MeetPlace; devices: number }>();
  for (const [key, e] of seen) if (e.devs.size >= k) out.set(key, { place: e.place, devices: e.devs.size });
  return out;
}

function toRanked(cur: Map<string, { place: MeetPlace; devices: number }>, prev: Map<string, { place: MeetPlace; devices: number }> | null, limit: number): RankedPlace[] {
  const order = (m: Map<string, { place: MeetPlace; devices: number }>) =>
    [...m.values()].sort((a, b) => b.devices - a.devices || a.place.label.localeCompare(b.place.label));
  const prevRank = new Map(prev ? order(prev).map((x, i) => [x.place.key, i + 1]) : []);
  return order(cur)
    .slice(0, limit)
    .map((x, i) => ({ ...x.place, devices: x.devices, rank: i + 1, prevDevices: prev ? (prev.get(x.place.key)?.devices ?? 0) : null, prevRank: prev ? (prevRank.get(x.place.key) ?? null) : null }));
}

export function aggregateMeetups(
  shares: MeetShare[],
  resolve: (hotspotId: string) => MeetPlace | null,
  opts: { now: Date; rangeDays: number | null; k: number; vibe?: string; district?: string | null; limit?: number },
): MeetMapView {
  const limit = opts.limit ?? 10;
  const now = opts.now.getTime();
  const rows = shares.filter((s) => !opts.vibe || opts.vibe === "any" || s.vibe === opts.vibe);
  const inRange = (s: MeetShare, from: number, to: number) => {
    const t = Date.parse(s.at);
    return t >= from && t < to;
  };
  const cur = opts.rangeDays == null ? rows : rows.filter((s) => inRange(s, now - opts.rangeDays! * DAY, now + 1));
  const prev = opts.rangeDays == null ? null : rows.filter((s) => inRange(s, now - 2 * opts.rangeDays! * DAY, now - opts.rangeDays! * DAY));

  const trending = toRanked(rank(cur, resolve, opts.k), prev ? rank(prev, resolve, opts.k) : null, limit);

  // Districts that have enough different devices of their own.
  const byDistrict = new Map<string, Set<string>>();
  for (const s of cur) for (const d of new Set(s.districts)) byDistrict.set(d, (byDistrict.get(d) ?? new Set()).add(s.device));
  const districts = [...byDistrict.entries()]
    .filter(([, devs]) => devs.size >= opts.k)
    .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))
    .map(([d]) => d);

  const forDistrict =
    opts.district && districts.includes(opts.district)
      ? {
          district: opts.district,
          places: toRanked(
            rank(cur.filter((s) => s.districts.includes(opts.district!)), resolve, opts.k),
            prev ? rank(prev.filter((s) => s.districts.includes(opts.district!)), resolve, opts.k) : null,
            5,
          ),
        }
      : null;

  return { devices: new Set(cur.map((s) => s.device)).size, trending, forDistrict, districts };
}
