"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCw, Search } from "lucide-react";
import {
  distanceM,
  routeLegs,
  suggestOrder,
  MAP_ONLY_TABS,
  TAB_BY_ID,
  type AreaPlace,
  type AreaTabId,
  type RouteStop,
} from "@/engine/area";
import type { ContentRoute } from "@/engine/contentRoutes";
import type { Query, Recommendation } from "@/engine/types";
import { read, track, write } from "@/lib/client";
import { addList, loadBook, saveBook, type RouteBook } from "@/lib/routeStore";
import { placeIconRef, TAB_COLOR } from "@/lib/placeIcons";
import { PlaceIcon } from "./PlaceIcon";
import { useSaved } from "@/lib/saved";
import { Heart, Navigation } from "lucide-react";
import { Directions } from "./Directions";
import { RECENT_AREAS_KEY, type PickedArea } from "./AreaPicker";
import { AreaMap, type AreaPin } from "./AreaMap";
import { LineBadges } from "./Line";
import { RouteSheet } from "./RouteSheet";
import { AreaSuggestions } from "./AreaSuggestions";
import { AreaTabs } from "./AreaTabs";
import { AreaPlaceRow } from "./AreaPlaceRow";
import { RouteBar } from "./RouteBar";
import { RoutesSection } from "./RoutesSection";
import { createShareLink, ShareSheet, type ShareSheetData } from "./ShareBar";
import { TravelBars } from "./TravelBars";
import { stopIconRef, stopLabel } from "./routeIcons";

