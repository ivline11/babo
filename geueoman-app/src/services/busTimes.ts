import "server-only";
import { CONFIG, shownLeg, type Scored, type TravelLeg } from "@/engine";
import { transitRoute } from "@/adapters/odsay";
import { districtOf, stationByName } from "@/lib/data";

/**
 * Checklist V5-2: bus-inclusive travel for the final picks only. The subway graph can't see buses, so a 번화가 that
 * sits away from its station (walkIn) or a long rail trip may be quicker by bus. Each candidate leg asks ODsay once
 * (6 h cache, daily budget in the adapter); the bus time replaces the rail time only when it is clearly faster.
 * Order and scores stay as they were — only the minutes people see (and reasons built from them) change.
 */
export async function withBusTimes(ranked: Scored[], ids: string[]): Promise<Scored[]> {
  const B = CONFIG.bus;
  const pick = new Set(ids);
  type Job = { row: Scored; i: number; leg: TravelLeg };
  const jobs: Job[] = [];
  for (const row of ranked) {
    if (!pick.has(row.hotspot.id)) continue;
    row.travel.forEach((leg, i) => {
      if (leg.walkOnly || leg.minutes <= 0 || !leg.from) return;
      if ((row.hotspot.walkIn ?? 0) >= B.minWalkIn || leg.minutes >= B.minLeg) jobs.push({ row, i, leg });
    });
  }
  // Longest trips first: that is where a bus changes what people see the most.
  const todo = jobs.sort((a, b) => b.leg.minutes - a.leg.minutes).slice(0, B.maxCalls);
  if (!todo.length) return ranked;

  const results = await Promise.all(
    todo.map(async (j) => {
      const from = stationByName.get(j.leg.from!);
      const d = districtOf(j.row.hotspot.id);
      const to = d ?? (j.row.hotspot.lat != null && j.row.hotspot.lng != null ? { lat: j.row.hotspot.lat, lng: j.row.hotspot.lng } : stationByName.get(j.leg.station));
      if (!from || !to) return null;
      const route = await transitRoute({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }, "all", true);
      if (!route || !route.legs.some((l) => l.mode === "bus")) return null;
      const minutes = route.totalMin + (j.leg.fromWalk ?? 0);
      return minutes <= shownLeg(j.leg) - B.minGain ? { j, minutes } : null;
    }),
  );

  const changed = new Map<Scored, TravelLeg[]>();
  for (const r of results) {
    if (!r) continue;
    const travel = changed.get(r.j.row) ?? [...r.j.row.travel];
    travel[r.j.i] = { ...travel[r.j.i], minutes: r.minutes, bus: true, source: "odsay" };
    changed.set(r.j.row, travel);
  }
  if (!changed.size) return ranked;
  return ranked.map((row) => {
    const travel = changed.get(row);
    if (!travel) return row;
    const shown = travel.map(shownLeg);
    return { ...row, travel, range: Math.max(...shown) - Math.min(...shown) };
  });
}
