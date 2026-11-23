import { firstLeg, type Graph } from "@/engine/graph";
import type { Clock } from "@/engine/types";

/** data/last-trains.json shape: station → line → week ("1" 평일, "2" 토, "3" 휴일) → dir → last departure. */
export type LastTrains = Record<string, Record<string, Record<string, Record<string, { time: string; dest: string }>>>>;

export type LastTrain = { time: string; line: string; dest: string; transfers: number; approx: boolean };

export function weekTag(at: Clock): "1" | "2" | "3" {
  if (at.holiday || at.weekday === 0) return "3";
  return at.weekday === 6 ? "2" : "1";
}

/**
 * Last train from the meeting station toward one person's home station, on the first line of the fastest path.
 * Direction = the timetable direction whose terminal lies beyond the next station on that line (route order from
 * the graph). If that can't be decided (loops, branches), the earlier of the two is used and `approx` is set.
 * A trip with transfers may need an earlier train — callers say so.
 */
export function lastTrainHome(
  graph: Graph,
  lineOrder: Map<string, string[]>,
  data: LastTrains,
  meeting: string,
  home: string,
  at: Clock,
): LastTrain | null {
  const leg = firstLeg(graph, meeting, home);
  if (!leg) return null;
  const dirs = data[meeting]?.[leg.line]?.[weekTag(at)];
  if (!dirs) return null;
  const order = lineOrder.get(leg.line) ?? [];
  const idx = (n: string) => order.indexOf(n) >= 0 ? order.indexOf(n) : order.indexOf(n.replace(/역$/, ""));
  const from = idx(meeting);
  const step = Math.sign(idx(leg.next) - from);
  const options = Object.values(dirs);
  const matching = options.filter((d) => {
    const t = idx(d.dest);
    return from >= 0 && t >= 0 && step !== 0 && Math.sign(t - from) === step;
  });
  if (matching.length === 1) return { ...matching[0], line: leg.line, transfers: leg.transfers, approx: false };
  if (!options.length) return null;
  const earliest = options.reduce((a, b) => (b.time < a.time ? b : a));
  return { ...earliest, line: leg.line, transfers: leg.transfers, approx: true };
}
