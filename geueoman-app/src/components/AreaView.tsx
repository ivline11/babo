"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink, Footprints, Plus, X } from "lucide-react";
import {
  AREA_TABS,
  buildRoute,
  clockLabel,
  stayMinutes,
  TAB_BY_ID,
  tabForPlanSlot,
  type AreaPlace,
  type AreaTabId,
  type RouteStop,
} from "@/engine/area";
import type { PlacePoint, Query, Recommendation } from "@/engine/types";
import { read, track, write } from "@/lib/client";
import { RECENT_AREAS_KEY, type PickedArea } from "./AreaPicker";
import { HOT_ICON, placeIcon, TAB_ICON } from "@/lib/placeIcons";
import { cn } from "@/lib/utils";
import { AreaMap, type AreaPin } from "./AreaMap";
import { LineBadges } from "./Line";
import { RoutesSection } from "./RoutesSection";
import { createShareLink, ShareSheet, type ShareSheetData } from "./ShareBar";
import { TravelBars } from "./TravelBars";

export type AreaResult = {
  center: { lat: number; lng: number } | null;
  places: AreaPlace[];
  counts: Record<string, number>;
  hotSource: "naver" | "none";
};

export type AreaViewProps = {
  hotspot: { id: string; label: string; district: string; station: string };
  center: { lat: number; lng: number } | null;
  initialTab: AreaTabId;
  /** First tab's list rendered on the server (absent when Kakao was slow; the client then fetches it). */
  initialData?: AreaResult;
  travel?: Recommendation["travel"];
  lastTrains?: Recommendation["lastTrains"];
  queryId?: string;
  startMin: number;
  backHref: string;
  startHref: string;
  vibe: Query["vibe"];
  budget: Query["budget"];
  age?: Query["age"];
  date: string;
  origins: string[];
};

