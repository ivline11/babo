"use client";
import { useEffect, useState } from "react";
import type { Recommendation } from "@/engine/types";
import { spotFor } from "@/lib/here";

export type DoorLeg = { minutes: number; bus: boolean };
/** hotspotId → origin index → door-to-door minutes. */
export type DoorTimes = Record<string, Record<number, DoorLeg>>;

/**
 * Checklist N2: real routes from where people actually start (GPS / address picked on this phone) to the three
 * picks. One ODsay call per (start, pick); starts typed as a station have no spot and keep the graph minutes.
 */
export function useDoorTimes(recs: Recommendation[], origins: string[]): DoorTimes {
  const [out, setOut] = useState<DoorTimes>({});
  const ids = recs.map((r) => r.hotspot.id).join(",");
  const key = origins.join("|");
  useEffect(() => {
    let stale = false;
    const spots = origins.map((o) => spotFor(o));
    if (!ids || !spots.some(Boolean)) return;
    for (const id of ids.split(",")) {
      spots.forEach((from, i) => {
        if (!from) return;
        fetch("/api/route/from", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ from, to: { hotspotId: id } }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { route: { totalMin: number; bus: boolean } | null } | null) => {
            if (stale || !d?.route) return;
            setOut((cur) => ({ ...cur, [id]: { ...cur[id], [i]: { minutes: d.route!.totalMin, bus: d.route!.bus } } }));
          })
          .catch(() => {});
      });
    }
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, key]);
  return out;
}
