import { firstLeg, type Graph } from "@/engine/graph";
import type { Clock } from "@/engine/types";

/** data/last-trains.json: station → line → week ("1" 평일, "2" 토, "3" 휴일) → terminal → last departure ("24:51"). */
export type LastTrains = Record<string, Record<string, Record<string, Record<string, string>>>>;

export type LastTrain = { time: string; line: string; dest: string; transfers: number; approx: boolean };

export function weekTag(at: Clock): "1" | "2" | "3" {
  if (at.holiday || at.weekday === 0) return "3";
  return at.weekday === 6 ? "2" : "1";
}

/**
 * Last train from the meeting station that actually reaches where this person leaves the first line
 * (their home station, or their first transfer station). The very last train often turns back early
 * (e.g. 서울역행), so we pick the latest train whose terminal lies at or beyond that point on the line.
 * A trip with transfers may need an earlier train — callers say so. Null when no train is known to get there.
 */
export function lastTrainHome(
  graph: Graph,
  _lineOrder: Map<string, string[]>,
  data: LastTrains,
  meeting: string,
  home: string,
  at: Clock,
): LastTrain | null {
  const leg = firstLeg(graph, meeting, home);
  if (!leg) return null;
  const byDest = data[meeting]?.[leg.line]?.[weekTag(at)];
  if (!byDest) return null;
  const toAlight = lineDistance(graph, leg.line, meeting, leg.alight);
  if (!Number.isFinite(toAlight) || toAlight === 0) return null;
  let best: { time: string; dest: string } | null = null;
  for (const [destRaw, time] of Object.entries(byDest)) {
    const dest = graph.lines.has(destRaw) ? destRaw : destRaw.replace(/역$/, "");
    const total = lineDistance(graph, leg.line, meeting, dest);
    const rest = lineDistance(graph, leg.line, leg.alight, dest);
    // The alight station lies on the way to this terminal (or is the terminal).
    const covers = Number.isFinite(total) && Number.isFinite(rest) && Math.abs(toAlight + rest - total) < 0.6;
    if (covers && (!best || time > best.time)) best = { time, dest };
  }
  return best ? { ...best, line: leg.line, transfers: leg.transfers, approx: false } : null;
}

/** Travel minutes between two stations using only one line's edges (no transfers). Infinity if not on it. */
export function lineDistance(graph: Graph, line: string, from: string, to: string): number {
  const start = `${from}|${line}`;
  const goal = `${to}|${line}`;
  if (!graph.adj.has(start) || !graph.adj.has(goal)) return Infinity;
  if (start === goal) return 0;
  const dist = new Map<string, number>([[start, 0]]);
  const queue: string[] = [start];
  while (queue.length) {
    queue.sort((x, y) => dist.get(x)! - dist.get(y)!);
    const u = queue.shift()!;
    if (u === goal) return dist.get(u)!;
    for (const [v, w] of graph.adj.get(u) ?? []) {
      if (!v.endsWith(`|${line}`)) continue; // stay on this line
      const nd = dist.get(u)! + w;
      if (nd < (dist.get(v) ?? Infinity)) {
        dist.set(v, nd);
        queue.push(v);
      }
    }
  }
  return Infinity;
}
