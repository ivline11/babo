"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { AREA_TABS, TAB_BY_ID, type AreaPlace, type AreaTabId } from "@/engine/area";
import type { Recommendation } from "@/engine/types";
import { track } from "@/lib/client";
import { HOT_ICON, placeIcon, TAB_ICON } from "@/lib/placeIcons";
import { cn } from "@/lib/utils";
import { AreaMap, type AreaPin } from "./AreaMap";
import { LineBadges } from "./Line";
import { RoutesSection } from "./RoutesSection";
import { TravelBars } from "./TravelBars";

type AreaResult = { center: { lat: number; lng: number } | null; places: AreaPlace[]; counts: Record<string, number>; hotSource: "naver" | "none" };

export type AreaViewProps = {
  hotspot: { id: string; label: string; district: string; station: string };
  center: { lat: number; lng: number } | null;
  initialTab: AreaTabId;
  travel?: Recommendation["travel"];
  lastTrains?: Recommendation["lastTrains"];
  queryId?: string;
  startMin: number;
  backHref: string;
  startHref: string;
};

function distLabel(m: number): string {
  return m < 1000 ? `역에서 ${Math.round(m / 10) * 10}m` : `역에서 ${(m / 1000).toFixed(1)}km`;
}

/**
 * Area screen (checklist v2 B): icon map + tabs (식사·카페·술·야외·실내활동·문화) + a long list per tab.
 * Map and list share one selection; tapping a pin scrolls the list, tapping a row moves the map.
 */