export type AreaResult = {
  center: { lat: number; lng: number } | null;
  places: AreaPlace[];
  counts: Record<string, number>;
  hotSource: "naver" | "none";
  partial?: boolean;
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
  /** 누구랑: orders the route rows (연인 → 문화·체험·쇼핑 first, 가족 → no drink rows). */
  companion?: Query["companion"];
  /** Detail chips from the main screen ("indoor.escape"): their routes come first (V6-2). */
  picks: string[];
  when: Query["when"];
  at?: string;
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
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  /**
   * Load one "tab:chip:around" list. A list sent before its 🔥 marks were ready (`partial`) is asked for again
   * 2 s later, quietly; `prefetch` warms chips nobody has tapped yet.
   */
  const load = useCallback(
    (k: string, again = false) => {
      if (!again && (cacheRef.current[k] || inflight.current.has(k))) return;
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
        .then((d: AreaResult) => {
          setCache((c) => ({ ...c, [k]: d }));
          if (d.partial && !again) setTimeout(() => load(k, true), 2000);
        })
        .catch(() => {
          if (!again) setCache((c) => ({ ...c, [k]: "error" }));
        })
        .finally(() => inflight.current.delete(k));
    },
    [hotspot.id, around],
  );
  useEffect(() => {
    if (tabKey) load(tabKey);
    if (subKey) load(subKey);
  }, [tabKey, subKey, load]);
  // Before any tap: warm the tab that matches the chosen vibe (and its first chips) so the first tap is instant.
  useEffect(() => {
    const t = setTimeout(() => {
      load(`${props.initialTab}::${aKey}`);
      TAB_BY_ID.get(props.initialTab)!
        .subs.slice(0, 4)
        .forEach((s, i) =>
          setTimeout(() => load(`${props.initialTab}:${s.id}:${aKey}`), 300 + i * 250),
        );
    }, 600);
    return () => clearTimeout(t);
  }, [props.initialTab, aKey, load]);
  // Once a tab's list is in, warm its first chips in the background so the first chip tap is instant.
  const tabReady = !!(tabKey && cache[tabKey] && cache[tabKey] !== "error");
  useEffect(() => {
    if (!tab || !tabReady) return;
    const subs = TAB_BY_ID.get(tab)!.subs.slice(0, 4);
    const timers = subs.map((s, i) =>
      setTimeout(() => load(`${tab}:${s.id}:${aKey}`), 400 + i * 250),
    );
    return () => timers.forEach(clearTimeout);
  }, [tab, tabReady, aKey, load]);

  const ready = (d: AreaResult | "error" | undefined): d is AreaResult => !!d && d !== "error";
  /** "내가 정한 곳 찾기": any place by name near the area, when it isn't in the lists (owner 2026-11-26). */
  const [search, setSearch] = useState<{ q: string; places: AreaPlace[] | null } | null>(null);
  /** 찜 (checklist N1): this area's saved places as the list, opened from the "♡ 찜" tab or the 모든 찜 page. */
  const saved = useSaved();
  const [savedView, setSavedView] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("saved") === "1") setSavedView(true);
  }, []);
  const savedHere = useMemo(() => saved.list.filter((x) => x.areaId === hotspot.id), [saved.list, hotspot.id]);
  const toggleSave = (p: Pick<AreaPlace, "id" | "name" | "lat" | "lng" | "url" | "tab" | "sub" | "category">) => {
    const now = saved.toggle({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, url: p.url, tab: p.tab, sub: p.sub, category: p.category, areaId: hotspot.id, areaLabel: hotspot.label });
    track("save", { tab: p.tab, hotspot: hotspot.id, on: now });
    setToast({ text: now ? "찜했어요" : "찜 풀었어요" });
  };
  const [qText, setQText] = useState("");
  const runSearch = (q: string) => {
    const query = q.trim();
    if (!query) return setSearch(null);
    setSearch({ q: query, places: null });
    setSavedView(false);
    setSelected(null);
    setPreview(null);
    track("area_search", { hotspot: hotspot.id });
    fetch(`/api/area/search?${new URLSearchParams({ hotspotId: hotspot.id, q: query })}`)
      .then((r) => (r.ok ? (r.json() as Promise<AreaPlace[]>) : Promise.reject()))
      .then((places) => setSearch((cur) => (cur?.q === query ? { q: query, places } : cur)))
      .catch(() => setSearch((cur) => (cur?.q === query ? { q: query, places: [] } : cur)));
  };
  const places = useMemo(() => {
    if (savedView)
      return savedHere.map((x) => ({ ...x, path: x.category, distM: distanceM(around ?? center ?? props.view ?? x, x), blog: null, hot: false }));
    if (search) return search.places ?? [];
    if (!ready(data)) return [];
    // The chip's own fuller list once it arrives; until then, filter what the tab already has.
    const base = !sub
      ? data.places
      : ready(subData)
        ? subData.places
        : data.places.filter((p) => p.sub === sub);
    return hotOnly ? base.filter((p) => p.hot) : base;
  }, [data, subData, sub, hotOnly, search, savedView, savedHere, around, center, props.view]);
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
  const [suggested, setSuggested] = useState<ContentRoute[] | null>(null);
  /** Routes built around what the group already picked (checklist v2 G). */
  const [around2, setAround2] = useState<{ key: string; routes: ContentRoute[] } | null>(null);
  /** A suggested route shown on the map before it is taken (V6-2: tap a row). */
  const [preview, setPreview] = useState<ContentRoute | null>(null);
  // Opening a tab shows its list instead; the preview comes back by tapping a row.
  useEffect(() => {
    if (tab) setPreview(null);
  }, [tab]);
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
  // Loaded right away so the screen isn't empty before the first tap (the map itself stays empty).
  useEffect(() => {
    const p = new URLSearchParams({
      hotspotId: hotspot.id,
      vibe: props.vibe,
      budget: String(props.budget),
      w: props.when,
      ...(props.at ? { t: props.at } : {}),
      ...(props.picks.length ? { k: props.picks.join(",") } : {}),
      ...(props.age ? { age: props.age } : {}),
      ...(props.companion ? { g: props.companion } : {}),
    });
    let stale = false;
    let full = false;
    const get = (phase: "fast" | "full") =>
      fetch(`/api/area/routes?${p}&phase=${phase}`).then((r) => (r.ok ? (r.json() as Promise<ContentRoute[]>) : Promise.reject()));
    // Two rounds (V8): the rows people asked for first, then every kind + 행사.
    const show = (r: ContentRoute[]) => {
      if (stale) return;
      setSuggested(r);
      // The map is never just empty: the first suggestion shows until a tab or another row is picked; a row
      // already on the map stays (same key → the full round's version).
      setPreview((cur) => (cur ? (r.find((x) => x.key === cur.key) ?? cur) : (r[0] ?? null)));
    };
    get("fast")
      .then((r) => !full && show(r))
      .catch(() => {});
    get("full")
      .then((r) => {
        full = true;
        show(r);
      })
      .catch(() => !stale && setSuggested((s) => s ?? []));
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotspot.id, props.vibe, props.budget, props.age, props.companion, props.when, props.at, props.picks.join()]);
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
  const toggle = (p: Pick<AreaPlace, "id" | "name" | "lat" | "lng" | "url" | "tab" | "sub">, how: "list" | "map" | "search" = "list") => {
    if (MAP_ONLY_TABS.has(p.tab)) return;
    if (inRoute.has(p.id)) return removeStop(route.find((r) => r.id === p.id)!);
    if (route.length >= 8) return setToast({ text: "8곳까지만 담을 수 있어요" });
    track("route_add", { tab: p.tab, hotspot: hotspot.id, how });
    saveRoute([...route, { id: p.id, name: p.name, lat: p.lat, lng: p.lng, url: p.url, tab: p.tab, sub: p.sub }]);
    // A phone gives no other sign that the tap landed (the bar is at the bottom edge).
    navigator.vibrate?.(12);
    setToast({ text: `담았어요 · ${route.length + 1}곳` });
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
        body: JSON.stringify({
          hotspotId: hotspot.id,
          vibe: props.vibe,
          anchors,
          budget: String(props.budget),
          w: props.when,
          ...(props.at ? { t: props.at } : {}),
          ...(props.age ? { age: props.age } : {}),
        }),
      })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((routes: ContentRoute[]) => setAround2({ key: anchorKey, routes }))
        .catch(() => setAround2({ key: anchorKey, routes: [] }));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorKey, hotspot.id, props.vibe]);
  const cards = route.length ? (around2?.key === anchorKey ? around2.routes : null) : suggested;

  const takeSuggested = (r: ContentRoute) => {
    const before = route;
    setPreview(null);
    track("route_add", { tab: r.key, hotspot: hotspot.id, suggested: true });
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

  /** The route drawn on the map: the row being previewed, else the group's own route. */
  const drawn = useMemo(() => (preview ? preview.stops : route.length >= 2 ? route : null), [preview, route]);
  const pins: AreaPin[] = useMemo(() => {
    const orderOf = new Map((drawn ?? []).map((s, i) => [s.id, i + 1]));
    const list = places.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      icon: placeIconRef(p.tab, p.sub),
      color: TAB_COLOR[p.tab],
      hot: p.hot,
      inRoute: inRoute.has(p.id),
      order: orderOf.get(p.id),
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
        order: orderOf.get(r.id),
      }));
    const shown = new Set([...listed, ...extra.map((e) => e.id)]);
    // The route row tapped last, until it is taken or another tab is opened.
    const pv = (preview?.stops ?? [])
      .filter((r) => !shown.has(r.id))
      .map((r) => ({
        id: r.id,
        lat: r.lat,
        lng: r.lng,
        icon: stopIconRef(r),
        color: TAB_COLOR[r.tab],
        inRoute: true,
        order: orderOf.get(r.id),
      }));
    return [...list, ...extra, ...pv];
  }, [places, route, inRoute, preview, drawn]);
  const tabDef = tab ? TAB_BY_ID.get(tab)! : null;
  // The map card: a listed place, or a stop of the route / previewed route (no category for those: the stop's kind).
  const pickedPlace: (Pick<AreaPlace, "id" | "name" | "lat" | "lng" | "url" | "tab" | "sub" | "category">) | null = selected
    ? (places.find((p) => p.id === selected) ??
      (() => {
        const st = [...route, ...(preview?.stops ?? [])].find((x) => x.id === selected);
        return st && !st.event ? { ...st, category: TAB_BY_ID.get(st.tab)?.label ?? "" } : null;
      })())
    : null;
  /** "여기까지 가는 길" (N2) for the place on the map card. */
  const [directions, setDirections] = useState<{ name: string; lat: number; lng: number } | null>(null);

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
            <h1 className="truncate text-[20px] leading-tight font-bold">{hotspot.label}</h1>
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
              path={drawn}
              pins={pins}
              selectedId={selected}
              onPick={pickFromMap}
              onMoved={setMapCenter}
              className="h-[38dvh] overflow-hidden rounded-3xl bg-muted lg:h-[calc(100dvh-12rem)]"
            />
            {pickedPlace && (
              // Tap a pin → add it right here (touch: no scrolling down to find its row first).
              <div className="animate-pop-in absolute inset-x-2.5 bottom-2.5 z-10 flex items-center gap-2 rounded-2xl bg-background p-2.5 shadow-lg">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted">
                  <PlaceIcon icon={placeIconRef(pickedPlace.tab, pickedPlace.sub)} size={24} />
                </span>
                <a href={pickedPlace.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-bold">{pickedPlace.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{pickedPlace.category} · 카카오맵 ›</span>
                </a>
                <button
                  type="button"
                  onClick={() => toggleSave(pickedPlace)}
                  aria-pressed={saved.has(pickedPlace.id)}
                  aria-label={saved.has(pickedPlace.id) ? "찜 풀기" : "찜하기"}
                  className="grid size-10 shrink-0 place-items-center rounded-full active:bg-muted"
                >
                  <Heart className={saved.has(pickedPlace.id) ? "size-5 fill-[#ff4d6d] text-[#ff4d6d]" : "size-5 text-muted-foreground"} />
                </button>
                {!MAP_ONLY_TABS.has(pickedPlace.tab) && (
                  <button
                    type="button"
                    onClick={() => toggle(pickedPlace, "map")}
                    className={`h-11 shrink-0 rounded-full px-4 text-sm font-bold active:scale-95 ${inRoute.has(pickedPlace.id) ? "bg-signal" : "bg-primary text-primary-foreground"}`}
                  >
                    {inRoute.has(pickedPlace.id) ? "담음" : "담기"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    track("directions", { hotspot: hotspot.id });
                    setDirections({ name: pickedPlace.name, lat: pickedPlace.lat, lng: pickedPlace.lng });
                  }}
                  aria-label={`${pickedPlace.name}까지 가는 길`}
                  className="grid size-10 shrink-0 place-items-center rounded-full active:bg-muted"
                >
                  <Navigation className="size-5" />
                </button>
                <button type="button" aria-label="닫기" onClick={() => setSelected(null)} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted">
                  ✕
                </button>
              </div>
            )}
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
        {(route.length === 0 || route.length < 3 || !cards || cards.length > 0) && (
          <AreaSuggestions
            ref={suggestRef}
            routeLength={route.length}
            anchors={anchors}
            cards={cards}
            previewKey={preview?.key ?? null}
            onPreview={(r) => {
              setPreview(r);
              setSelected(null);
            }}
            onTake={takeSuggested}
          />
        )}

        <div ref={listTopRef} className="scroll-mt-2" />
        <form
          role="search"
          className="mx-5 mt-5 flex items-center gap-2 rounded-2xl bg-card px-3.5 lg:mx-0"
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(qText);
            (document.activeElement as HTMLElement | null)?.blur();
          }}
        >
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            type="search"
            enterKeyHint="search"
            value={qText}
            onChange={(e) => {
              setQText(e.target.value);
              if (!e.target.value) setSearch(null);
            }}
            placeholder="정해둔 곳 검색 (가게 이름)"
            aria-label="이 근처 장소 검색"
            className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setQText("");
                setSearch(null);
              }}
              className="h-9 shrink-0 rounded-full px-2 text-sm font-semibold text-muted-foreground"
            >
              지우기
            </button>
          )}
        </form>
        <AreaTabs
          savedCount={savedHere.length}
          savedActive={savedView}
          onSaved={() => {
            setSavedView((v) => !v);
            setTab(null);
            setSub(null);
            setSelected(null);
            setSearch(null);
            setQText("");
          }}
          tab={savedView ? null : tab}
          sub={sub}
          hotOnly={hotOnly}
          showHot={ready(data) && data.hotSource === "naver"}
          aroundName={around?.name}
          loadingSub={sub && !subData ? sub : null}
          onTab={(id) => {
            setSub(null);
            setSelected(null);
            setSearch(null);
            setSavedView(false);
            setQText("");
            // Tap the open tab again to clear the map.
            if (tab === id) return setTab(null);
            track("area_tab", { tab: id, hotspot: hotspot.id });
            setTab(id);
          }}
          onSub={(id) => {
            // Tap again to see the whole tab.
            setSub(sub === id ? null : id);
            setSelected(null);
          }}
          onHotOnly={() => setHotOnly((v) => !v)}
        />

        <div className="px-5 lg:px-0">
          {savedView && (
            <p className="pb-2 text-sm font-semibold text-muted-foreground">
              {savedHere.length ? `찜 ${savedHere.length}곳 · 담기로 동선에 넣어요` : "아직 찜한 곳이 없어요. 목록에서 ♡를 눌러 모아보세요"}
            </p>
          )}
          {!savedView && search && (
            <p className="pb-2 text-sm font-semibold text-muted-foreground">
              {search.places == null
                ? `'${search.q}' 찾는 중…`
                : search.places.length
                  ? `'${search.q}' ${search.places.length}곳 · 담기로 동선에 넣어요`
                  : `'${search.q}'은(는) 이 근처 3km 안에 없어요`}
            </p>
          )}
          {!tab && !search && !savedView && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[14px]">
              👆 뭐 할지 골라보세요
            </p>
          )}
          {!search && !savedView && tab && (!data || (sub && !subData && !places.length)) && (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-[4.5rem] animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          )}
          {!search && !savedView && data === "error" && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[14px]">
              못 불러왔어요. 다시 눌러주세요
            </p>
          )}
          {!search && !savedView && ready(data) && !places.length && (!sub || ready(subData) || subData === "error") && (
            <p className="rounded-2xl bg-muted p-5 text-center text-[14px]">
              {hotOnly
                ? "여긴 핫플이 없어요"
                : `${radius / 1000}km 안에 ${sub ? tabDef?.subs.find((s) => s.id === sub)?.label : tabDef?.label} 없어요`}
            </p>
          )}
          <ul ref={listRef} className="space-y-2">
            {places.map((p) => (
              <AreaPlaceRow
                key={p.id}
                place={p}
                selected={selected === p.id}
                inRoute={inRoute.has(p.id)}
                distText={distLabel(p.distM, fromLabel)}
                onSelect={() => setSelected(p.id)}
                onToggle={() => toggle(p, search ? "search" : "list")}
                saved={saved.has(p.id)}
                onSave={() => toggleSave(p)}
                onOpenLink={() => track("place_click", { tab, hotspot: hotspot.id })}
              />
            ))}
          </ul>
          {(search || savedView ? places.length > 0 : ready(data) && places.length > 0) && (
            <p className="pt-3 text-center text-xs text-muted-foreground">
              정보 카카오맵
              {!search && !savedView && ready(data) && data.hotSource === "naver" ? " · 🔥 블로그 언급 많음" : ""}
            </p>
          )}

          {travel && (
            <div className="mt-8">
              <RoutesSection
                hotspotId={hotspot.id}
                station={hotspot.station}
                travel={travel}
                lastTrains={props.lastTrains}
                origins={props.origins}
              />
            </div>
          )}
          {!travel && !hotspot.stationNote && (
            <Link
              href={props.startHref}
              className="mt-6 grid h-12 place-items-center rounded-2xl border border-foreground/15 text-[14px] font-semibold"
            >
              출발역 넣고 이동시간 보기
            </Link>
          )}
        </div>
      </div>

      <RouteBar
        legs={legs}
        title={current && book && book.lists.length > 1 ? current.name : "내 동선"}
        canShare={route.length > 0}
        busy={busy}
        onOpen={() => setRouteOpen(true)}
        onShare={shareRoute}
      />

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
      {directions && <Directions place={directions} origins={props.origins} onClose={() => setDirections(null)} />}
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
