"use client";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Footprints, RefreshCw, TrainFront, X } from "lucide-react";
import type { Plan, PlacePoint, Query, Recommendation } from "@/engine/types";
import { track } from "@/lib/client";
import { LINE_SHORT, lineColor, lineFromTransitName } from "@/lib/lines";
import { KakaoMap, type MapPin } from "./KakaoMap";
import { shownMinutes } from "@/engine/minutes";

type PlanResult = Plan & { center: { lat: number; lng: number } | null };
type RouteDetail = {
  origin: string;
  minutes: number;
  source: "graph";
  route: { totalMin: number; fare?: number; transfers: number; legs: { mode: string; minutes: number; line?: string; from?: string; to?: string }[] } | null;
};

export function PlanSheet({
  rec,
  vibe,
  budget,
  date,
  age,
  rainy,
  withRoutes,
  onClose,
}: {
  rec: Recommendation;
  vibe: Query["vibe"];
  budget: Query["budget"];
  date?: string;
  age?: Query["age"];
  rainy?: boolean;
  withRoutes: boolean;
  onClose: () => void;
}) {
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [routes, setRoutes] = useState<RouteDetail[] | null>(null);
  const [routeMode, setRouteMode] = useState<"subway" | "all">("subway");
  const [choice, setChoice] = useState<number[]>([]);
  const [err, setErr] = useState(false);

  useEffect(() => {
    track("plan_open", { hotspot: rec.hotspot.id, rank: rec.rank });
    const p = new URLSearchParams({ hotspotId: rec.hotspot.id, vibe, budget: String(budget), ...(date ? { date } : {}), ...(age ? { age } : {}), ...(rainy ? { rainy: "1" } : {}) });
    fetch(`/api/plan?${p}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: PlanResult) => {
        setPlan(d);
        setChoice(d.stops.map(() => 0));
      })
      .catch(() => setErr(true));
  }, [rec, vibe, budget, date, age, rainy]);

  useEffect(() => {
    if (!withRoutes) return;
    setRoutes(null);
    const o = rec.travel.map((t) => t.originLabel.replace(/ 근처$/, "")).join(",");
    fetch(`/api/route-detail?${new URLSearchParams({ hotspotId: rec.hotspot.id, origins: o, mode: routeMode })}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setRoutes(d.routes))
      .catch(() => setRoutes([]));
  }, [rec, withRoutes, routeMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const stops = useMemo(
    () =>
      plan?.stops.map((s, i) => {
        const options = [s.place, ...s.spares].filter((p): p is PlacePoint => !!p);
        return { ...s, current: options[choice[i] % Math.max(1, options.length)] ?? null, options };
      }) ?? [],
    [plan, choice],
  );

  const pins: MapPin[] = useMemo(() => {
    const p: MapPin[] = [];
    if (plan?.center) p.push({ ...plan.center, label: `${rec.hotspot.stations[0]}역`, n: "🚉" });
    stops.forEach((s, i) => {
      if (s.current) p.push({ lat: s.current.lat, lng: s.current.lng, label: s.current.name, n: i + 1 });
      else if (s.event) p.push({ lat: s.event.lat, lng: s.event.lng, label: s.event.title, n: i + 1 });
    });
    return p;
  }, [plan, stops, rec.hotspot.stations]);

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={`${rec.hotspot.label} 코스`}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-background pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-background/95 px-5 pt-4 pb-3 backdrop-blur">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">{rec.hotspot.district} · {rec.hotspot.stations[0]}역</p>
            <h2 className="text-xl font-extrabold">{rec.hotspot.label} 코스</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="grid size-10 place-items-center rounded-full bg-muted">
            <X className="size-5" />
          </button>
        </div>

        <KakaoMap pins={pins} className="mx-5 mb-4 h-48 overflow-hidden rounded-2xl bg-muted" />

        <div className="px-5">
          {!plan && !err && <PlanSkeleton />}
          {(err || (plan && plan.source === "none" && !plan.events.length)) && (
            <div className="rounded-2xl bg-muted p-4 text-sm">
              <p>주변 장소 정보를 지금 불러올 수 없어요.</p>
              <a
                href={`https://map.kakao.com/?q=${encodeURIComponent(rec.hotspot.stations[0] + "역 맛집")}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-semibold underline underline-offset-2"
              >
                카카오맵에서 보기 <ExternalLink className="size-3.5" />
              </a>
            </div>
          )}
          {plan && plan.source !== "none" && (
            <ol className="space-y-2">
              {stops.map((s, i) => (
                <li key={i}>
                  {i > 0 && s.walkMin > 0 && (
                    <p className="flex items-center gap-1 py-1 pl-4 text-xs text-muted-foreground">
                      <Footprints className="size-3.5" /> 걸어서 {s.walkMin}분
                    </p>
                  )}
                  <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-foreground text-sm font-bold text-background">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-muted-foreground">{s.label}</p>
                      {s.event ? (
                        <a href={s.event.url} target="_blank" rel="noreferrer" onClick={() => track("event_click", { id: s.event!.id })} className="block truncate font-semibold">
                          {s.event.title}
                        </a>
                      ) : s.current ? (
                        <a href={s.current.url} target="_blank" rel="noreferrer" onClick={() => track("place_click", { slot: i })} className="block truncate font-semibold">
                          {s.current.name}
                          <span className="ml-1.5 text-xs font-normal text-muted-foreground">{s.current.category}</span>
                        </a>
                      ) : (
                        <p className="text-sm text-muted-foreground">근처에 마땅한 곳이 없어요</p>
                      )}
                    </div>
                    {s.options.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          track("stop_swap", { slot: i });
                          setChoice((c) => c.map((x, j) => (j === i ? x + 1 : x)));
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <RefreshCw className="size-3" /> 다른 곳
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
          {plan && plan.source !== "none" && <p className="mt-2 text-right text-[11px] text-muted-foreground">장소 정보 카카오 · 총 걷기 {plan.totalWalkMin}분</p>}

          {plan && plan.events.length > 0 && (
            <section className="mt-6">
              <h3 className="mb-2 text-sm font-bold">오늘 근처 행사</h3>
              <ul className="space-y-1.5">
                {plan.events.slice(0, 5).map((e) => (
                  <li key={e.id}>
                    <a href={e.url} target="_blank" rel="noreferrer" onClick={() => track("event_click", { id: e.id })} className="block rounded-xl bg-card p-3 text-sm">
                      <span className="mr-1.5 rounded bg-primary/10 px-1 text-[11px] font-bold text-primary">오늘</span>
                      {e.title}
                      <span className="block text-xs text-muted-foreground">{e.placeName} · {e.source === "web" ? "웹 수집" : "공공데이터"}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {withRoutes && (
            <section className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold">가는 길</h3>
                <div className="flex rounded-full bg-muted p-0.5 text-xs font-semibold" role="group" aria-label="경로 기준">
                  {(["subway", "all"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={routeMode === m}
                      onClick={() => setRouteMode(m)}
                      className={`rounded-full px-2.5 py-1 ${routeMode === m ? "bg-card shadow-sm" : "text-muted-foreground"}`}
                    >
                      {m === "subway" ? "지하철만" : "버스 포함"}
                    </button>
                  ))}
                </div>
              </div>
              {!routes && <div className="h-16 animate-pulse rounded-2xl bg-muted" />}
              <ul className="space-y-1.5">
                {routes?.map((r) => (
                  <li key={r.origin} className="rounded-xl bg-card p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold"><TrainFront className="size-4" />{r.origin} → {rec.hotspot.stations[0]}</span>
                      <span className="font-bold tabular-nums">
                        {routeMode === "all" && r.route ? `${r.route.totalMin}분` : Number.isFinite(r.minutes) ? `약 ${shownMinutes(r.minutes)}분` : "-"}
                        <span className="ml-1 text-[10px] font-normal text-muted-foreground">{routeMode === "all" && r.route ? "버스 포함" : "지하철"}</span>
                      </span>
                    </div>
                    {routeMode === "subway" && r.route && Number.isFinite(r.minutes) && Math.abs(r.route.totalMin - shownMinutes(r.minutes)) > 5 && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">역까지 걷기·환승 포함 실제 경로 {r.route.totalMin}분 (ODsay)</p>
                    )}
                    {(() => {
                      const lt = rec.lastTrains?.find((x) => x.originLabel.replace(/ 근처$/, "") === r.origin);
                      if (!lt) return null;
                      const hhmm = lt.time.replace(/^(2[4-9])/, (h) => String(Number(h) - 24).padStart(2, "0"));
                      return (
                        <p className="mt-1 text-[12px] font-medium">
                          🌙 막차 {lt.approx ? "약 " : ""}{hhmm} · {lt.line}{lt.approx ? "" : ` ${lt.dest}행`}
                          {lt.transfers > 0 && <span className="ml-1 text-[11px] font-normal text-muted-foreground">환승이 있어 더 일찍 나서야 할 수 있어요</span>}
                        </p>
                      );
                    })()}
                    {routeMode === "all" && r.route && Number.isFinite(r.minutes) && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">카드의 지하철 기준 약 {shownMinutes(r.minutes)}분 · 걷기 포함 실제 경로 (ODsay)</p>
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
                                  style={{ background: key ? lineColor(key) : l.mode === "bus" ? "#3d9b35" : "#9aa0a9" }}
                                >
                                  {key ? (LINE_SHORT[key] ?? key) : l.mode === "bus" ? `버스 ${l.line}` : l.line}
                                </span>
                              </span>
                            );
                          })}
                        {r.route.fare ? <span className="ml-1">{r.route.fare.toLocaleString()}원</span> : null}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function PlanSkeleton() {
  return (
    <div className="space-y-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted" />
      ))}
    </div>
  );
}