export function AreaView(props: AreaViewProps) {
  const { hotspot, center, travel } = props;
  const [tab, setTab] = useState<AreaTabId>(props.initialTab);
  const [sub, setSub] = useState<string | null>(null);
  const [cache, setCache] = useState<Record<string, AreaResult | "error">>({});
  const [selected, setSelected] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const key = `${tab}:${sub ?? ""}`;
  const data = cache[key];

  useEffect(() => {
    if (cache[key]) return;
    const p = new URLSearchParams({ hotspotId: hotspot.id, tab, ...(sub ? { sub } : {}) });
    fetch(`/api/area?${p}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: AreaResult) => setCache((c) => ({ ...c, [key]: d })))
      .catch(() => setCache((c) => ({ ...c, [key]: "error" })));
  }, [key, cache, hotspot.id, tab, sub]);

  const places = useMemo(() => (data && data !== "error" ? data.places : []), [data]);
  const pins: AreaPin[] = useMemo(() => places.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, icon: placeIcon(p.tab, p.sub), hot: p.hot })), [places]);
  const tabDef = TAB_BY_ID.get(tab)!;

  const pickFromMap = (id: string) => {
    setSelected(id);
    listRef.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <div className="wide-page min-h-dvh pb-28 lg:grid lg:grid-cols-[minmax(0,1fr)_28rem] lg:gap-6 lg:px-6">
      {/* Map column: sticky on PC, on top on phones. */}
      <div className="lg:sticky lg:top-0 lg:h-dvh lg:py-6">
        <header className="flex items-center gap-2 px-3 pt-3 pb-2 lg:px-0 lg:pt-0">
          <Link href={props.backHref} aria-label="뒤로" className="grid size-10 shrink-0 place-items-center rounded-full active:bg-muted">
            <ArrowLeft className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[22px] leading-tight font-extrabold">{hotspot.label}</h1>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {hotspot.station.endsWith("역") ? hotspot.station : `${hotspot.station}역`} <LineBadges station={hotspot.station} size="xs" max={3} />
              <span>{hotspot.district}</span>
            </p>
          </div>
        </header>
        {travel && (
          <div className="px-5 pb-3 lg:px-0">
            <TravelBars travel={travel} compact />
          </div>
        )}
        {center ? (
          <AreaMap center={center} pins={pins} selectedId={selected} onPick={pickFromMap} className="mx-5 h-[38dvh] overflow-hidden rounded-3xl bg-muted lg:mx-0 lg:h-[calc(100dvh-12rem)]" />
        ) : (
          <div className="mx-5 grid h-40 place-items-center rounded-3xl bg-muted text-sm text-muted-foreground">지도를 불러오지 못했어요</div>
        )}
      </div>

      {/* List column. */}
      <div className="lg:py-6">
        <nav className="sticky top-0 z-10 -mb-px bg-background/95 pt-3 backdrop-blur" aria-label="분류">
          <div className="flex gap-1.5 overflow-x-auto px-5 pb-2 lg:px-0">
            {AREA_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tab === t.id}
                onClick={() => {
                  if (tab === t.id) return;
                  track("area_tab", { tab: t.id, hotspot: hotspot.id });
                  setTab(t.id);
                  setSub(null);
                  setSelected(null);
                }}
                className={cn(
                  "flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[15px] font-semibold",
                  tab === t.id ? "border-foreground bg-foreground text-background" : "border-border bg-card",
                )}
              >
                <span aria-hidden>{TAB_ICON[t.id]}</span>
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 overflow-x-auto px-5 pb-3 lg:px-0">
            {[{ id: null, label: "전체" }, ...tabDef.subs].map((s) => {
              const n = s.id && data && data !== "error" && !sub ? data.counts[s.id] : undefined;
              return (
                <button
                  key={s.id ?? "all"}
                  type="button"
                  aria-pressed={sub === s.id}
                  onClick={() => {
                    setSub(s.id);
                    setSelected(null);
                  }}
                  className={cn(
                    "h-9 shrink-0 rounded-full px-3 text-sm font-medium",
                    sub === s.id ? "bg-signal font-bold text-foreground" : "bg-muted text-foreground/80",
                  )}
                >
                  {s.id && <span className="mr-1" aria-hidden>{placeIcon(tab, s.id)}</span>}
                  {s.label}
                  {n ? <span className="ml-1 text-xs text-muted-foreground">{n}</span> : null}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="px-5 lg:px-0">
          {!data && (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-[4.5rem] animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          )}
          {data === "error" && <p className="rounded-2xl bg-muted p-5 text-center text-[15px]">목록을 못 불러왔어요. 잠깐 뒤에 다시 열어 주세요</p>}
          {data && data !== "error" && !places.length && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[15px]">근처 1km 안에 {sub ? tabDef.subs.find((s) => s.id === sub)?.label : tabDef.label} 장소가 없어요</p>
          )}
          <ul ref={listRef} className="space-y-2">
            {places.map((p) => (
              <li key={p.id} data-id={p.id}>
                <div
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border-2 bg-card p-3.5 transition-colors",
                    selected === p.id ? "border-foreground" : "border-transparent",
                  )}
                >
                  <button type="button" onClick={() => setSelected(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-xl" aria-hidden>
                      {placeIcon(p.tab, p.sub)}
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1">
                        <span className="truncate text-base font-bold">{p.name}</span>
                        {p.hot && <span aria-label="요즘 많이 언급됨">{HOT_ICON}</span>}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {p.category} · {distLabel(p.distM)}
                      </span>
                    </span>
                  </button>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => track("place_click", { tab, hotspot: hotspot.id })}
                    aria-label={`${p.name} 카카오맵에서 보기`}
                    className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
                  >
                    <ExternalLink className="size-4" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
          {data && data !== "error" && places.length > 0 && (
            <p className="pt-3 text-center text-xs text-muted-foreground">
              장소 정보 카카오맵{data.hotSource === "naver" ? ` · ${HOT_ICON} 네이버 블로그 글이 많은 곳` : ""}
            </p>
          )}

          {travel && (
            <div className="mt-8">
              <RoutesSection hotspotId={hotspot.id} station={hotspot.station} travel={travel} lastTrains={props.lastTrains} />
            </div>
          )}
          {!travel && (
            <Link href={props.startHref} className="mt-8 grid h-14 place-items-center rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground">
              친구들 출발역 넣고 몇 분인지 보기
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
