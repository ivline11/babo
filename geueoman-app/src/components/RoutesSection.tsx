"use client";
import { useEffect, useState } from "react";
import { TrainFront } from "lucide-react";
import type { Recommendation, TravelLeg } from "@/engine/types";
import { LINE_SHORT, lineColor, lineFromTransitName } from "@/lib/lines";
import { shownMinutes } from "@/engine/minutes";
import { spotFor } from "@/lib/here";

type RouteDetail = {
  origin: string;
  minutes: number;
  source: "graph";
  route: {
    totalMin: number;
    fare?: number;
    transfers: number;
    legs: { mode: string; minutes: number; line?: string; from?: string; to?: string }[];
  } | null;
};

/** Per-person route to the area (ODsay, loaded lazily) with subway-only / bus toggle and last trains. */
export function RoutesSection({
  hotspotId,
  station,
  travel,
  lastTrains,
  origins = [],
}: {
  hotspotId: string;
  station: string;
  travel: Pick<TravelLeg, "originLabel">[];
  /** Origin tokens in the same order as `travel`: a start with a remembered spot gets the route from there (N2). */
  origins?: string[];
  lastTrains?: Recommendation["lastTrains"];
}) {
  const [routes, setRoutes] = useState<RouteDetail[] | null>(null);
  const [routeMode, setRouteMode] = useState<"subway" | "all">("subway");
  const originTokens = origins;
  const originsParam = travel.map((t) => t.originLabel.replace(/ 근처$/, "")).join(",");

  useEffect(() => {
    setRoutes(null);
    fetch(`/api/route-detail?${new URLSearchParams({ hotspotId, origins: originsParam, mode: routeMode })}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setRoutes(d.routes))
      .catch(() => setRoutes([]));
  }, [hotspotId, originsParam, routeMode]);

  // N2: door-to-door from where they really are (GPS / address on this phone), any mode.
  const [door, setDoor] = useState<Record<number, NonNullable<RouteDetail["route"]>>>({});
  const tokens = originTokens.join("|");
  useEffect(() => {
    let stale = false;
    setDoor({});
    originTokens.forEach((t, i) => {
      const from = spotFor(t);
      if (!from) return;
      fetch("/api/route/from", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from, to: { hotspotId } }) })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => !stale && d?.route && setDoor((cur) => ({ ...cur, [i]: d.route })))
        .catch(() => {});
    });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotspotId, tokens]);

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-bold">가는 길</h3>
        <div
          className="flex rounded-full bg-muted p-0.5 text-xs font-semibold"
          role="group"
          aria-label="경로 기준"
        >
          {(["subway", "all"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={routeMode === m}
              onClick={() => setRouteMode(m)}
              className={`h-9 rounded-full px-3 ${routeMode === m ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >
              {m === "subway" ? "지하철만" : "버스 포함"}
            </button>
          ))}
        </div>
      </div>
      {!routes && <div className="h-16 animate-pulse rounded-2xl bg-muted" />}
      <ul className="space-y-1.5">
        {routes?.map((r0, idx) => {
          const d = door[idx];
          // With a real start: its route in both modes, labelled as from there.
          const r = d ? { ...r0, origin: `내 위치 (${r0.origin} 근처)`, route: d } : r0;
          const mode = d ? "all" : routeMode;
          return (
          <li key={r0.origin} className="rounded-xl bg-card p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold">
                <TrainFront className="size-4" />
                {r.origin} → {station}
              </span>
              <span className="font-bold tabular-nums">
                {mode === "all" && r.route
                  ? `${r.route.totalMin}분`
                  : Number.isFinite(r.minutes)
                    ? `약 ${shownMinutes(r.minutes)}분`
                    : "-"}
                <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                  {mode === "all" && r.route ? "버스 포함" : "지하철"}
                </span>
              </span>
            </div>
            {mode === "subway" &&
              r.route &&
              Number.isFinite(r.minutes) &&
              Math.abs(r.route.totalMin - shownMinutes(r.minutes)) > 5 && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  역까지 걷는 시간·환승 포함 {r.route.totalMin}분 (ODsay)
                </p>
              )}
            {(() => {
              const lt = lastTrains?.find((x) => x.originLabel.replace(/ 근처$/, "") === r.origin);
              if (!lt) return null;
              const hhmm = lt.time.replace(/^(2[4-9])/, (h) =>
                String(Number(h) - 24).padStart(2, "0"),
              );
              return (
                <p className="mt-1 text-[12px] font-medium">
                  🌙 막차 {lt.approx ? "약 " : ""}
                  {hhmm} · {lt.line}
                  {lt.approx ? "" : ` ${lt.dest}행`}
                  {lt.transfers > 0 && (
                    <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                      환승이 있어서 좀 더 일찍 나와야 해요
                    </span>
                  )}
                </p>
              );
            })()}
            {mode === "all" && !r.route && (
              <p className="mt-0.5 text-[11px] text-muted-foreground">지금은 버스 경로를 불러올 수 없어서 지하철 시간을 보여드려요</p>
            )}
            {mode === "all" && r.route && Number.isFinite(r.minutes) && (
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                카드엔 지하철만 약 {shownMinutes(r.minutes)}분, 여긴 걷는 시간까지 넣은 경로 (ODsay)
              </p>
            )}
            {r.route && (
              <p className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                {r.route.legs
                  .filter((l) => l.mode !== "walk" && l.line)
                  .map((l, k) => {
                    const key = l.mode === "subway" ? lineFromTransitName(l.line) : null;
                    return (
                      <span key={k} className="inline-flex items-center gap-1">
                        {k > 0 && <span aria-hidden>›</span>}
                        <span
                          className="rounded-full px-1.5 py-px text-[11px] font-bold text-white"
                          style={{
                            background: key
                              ? lineColor(key)
                              : l.mode === "bus"
                                ? "#3d9b35"
                                : "#9aa0a9",
                          }}
                        >
                          {key
                            ? (LINE_SHORT[key] ?? key)
                            : l.mode === "bus"
                              ? `버스 ${l.line}`
                              : l.line}
                        </span>
                      </span>
                    );
                  })}
                {r.route.fare ? (
                  <span className="ml-1">{r.route.fare.toLocaleString()}원</span>
                ) : null}
              </p>
            )}
          </li>
          );
        })}
      </ul>
    </section>
  );
}