type StoredRoute = { stops: RouteStop[]; seeded: boolean };
const routeKey = (id: string) => `gm_route:${id}`;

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
  const [cache, setCache] = useState<Record<string, AreaResult | "error">>(() => (props.initialData ? { [`${props.initialTab}:`]: props.initialData } : {}));
  // "최근 본 동네" on the main screen.
  useEffect(() => {
    const prev = read<PickedArea[]>(RECENT_AREAS_KEY, []).filter((a) => a.id !== hotspot.id);
    write(RECENT_AREAS_KEY, [{ id: hotspot.id, label: hotspot.label }, ...prev].slice(0, 8));
  }, [hotspot.id, hotspot.label]);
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
  // ---- route (checklist C): kept on this device per area; a new one starts from the suggested course.
  const [route, setRoute] = useState<RouteStop[]>([]);
  const [seeded, setSeeded] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [sheet, setSheet] = useState<ShareSheetData | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const saved = read<StoredRoute | null>(routeKey(hotspot.id), null);
    if (saved) {
      setRoute(saved.stops);
      setSeeded(saved.seeded);
      return;
    }
    const p = new URLSearchParams({
      hotspotId: hotspot.id,
      vibe: props.vibe,
      budget: String(props.budget),
      date: props.date,
      ...(props.age ? { age: props.age } : {}),
    });
    fetch(`/api/plan?${p}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { stops: { label: string; place: PlacePoint | null }[] }) => {
        const stops: RouteStop[] = d.stops
          .filter((x) => x.place)
          .map((x) => ({
            id: x.place!.id,
            name: x.place!.name,
            lat: x.place!.lat,
            lng: x.place!.lng,
            url: x.place!.url,
            tab: tabForPlanSlot(x.label),
            sub: null,
          }));
        setRoute(stops);
        setSeeded(stops.length > 0);
      })
      .catch(() => {});
  }, [hotspot.id, props.vibe, props.budget, props.age, props.date]);
  const saveRoute = (stops: RouteStop[]) => {
    setRoute(stops);
    setSeeded(false);
    write(routeKey(hotspot.id), { stops, seeded: false } satisfies StoredRoute);
  };
  const inRoute = useMemo(() => new Set(route.map((r) => r.id)), [route]);
  const toggle = (p: AreaPlace) => {
    if (inRoute.has(p.id)) return saveRoute(route.filter((r) => r.id !== p.id));
    if (route.length >= 8) return setToast("동선은 8곳까지 담을 수 있어요");
    track("route_add", { tab: p.tab, hotspot: hotspot.id });
    saveRoute([
      ...route,
      { id: p.id, name: p.name, lat: p.lat, lng: p.lng, url: p.url, tab: p.tab, sub: p.sub },
    ]);
  };
  const timed = useMemo(
    () => buildRoute(route, props.startMin, center ?? undefined),
    [route, props.startMin, center],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const shareRoute = async () => {
    if (!props.queryId || !timed.length || busy) return;
    setBusy(true);
    const out = await createShareLink({
      queryId: props.queryId,
      ids: [hotspot.id],
      viaDart: false,
      route: timed.map((t) => ({
        label: TAB_BY_ID.get(t.tab)!.label,
        name: t.name,
        lat: t.lat,
        lng: t.lng,
        url: t.url,
        at: clockLabel(t.start),
        walkMin: t.walkMin,
      })),
    });
    setBusy(false);
    if ("error" in out) return setToast(out.error);
    track("route_share", { n: timed.length, hotspot: hotspot.id });
    setSheet({
      url: out.url,
      title: `${hotspot.label} 이렇게 놀자`,
      description: timed.map((t) => `${clockLabel(t.start)} ${t.name}`).join(" → "),
      origins: props.origins,
      vibe: props.vibe,
    });
  };

  const pins: AreaPin[] = useMemo(() => {
    const list = places.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      icon: placeIcon(p.tab, p.sub),
      hot: p.hot,
      inRoute: inRoute.has(p.id),
    }));
    const listed = new Set(places.map((p) => p.id));
    // Route stops from other tabs stay on the map.
    const extra = route
      .filter((r) => !listed.has(r.id))
      .map((r) => ({
        id: r.id,
        lat: r.lat,
        lng: r.lng,
        icon: placeIcon(r.tab, r.sub),
        inRoute: true,
      }));
    return [...list, ...extra];
  }, [places, route, inRoute]);
  const tabDef = TAB_BY_ID.get(tab)!;

  const pickFromMap = (id: string) => {
    setSelected(id);
    listRef.current
      ?.querySelector(`[data-id="${id}"]`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <div className="wide-page min-h-dvh pb-32 lg:grid lg:grid-cols-[minmax(0,1fr)_28rem] lg:gap-6 lg:px-6">
      {/* Map column: sticky on PC, on top on phones. */}
      <div className="lg:sticky lg:top-0 lg:h-dvh lg:py-6">
        <header className="flex items-center gap-2 px-3 pt-3 pb-2 lg:px-0 lg:pt-0">
          <Link
            href={props.backHref}
            aria-label="뒤로"
            className="grid size-10 shrink-0 place-items-center rounded-full active:bg-muted"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[22px] leading-tight font-extrabold">{hotspot.label}</h1>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {hotspot.station.endsWith("역") ? hotspot.station : `${hotspot.station}역`}{" "}
              <LineBadges station={hotspot.station} size="xs" max={3} />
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
          <AreaMap
            center={center}
            pins={pins}
            selectedId={selected}
            onPick={pickFromMap}
            className="mx-5 h-[38dvh] overflow-hidden rounded-3xl bg-muted lg:mx-0 lg:h-[calc(100dvh-12rem)]"
          />
        ) : (
          <div className="mx-5 grid h-40 place-items-center rounded-3xl bg-muted text-sm text-muted-foreground">
            지도를 불러오지 못했어요
          </div>
        )}
      </div>

      {/* List column. */}
      <div className="lg:py-6">
        <nav
          className="sticky top-0 z-10 -mb-px bg-background/95 pt-3 backdrop-blur"
          aria-label="분류"
        >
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
                  tab === t.id
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card",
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
                    sub === s.id
                      ? "bg-signal font-bold text-foreground"
                      : "bg-muted text-foreground/80",
                  )}
                >
                  {s.id && (
                    <span className="mr-1" aria-hidden>
                      {placeIcon(tab, s.id)}
                    </span>
                  )}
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
          {data === "error" && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[15px]">
              목록을 못 불러왔어요. 잠깐 뒤에 다시 열어 주세요
            </p>
          )}
          {data && data !== "error" && !places.length && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[15px]">
              근처 1km 안에 {sub ? tabDef.subs.find((s) => s.id === sub)?.label : tabDef.label}{" "}
              장소가 없어요
            </p>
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
                  <button
                    type="button"
                    onClick={() => setSelected(p.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-xl"
                      aria-hidden
                    >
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
                  <button
                    type="button"
                    onClick={() => toggle(p)}
                    aria-pressed={inRoute.has(p.id)}
                    aria-label={
                      inRoute.has(p.id) ? `${p.name} 동선에서 빼기` : `${p.name} 동선에 담기`
                    }
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-full border-2",
                      inRoute.has(p.id) ? "border-foreground bg-signal" : "border-border",
                    )}
                  >
                    {inRoute.has(p.id) ? (
                      <Check className="size-4" strokeWidth={3} />
                    ) : (
                      <Plus className="size-4" />
                    )}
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
              장소 정보 카카오맵
              {data.hotSource === "naver" ? ` · ${HOT_ICON} 네이버 블로그 글이 많은 곳` : ""}
            </p>
          )}

          {travel && (
            <div className="mt-8">
              <RoutesSection
                hotspotId={hotspot.id}
                station={hotspot.station}
                travel={travel}
                lastTrains={props.lastTrains}
              />
            </div>
          )}
          {!travel && (
            <Link
              href={props.startHref}
              className="mt-8 grid h-14 place-items-center rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground"
            >
              각자 출발역 넣고 몇 분 걸리는지 보기
            </Link>
          )}
        </div>
      </div>

      {/* Route bar (checklist C1). */}
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto grid w-full max-w-md grid-cols-[1fr_auto] gap-2 bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] lg:max-w-xl">
        <button
          type="button"
          onClick={() => setRouteOpen(true)}
          className="flex h-14 items-center justify-between rounded-2xl bg-foreground px-5 text-background"
        >
          <span className="text-[17px] font-bold">내 동선 {route.length}곳</span>
          <span className="truncate pl-3 text-sm opacity-80">
            {timed[0] ? `${clockLabel(timed[0].start)} 시작` : "+ 로 담아요"}
          </span>
        </button>
        {props.queryId && (
          <button
            type="button"
            disabled={!route.length || busy}
            onClick={shareRoute}
            className="h-14 rounded-2xl bg-primary px-5 text-[17px] font-bold text-primary-foreground disabled:opacity-40"
          >
            {busy ? "만드는 중…" : "공유"}
          </button>
        )}
      </div>

      {routeOpen && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="내 동선">
          <button
            type="button"
            aria-label="닫기"
            className="absolute inset-0 bg-black/40"
            onClick={() => setRouteOpen(false)}
          />
          <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-background px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:max-w-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold">내 동선</h2>
                <p className="text-sm text-muted-foreground">
                  {clockLabel(props.startMin)}부터 · 먹고 → 카페 → 놀고 → 술 순서, 가까운 곳끼리
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRouteOpen(false)}
                aria-label="닫기"
                className="grid size-10 place-items-center rounded-full bg-muted"
              >
                <X className="size-5" />
              </button>
            </div>
            {seeded && route.length > 0 && (
              <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-sm">
                추천 코스를 먼저 담아 뒀어요. 빼거나 목록에서 더 담아 보세요
              </p>
            )}
            {!route.length && (
              <p className="mt-6 rounded-2xl bg-muted p-5 text-center text-[15px]">
                목록에서 + 를 눌러 가고 싶은 곳을 담아 보세요
              </p>
            )}
            <ol className="mt-4 space-y-1">
              {timed.map((t, i) => (
                <li key={t.id}>
                  {i > 0 && t.walkMin > 0 && (
                    <p className="flex items-center gap-1 py-1 pl-[4.25rem] text-sm text-muted-foreground">
                      <Footprints className="size-3.5" /> 걸어서 {t.walkMin}분
                    </p>
                  )}
                  <div className="flex items-center gap-3 rounded-2xl bg-card p-3">
                    <span className="w-14 shrink-0 text-sm font-bold tabular-nums">
                      {clockLabel(t.start).replace(/^오[전후] /, "")}
                    </span>
                    <span
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-lg"
                      aria-hidden
                    >
                      {placeIcon(t.tab, t.sub)}
                    </span>
                    <a href={t.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{t.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {TAB_BY_ID.get(t.tab)!.label} · 약 {stayMinutes(t)}분
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => saveRoute(route.filter((r) => r.id !== t.id))}
                      aria-label={`${t.name} 빼기`}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            {timed.length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                끝나는 시간 {clockLabel(timed[timed.length - 1].end)} · 머무는 시간은 대략이에요.
                영업시간은 카카오맵에서 확인해 주세요
              </p>
            )}
            {props.queryId ? (
              <button
                type="button"
                disabled={!route.length || busy}
                onClick={shareRoute}
                className="mt-4 h-14 w-full rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground disabled:opacity-40"
              >
                {busy ? "만드는 중…" : "이 동선 공유하기"}
              </button>
            ) : (
              <Link
                href={props.startHref}
                className="mt-4 grid h-14 place-items-center rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground"
              >
                친구들 출발역 넣고 공유하기
              </Link>
            )}
          </div>
        </div>
      )}
      {sheet && <ShareSheet data={sheet} onClose={() => setSheet(null)} onToast={setToast} />}
      {toast && (
        <div
          role="status"
          className="animate-pop-in fixed inset-x-0 bottom-28 z-50 mx-auto w-fit rounded-full bg-foreground px-4 py-2.5 text-sm font-semibold text-background"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
