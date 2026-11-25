"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink, Plus, RotateCw } from "lucide-react";
import {
  AREA_TABS,
  distanceM,
  routeLegs,
  suggestOrder,
  TAB_BY_ID,
  type AreaPlace,
  type AreaTabId,
  type RouteStop,
  type SuggestedRoute,
} from "@/engine/area";
import type { Query, Recommendation } from "@/engine/types";
import { read, track, write } from "@/lib/client";
import { addList, loadBook, saveBook, type RouteBook } from "@/lib/routeStore";
import { placeIconRef, specialIconRef, TAB_COLOR } from "@/lib/placeIcons";
import { cn } from "@/lib/utils";
import { RECENT_AREAS_KEY, type PickedArea } from "./AreaPicker";
import { AreaMap, type AreaPin } from "./AreaMap";
import { LineBadges } from "./Line";
import { PlaceIcon } from "./PlaceIcon";
import { RouteSheet } from "./RouteSheet";
import { RoutesSection } from "./RoutesSection";
import { createShareLink, ShareSheet, type ShareSheetData } from "./ShareBar";
import { TravelBars } from "./TravelBars";
import { stopIconRef, stopLabel } from "./routeIcons";

export type AreaResult = {
  center: { lat: number; lng: number } | null;
  places: AreaPlace[];
  counts: Record<string, number>;
  hotSource: "naver" | "none";
};

export type AreaViewProps = {
  hotspot: {
    id: string;
    label: string;
    district: string;
    station: string;
    /** Set for a 번화가 far from the subway. */ stationNote?: string;
  };
  center: { lat: number; lng: number } | null;
  /** The area's 번화가 centre: where the map opens (checklist V3-1). */
  view?: { lat: number; lng: number } | null;
  /** Tab to open for "이 근처 더 보기" when none is open yet (from the chosen vibe). */
  initialTab: AreaTabId;
  travel?: Recommendation["travel"];
  lastTrains?: Recommendation["lastTrains"];
  queryId?: string;
  backHref: string;
  startHref: string;
  vibe: Query["vibe"];
  budget: Query["budget"];
  age?: Query["age"];
  date: string;
  origins: string[];
};

/** Where the list is searched around: the station, the map centre, or a stop the user picked ("이 근처 더 보기"). */
type Around = { lat: number; lng: number; name?: string };
type Toast = { text: string; undo?: () => void };

function distLabel(m: number, from: string): string {
  return m < 1000 ? `${from} ${Math.round(m / 10) * 10}m` : `${from} ${(m / 1000).toFixed(1)}km`;
}

/**
 * Area screen (checklist v2 B/E/F): icon map + tabs (식사·카페·술·쇼핑·놀거리·체험·야외·문화) + a long list per tab,
 * and the group's own route (drag to reorder, nearby search around any stop).
 */
