"use client";
import { useEffect, useRef, useState } from "react";
import { loadKakao } from "./KakaoMap";
import { paintIcon, specialIconRef, type IconRef } from "@/lib/placeIcons";

export type AreaPin = {
  id: string;
  lat: number;
  lng: number;
  icon: IconRef;
  /** Dot colour (tab colour). */
  color: string;
  hot?: boolean;
  inRoute?: boolean;
};

/**
 * Icon-only map for the area screen: no text on the map (checklist B2). Tapping a pin selects it;
 * the selected pin grows, pins already in the route get the signal ring.
 */
export function AreaMap({
  center,
  pins,
  selectedId,
  onPick,
  onMoved,
  focus,
  view,
  className,
}: {
  /** The station (🚉 marker). */
  center: { lat: number; lng: number };
  /** Where the map opens (the area's 번화가); defaults to the station. */
  view?: { lat: number; lng: number } | null;
  pins: AreaPin[];
  selectedId: string | null;
  onPick: (id: string) => void;
  /** Map centre after the user drags or zooms (for "이 지역에서 다시 검색"). */
  onMoved?: (c: { lat: number; lng: number }) => void;
  /** Pan here when it changes (re-search around a point); the station marker stays on `center`. */
  focus?: { lat: number; lng: number } | null;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const mapRef = useRef<any>(null);
  const overlays = useRef<any[]>([]);
  /* eslint-enable @typescript-eslint/no-explicit-any */
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const pick = useRef(onPick);
  pick.current = onPick;
  const moved = useRef(onMoved);
  moved.current = onMoved;

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    // The map SDK is heavy; load it once the list is on screen and the browser is idle.
    const idle = (cb: () => void) =>
      typeof window.requestIdleCallback === "function"
        ? window.requestIdleCallback(cb, { timeout: 1500 })
        : setTimeout(cb, 300);
    idle(() =>
      loadKakao()
        .then((kakao) => {
          if (cancelled || !ref.current) return;
          const pos = new kakao.maps.LatLng(center.lat, center.lng);
          const start = view ? new kakao.maps.LatLng(view.lat, view.lng) : pos;
          mapRef.current = new kakao.maps.Map(ref.current, { center: start, level: 5 });
          const st = document.createElement("div");
          st.className =
            "grid size-9 place-items-center rounded-full bg-foreground text-lg shadow-lg";
          paintIcon(st, specialIconRef("station"), 24);
          new kakao.maps.CustomOverlay({ position: pos, content: st, zIndex: 1 }).setMap(
            mapRef.current,
          );
          // The container changes size (phone ↔ PC layout, window resize); Kakao needs relayout() then.
          const ro = new ResizeObserver(() => mapRef.current?.relayout());
          ro.observe(ref.current);
          observer = ro;
          const report = () => {
            const c = mapRef.current.getCenter();
            moved.current?.({ lat: c.getLat(), lng: c.getLng() });
          };
          kakao.maps.event.addListener(mapRef.current, "dragend", report);
          kakao.maps.event.addListener(mapRef.current, "zoom_changed", report);
          setReady(true);
        })
        .catch(() => setFailed(true)),
    );
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng]);

  useEffect(() => {
    if (!ready) return;
    const kakao = window.kakao;
    for (const o of overlays.current) o.setMap(null);
    overlays.current = pins.map((p) => {
      const sel = p.id === selectedId;
      // Places are coloured dots; only the tapped one and the group's own stops grow into icons (checklist G3).
      const big = sel || p.inRoute;
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", "장소 선택");
      if (big) {
        el.className = [
          "animate-pop-in relative grid place-items-center rounded-full bg-white shadow-md",
          sel
            ? "size-12 text-2xl ring-[3px] ring-foreground"
            : "size-9 text-lg ring-[3px] ring-signal",
        ].join(" ");
        paintIcon(el, p.icon, sel ? 30 : 22);
        if (p.hot) {
          const b = document.createElement("span");
          b.className = "absolute -top-1.5 -right-1.5 text-sm";
          paintIcon(b, specialIconRef("hot"), 14);
          el.appendChild(b);
        }
      } else {
        // 22px tap target around a 12px dot; 🔥 places get a thicker ring so they still stand out.
        el.className = "grid size-[22px] place-items-center";
        const dot = document.createElement("span");
        dot.className = "block rounded-full border-2 border-white shadow";
        dot.style.background = p.color;
        dot.style.width = dot.style.height = p.hot ? "14px" : "11px";
        if (p.hot) dot.style.boxShadow = "0 0 0 2px #ff7a1a";
        el.appendChild(dot);
      }
      el.onclick = () => pick.current(p.id);
      const o = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(p.lat, p.lng),
        content: el,
        zIndex: sel ? 10 : p.inRoute ? 5 : p.hot ? 3 : 2,
        clickable: true,
      });
      o.setMap(mapRef.current);
      return o;
    });
  }, [ready, pins, selectedId]);

  useEffect(() => {
    if (!ready || !selectedId) return;
    const p = pins.find((x) => x.id === selectedId);
    if (p) mapRef.current.panTo(new window.kakao.maps.LatLng(p.lat, p.lng));
  }, [ready, selectedId, pins]);

  useEffect(() => {
    if (!ready || !focus) return;
    mapRef.current.panTo(new window.kakao.maps.LatLng(focus.lat, focus.lng));
  }, [ready, focus]);

  if (failed)
    return (
      <div className={className + " grid place-items-center text-sm text-muted-foreground"}>
        지도를 불러오지 못했어요
      </div>
    );
  return <div ref={ref} className={className} />;
}
