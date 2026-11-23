import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Query, Recommendation } from "@/engine";
import type { Target } from "@/engine/time";
import { getGraph } from "@/lib/data";
import { LINE_STATIONS } from "@/lib/lines";
import { lastTrainHome, type LastTrains } from "@/lib/lastTrain";

let data: LastTrains | null | undefined;
function load(): LastTrains | null {
  if (data !== undefined) return data;
  try {
    data = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/last-trains.json"), "utf8")) as LastTrains;
  } catch {
    data = null; // not collected yet → feature quietly off
  }
  return data;
}

/** Attach last trains for evening (18시+) or drinking meetups; adds a reason for the earliest one. */
export function withLastTrains(recs: Recommendation[], q: Query, target: Target): Recommendation[] {
  const d = load();
  if (!d || !(target.hour >= 18 || q.vibe === "drink")) return recs;
  const graph = getGraph();
  return recs.map((r) => {
    const station = r.hotspot.stations[0];
    const lastTrains = r.travel
      .map((t) => {
        const home = t.originLabel.replace(/ 근처$/, "");
        const lt = lastTrainHome(graph, LINE_STATIONS, d, station, home, target);
        return lt ? { originLabel: t.originLabel, ...lt } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    if (!lastTrains.length) return r;
    const earliest = lastTrains.reduce((a, b) => (b.time < a.time ? b : a));
    const reason = `막차 빠른 사람: ${earliest.originLabel} ${earliest.time.replace(/^(2[4-9])/, (h) => String(Number(h) - 24).padStart(2, "0"))}`;
    return { ...r, lastTrains, reasons: [reason, ...r.reasons].slice(0, 2) };
  });
}