export function AreaView(props: AreaViewProps) {
  const { hotspot, center, travel } = props;
  // Nothing is loaded until the group picks what to look at (empty map first, checklist F0).
  const [tab, setTab] = useState<AreaTabId | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [hotOnly, setHotOnly] = useState(false);
  // Keys: "tab:chip:around". A tab loads every chip at once (E4); a chip then filters that list instantly and
  // fetches its own fuller list in the background.
  const [cache, setCache] = useState<Record<string, AreaResult | "error">>({});
  const [around, setAround] = useState<Around | null>(null);
  /** Search radius from the 번화가 centre. Fixed: Kakao returns ≤ 45 places per query anyway, so a picker only
   * multiplied calls without showing more (self-review #5). */
  const radius = 2000;
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listTopRef = useRef<HTMLDivElement>(null);

  // "최근 본 동네" on the main screen.
  useEffect(() => {
    const prev = read<PickedArea[]>(RECENT_AREAS_KEY, []).filter((a) => a.id !== hotspot.id);
    write(RECENT_AREAS_KEY, [{ id: hotspot.id, label: hotspot.label }, ...prev].slice(0, 8));
  }, [hotspot.id, hotspot.label]);

  const aKey = (around ? `${around.lat},${around.lng}` : "") + `@${radius}`;
  const tabKey = tab ? `${tab}::${aKey}` : null;
  const subKey = tab && sub ? `${tab}:${sub}:${aKey}` : null;
  const data = tabKey ? cache[tabKey] : undefined;
  const subData = subKey ? cache[subKey] : undefined;

  const inflight = useRef(new Set<string>());
  useEffect(() => {
    const want = [...(tabKey ? [tabKey] : []), ...(subKey ? [subKey] : [])].filter(
      (k) => !cache[k] && !inflight.current.has(k),
    );
    for (const k of want) {
      inflight.current.add(k);
      const [t, sb] = k.split(":");
      const p = new URLSearchParams({
        hotspotId: hotspot.id,
        tab: t,
        ...(sb ? { sub: sb } : {}),
        ...(around ? { lat: String(around.lat), lng: String(around.lng) } : {}),
        r: String(radius),
      });
      fetch(`/api/area?${p}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: AreaResult) => setCache((c) => ({ ...c, [k]: d })))
        .catch(() => setCache((c) => ({ ...c, [k]: "error" })))
        .finally(() => inflight.current.delete(k));
    }
  }, [tabKey, subKey, cache, hotspot.id, around]);

  const ready = (d: AreaResult | "error" | undefined): d is AreaResult => !!d && d !== "error";
  const places = useMemo(() => {
    if (!ready(data)) return [];
    // The chip's own fuller list once it arrives; until then, filter what the tab already has.
    const base = !sub
      ? data.places
      : ready(subData)
        ? subData.places
        : data.places.filter((p) => p.sub === sub);
    return hotOnly ? base.filter((p) => p.hot) : base;
  }, [data, subData, sub, hotOnly]);
  const fromLabel = around?.name
    ? `${around.name}에서`
    : around
      ? "지도 중심에서"
      : hotspot.id.startsWith("hub-")
        ? "중심에서"
        : "역에서";

  // ---- routes: several named lists per area on this device ("1안", "비 오면" …), one current; start empty.
  const [book, setBook] = useState<RouteBook | null>(null);
  const current = book?.lists.find((l) => l.id === book.current) ?? book?.lists[0];
  const route = useMemo(() => current?.stops ?? [], [current]);
  const [suggested, setSuggested] = useState<SuggestedRoute[] | null>(null);
  /** Routes built around what the group already picked (checklist v2 G). */
  const [around2, setAround2] = useState<{ key: string; routes: SuggestedRoute[] } | null>(null);
  const suggestRef = useRef<HTMLElement>(null);
  const [routeOpen, setRouteOpen] = useState(false);
  const [sheet, setSheet] = useState<ShareSheetData | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBook(loadBook(hotspot.id));
  }, [hotspot.id]);
  const commitBook = (b: RouteBook) => {
    setBook(b);
    saveBook(hotspot.id, b);
  };
  // Ready-made routes load when asked for (self-review #6: the screen starts empty, nothing searched up front).
  const [wantSuggested, setWantSuggested] = useState(false);
  useEffect(() => {
    if (!wantSuggested) return;
    const p = new URLSearchParams({
      hotspotId: hotspot.id,
      vibe: props.vibe,
      budget: String(props.budget),
      date: props.date,
      ...(props.age ? { age: props.age } : {}),
    });
    fetch(`/api/area/routes?${p}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setSuggested)
      .catch(() => setSuggested([]));
  }, [wantSuggested, hotspot.id, props.vibe, props.budget, props.age, props.date]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 4000 : 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const saveRoute = (stops: RouteStop[]) => {
    if (!book || !current) return;
    commitBook({
      ...book,
      lists: book.lists.map((l) => (l.id === current.id ? { ...l, stops } : l)),
    });
  };
  const listOps = {
    switchTo: (id: string) => {
      if (book) commitBook({ ...book, current: id });
    },
    add: () => {
      if (book) commitBook(addList(book));
    },
    rename: (id: string, name: string) =>
      book &&
      commitBook({
        ...book,
        lists: book.lists.map((l) => (l.id === id ? { ...l, name: name.slice(0, 12) } : l)),
      }),
    remove: (id: string) => {
      if (!book) return;
      const lists = book.lists.filter((l) => l.id !== id);
      if (!lists.length) return commitBook(addList({ lists: [], current: "" }));
      const before = book;
      commitBook({ lists, current: book.current === id ? lists[0].id : book.current });
      setToast({ text: "지웠어요", undo: () => commitBook(before) });
    },
  };
  const inRoute = useMemo(() => new Set(route.map((r) => r.id)), [route]);
  const legs = useMemo(() => routeLegs(route, center ?? undefined), [route, center]);
  const removeStop = (s: RouteStop) => {
    const before = route;
    saveRoute(route.filter((r) => r.id !== s.id));
    setToast({ text: "뺐어요", undo: () => saveRoute(before) });
  };
  const toggle = (p: AreaPlace) => {
    if (inRoute.has(p.id)) return removeStop(route.find((r) => r.id === p.id)!);
    if (route.length >= 8) return setToast({ text: "8곳까지만 담을 수 있어요" });
    track("route_add", { tab: p.tab, hotspot: hotspot.id });
    saveRoute([
      ...route,
      { id: p.id, name: p.name, lat: p.lat, lng: p.lng, url: p.url, tab: p.tab, sub: p.sub },
    ]);
  };
  // Rebuild "고른 곳 기준 추천" whenever the anchors change: the stops pinned 📌 (self-review #7), or, until
  // something is pinned, the first three.
  const anchors = useMemo(() => {
    const pinned = route.filter((r) => r.pinned);
    return (pinned.length ? pinned : route).slice(0, 3);
  }, [route]);
  const anchorKey = anchors.map((r) => r.id).join(",");
  useEffect(() => {
    if (!anchorKey) return setAround2(null);
    const t = setTimeout(() => {
      fetch("/api/area/around", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hotspotId: hotspot.id, vibe: props.vibe, anchors }),
      })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((routes: SuggestedRoute[]) => setAround2({ key: anchorKey, routes }))
        .catch(() => setAround2({ key: anchorKey, routes: [] }));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorKey, hotspot.id, props.vibe]);
  const anchorIds = useMemo(() => new Set(anchorKey ? anchorKey.split(",") : []), [anchorKey]);
  const cards = route.length ? (around2?.key === anchorKey ? around2.routes : null) : suggested;

  const takeSuggested = (r: SuggestedRoute) => {
    const before = route;
    track("route_add", { tab: r.kind, hotspot: hotspot.id, suggested: true });
    saveRoute(r.stops);
    setToast({
      text: "담았어요",
      undo: before.length ? () => saveRoute(before) : undefined,
    });
  };
  /** "이 근처 더 보기": search around a stop the group wants to keep, to fill the rest of the route near it. */
  const nearby = (s: RouteStop) => {
    setRouteOpen(false);
    setAround({
      lat: Math.round(s.lat * 1000) / 1000,
      lng: Math.round(s.lng * 1000) / 1000,
      name: s.name,
    });
    setSelected(null);
    // Nothing open yet → start with what the group wanted to do.
    if (!tab) setTab(props.initialTab);
    track("area_tab", { tab: tab ?? props.initialTab, hotspot: hotspot.id, nearby: true });
    requestAnimationFrame(() =>
      listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  const shareRoute = async () => {
    if (!legs.length || busy) return;
    setBusy(true);
    const out = await createShareLink({
      ...(props.queryId ? { queryId: props.queryId } : {}),
      ids: [hotspot.id],
      viaDart: false,
      route: legs.map((l) => ({
        label: stopLabel(l),
        name: l.name,
        lat: l.lat,
        lng: l.lng,
        url: l.url,
        walkMin: l.walkMin,
      })),
    });
    setBusy(false);
    if ("error" in out) return setToast({ text: out.error });
    track("route_share", { n: legs.length, hotspot: hotspot.id });
    setSheet({
      url: out.url,
      title: `${hotspot.label} 이렇게 놀자`,
      description: legs.map((l) => l.name).join(" → "),
      origins: props.origins,
      vibe: props.vibe,
    });
  };

  const pins: AreaPin[] = useMemo(() => {
    const list = places.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      icon: placeIconRef(p.tab, p.sub),
      color: TAB_COLOR[p.tab],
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
        icon: stopIconRef(r),
        color: TAB_COLOR[r.tab],
        inRoute: true,
      }));
    return [...list, ...extra];
  }, [places, route, inRoute]);
  const tabDef = tab ? TAB_BY_ID.get(tab)! : null;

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
              {hotspot.stationNote ? (
                <span>{hotspot.stationNote}</span>
              ) : (
                <>
                  {hotspot.station.endsWith("역") ? hotspot.station : `${hotspot.station}역`}{" "}
                  <LineBadges station={hotspot.station} size="xs" max={3} />
                </>
              )}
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
          <div className="relative mx-5 lg:mx-0">
            <AreaMap
              center={center}
              view={props.view}
              focus={around}
              pins={pins}
              selectedId={selected}
              onPick={pickFromMap}
              onMoved={setMapCenter}
              className="h-[38dvh] overflow-hidden rounded-3xl bg-muted lg:h-[calc(100dvh-12rem)]"
            />
            {mapCenter && distanceM(mapCenter, around ?? props.view ?? center) > 300 ? (
              <button
                type="button"
                onClick={() => {
                  // Rounded so nearby re-searches share the server cache.
                  setAround({
                    lat: Math.round(mapCenter.lat * 1000) / 1000,
                    lng: Math.round(mapCenter.lng * 1000) / 1000,
                  });
                  setSelected(null);
                  track("area_tab", { tab, hotspot: hotspot.id, research: true });
                }}
                className="absolute top-3 left-1/2 z-10 flex h-10 -translate-x-1/2 items-center gap-1.5 rounded-full bg-background px-4 text-sm font-bold whitespace-nowrap shadow-lg"
              >
                <RotateCw className="size-4" /> 이 지역에서 다시 검색
              </button>
            ) : around ? (
              <button
                type="button"
                onClick={() => {
                  setAround(null);
                  setSelected(null);
                }}
                className="absolute top-3 left-1/2 z-10 flex h-10 -translate-x-1/2 items-center gap-1.5 rounded-full bg-background px-4 text-sm font-bold whitespace-nowrap shadow-lg"
              >
                {around.name ? `${around.name} 근처 · ` : ""}역 기준으로
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mx-5 grid h-40 place-items-center rounded-3xl bg-muted text-sm text-muted-foreground">
            지도를 불러오지 못했어요
          </div>
        )}
      </div>

      {/* List column. */}
      <div className="lg:py-6">
        {!route.length && !wantSuggested && (
          <div className="px-5 pt-4 lg:px-0">
            <button
              type="button"
              onClick={() => setWantSuggested(true)}
              className="flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-card text-[15px] font-bold"
            >
              ✨ 추천 동선 보기
            </button>
          </div>
        )}
        {((route.length > 0 && (route.length < 3 || !cards || cards.length > 0)) ||
          (!route.length && cards && cards.length > 0)) && (
          <section ref={suggestRef} aria-labelledby="suggested-h" className="scroll-mt-2 pt-4">
            <h2 id="suggested-h" className="px-5 text-lg font-extrabold lg:px-0">
              {route.length ? "고른 곳 기준 추천" : "추천 동선"}
            </h2>
            {route.length > 0 && (
              <p className="px-5 text-sm text-muted-foreground lg:px-0">
                📌 {anchors.map((r) => r.name).join(", ")} 기준으로 근처에서 채웠어요
              </p>
            )}
            {route.length > 0 && !cards && (
              <div className="mt-2 flex gap-2.5 px-5 lg:px-0" aria-busy="true">
                {[0, 1].map((i) => (
                  <div key={i} className="h-40 w-64 shrink-0 animate-pulse rounded-2xl bg-muted" />
                ))}
              </div>
            )}
            {cards && route.length > 0 && route.length < 3 && !cards.length && (
              <p className="mx-5 mt-2 rounded-2xl bg-muted p-4 text-sm lg:mx-0">
                근처에 더 없어요. 직접 골라주세요
              </p>
            )}
            <div className="mt-2 flex gap-2.5 overflow-x-auto px-5 pb-1 lg:px-0">
              {(cards ?? []).map((r) => (
                <div key={r.kind} className="w-64 shrink-0 rounded-2xl bg-card p-4">
                  <p className="flex items-center gap-1 text-[15px] font-bold">
                    {(r.kind === "hot" || r.kind === "event") && (
                      <PlaceIcon
                        icon={specialIconRef(r.kind === "hot" ? "hot" : "event")}
                        size={18}
                      />
                    )}
                    {r.title}
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-xl" aria-hidden>
                    {r.stops.map((x, i) => (
                      <span key={x.id} className="flex items-center gap-1.5">
                        {i > 0 && <span className="text-sm text-muted-foreground">→</span>}
                        <span className="relative">
                          <PlaceIcon icon={stopIconRef(x)} size={26} />
                          {anchorIds.has(x.id) && (
                            <span className="absolute -top-2 -right-2 text-xs">📌</span>
                          )}
                        </span>
                      </span>
                    ))}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {r.stops.map((x) => x.name).join(" · ")}
                  </p>
                  <button
                    type="button"
                    onClick={() => takeSuggested(r)}
                    className="mt-3 h-10 w-full rounded-xl bg-foreground text-sm font-bold text-background"
                  >
                    {route.length ? "이걸로" : "담기"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <div ref={listTopRef} className="scroll-mt-2" />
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
                  setSub(null);
                  setSelected(null);
                  // Tap the open tab again to clear the map.
                  if (tab === t.id) return setTab(null);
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
                <PlaceIcon icon={placeIconRef(t.id, null)} size={20} />
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 overflow-x-auto px-5 pb-3 lg:px-0">
            {ready(data) && data.hotSource === "naver" && (
              <button
                type="button"
                aria-pressed={hotOnly}
                onClick={() => setHotOnly((v) => !v)}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-bold",
                  hotOnly ? "bg-foreground text-background" : "bg-muted text-foreground/80",
                )}
              >
                <PlaceIcon icon={specialIconRef("hot")} size={16} /> 핫플만
              </button>
            )}
            {tabDef?.subs.map((s) => {
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={sub === s.id}
                  onClick={() => {
                    // Tap again to see the whole tab.
                    setSub(sub === s.id ? null : s.id);
                    setSelected(null);
                  }}
                  className={cn(
                    "flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium",
                    sub === s.id
                      ? "bg-signal font-bold text-foreground"
                      : "bg-muted text-foreground/80",
                  )}
                >
                  <PlaceIcon icon={placeIconRef(tabDef!.id, s.id)} size={18} />
                  {s.label}
                </button>
              );
            })}
          </div>
          {around?.name && (
            <p className="px-5 pb-2 text-sm font-semibold lg:px-0">📍 {around.name} 근처</p>
          )}
        </nav>

        <div className="px-5 lg:px-0">
          {!tab && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[15px]">
              👆 뭐 할지 골라보세요
            </p>
          )}
          {tab && !data && (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-[4.5rem] animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          )}
          {data === "error" && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[15px]">
              못 불러왔어요. 다시 눌러주세요
            </p>
          )}
          {ready(data) && !places.length && (!sub || ready(subData) || subData === "error") && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[15px]">
              {hotOnly
                ? "여긴 핫플이 없어요"
                : `${radius / 1000}km 안에 ${sub ? tabDef?.subs.find((s) => s.id === sub)?.label : tabDef?.label} 없어요`}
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
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-xl">
                      <PlaceIcon icon={placeIconRef(p.tab, p.sub)} size={28} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1">
                        <span className="truncate text-base font-bold">{p.name}</span>
                        {p.hot && (
                          <span aria-label="요즘 많이 언급됨">
                            <PlaceIcon icon={specialIconRef("hot")} size={16} />
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {p.category} · {distLabel(p.distM, fromLabel)}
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
          {ready(data) && places.length > 0 && (
            <p className="pt-3 text-center text-xs text-muted-foreground">
              정보 카카오맵
              {data.hotSource === "naver" ? " · 🔥 블로그 언급 많음" : ""}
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
          {!travel && !hotspot.stationNote && (
            <Link
              href={props.startHref}
              className="mt-8 grid h-14 place-items-center rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground"
            >
              출발역 넣고 이동시간 보기
            </Link>
          )}
        </div>
      </div>

      {/* Route bar: the stops as icons in the group's order. */}
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto grid w-full max-w-md grid-cols-[1fr_auto] gap-2 bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] lg:max-w-xl">
        <button
          type="button"
          onClick={() => setRouteOpen(true)}
          className="flex h-14 items-center justify-between rounded-2xl bg-foreground px-4 text-background"
        >
          {legs.length ? (
            <>
              <span
                className="flex min-w-0 items-center gap-1 overflow-hidden"
                aria-label={`내 동선 ${legs.length}곳`}
              >
                {legs.map((l) => (
                  <span
                    key={l.id}
                    className="animate-pop-in grid size-9 shrink-0 place-items-center rounded-full bg-background text-lg"
                  >
                    <PlaceIcon icon={stopIconRef(l)} size={24} />
                  </span>
                ))}
              </span>
              <span className="shrink-0 pl-3 text-sm font-semibold">편집</span>
            </>
          ) : (
            <>
              <span className="text-[17px] font-bold">
                {current && book && book.lists.length > 1 ? current.name : "내 동선"}
              </span>
              <span className="truncate pl-3 text-sm opacity-80">＋ 눌러서 담기</span>
            </>
          )}
        </button>
        {route.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={shareRoute}
            className="h-14 rounded-2xl bg-primary px-5 text-[17px] font-bold text-primary-foreground disabled:opacity-40"
          >
            {busy ? "만드는 중…" : "공유"}
          </button>
        )}
      </div>

      {routeOpen && (
        <RouteSheet
          lists={book?.lists ?? []}
          currentId={current?.id ?? ""}
          listOps={listOps}
          legs={legs}
          lastTrains={props.lastTrains}
          busy={busy}
          onReorder={saveRoute}
          onRemove={removeStop}
          onClear={() => {
            const before = route;
            saveRoute([]);
            setToast({ text: "비웠어요", undo: () => saveRoute(before) });
          }}
          onSuggestOrder={() => saveRoute(suggestOrder(route, center ?? undefined))}
          onNearby={nearby}
          onPin={(st) =>
            saveRoute(route.map((r) => (r.id === st.id ? { ...r, pinned: !r.pinned } : r)))
          }
          onPlanAround={() => {
            setRouteOpen(false);
            requestAnimationFrame(() =>
              suggestRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
            );
          }}
          onShare={shareRoute}
          onClose={() => setRouteOpen(false)}
        />
      )}
      {sheet && (
        <ShareSheet
          data={sheet}
          onClose={() => setSheet(null)}
          onToast={(text) => setToast({ text })}
        />
      )}
      {toast && (
        <div
          role="status"
          className="animate-pop-in fixed inset-x-0 bottom-28 z-50 mx-auto flex w-fit items-center gap-3 rounded-full bg-foreground py-2.5 pr-2.5 pl-4 text-sm font-semibold text-background"
        >
          {toast.text}
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo!();
                setToast(null);
              }}
              className="rounded-full bg-background/20 px-3 py-1 font-bold"
            >
              되돌리기
            </button>
          )}
        </div>
      )}
    </div>
  );
}
