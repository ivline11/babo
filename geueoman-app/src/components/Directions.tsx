"use client";
import { useEffect, useState } from "react";
import { ExternalLink, LocateFixed, X } from "lucide-react";
import { GPS_KEY, rememberSpot, spotFor, type Spot } from "@/lib/here";
import { LINE_SHORT, lineColor, lineFromTransitName } from "@/lib/lines";

type Route = { totalMin: number; fare?: number; transfers: number; bus: boolean; legs: { mode: string; minutes: number; line?: string }[] };

/**
 * "여기까지 가는 길" (checklist N2): from where this person really is — the start they picked on this phone, else a
 * GPS fix asked for here — to any place (a shop, a stop, a search result). Real route via ODsay (bus included);
 * Kakao Map directions as the always-there fallback. The spot stays in this tab (src/lib/here.ts).
 */
export function Directions({
  place,
  origins,
  onClose,
}: {
  place: { name: string; lat: number; lng: number };
  origins: string[];
  onClose: () => void;
}) {
  const [from, setFrom] = useState<{ spot: Spot; label: string } | null>(() => {
    const i = origins.findIndex((o) => spotFor(o));
    if (i >= 0) return { spot: spotFor(origins[i])!, label: "내 출발지" };
    const g = spotFor(GPS_KEY);
    return g ? { spot: g, label: "내 위치" } : null;
  });
  const [route, setRoute] = useState<Route | null | "none">(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!from) return;
    let stale = false;
    setRoute(null);
    fetch("/api/route/from", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: from.spot, to: { lat: place.lat, lng: place.lng } }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => !stale && setRoute(d.route ?? "none"))
      .catch(() => !stale && setRoute("none"));
    return () => {
      stale = true;
    };
  }, [from, place.lat, place.lng]);

  const useGps = () => {
    if (!navigator.geolocation) return setMsg("이 기기에서는 위치를 쓸 수 없어요");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        rememberSpot(GPS_KEY, pos.coords.latitude, pos.coords.longitude);
        setFrom({ spot: spotFor(GPS_KEY)!, label: "내 위치" });
        setBusy(false);
      },
      () => {
        setBusy(false);
        setMsg("위치 권한이 꺼져 있어요. 카카오맵 길찾기를 써 주세요");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  const kakao = `https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${place.lat},${place.lng}`;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="가는 길">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto w-full max-w-md rounded-t-3xl bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{from ? `${from.label}에서` : "어디서 출발해요?"}</p>
            <p className="truncate text-[18px] font-extrabold">{place.name}까지</p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="grid size-9 place-items-center rounded-full active:bg-muted">
            <X className="size-5" />
          </button>
        </div>

        {!from && (
          <button
            type="button"
            onClick={useGps}
            disabled={busy}
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-[14px] font-bold text-background disabled:opacity-50"
          >
            <LocateFixed className="size-4" /> {busy ? "위치 찾는 중…" : "내 위치에서 찾기"}
          </button>
        )}
        {from && route === null && <div className="mt-4 h-20 animate-pulse rounded-2xl bg-muted" />}
        {from && route === "none" && <p className="mt-4 rounded-2xl bg-muted p-4 text-sm">경로를 못 찾았어요. 카카오맵 길찾기를 써 주세요</p>}
        {from && route && route !== "none" && (
          <div className="mt-4 rounded-2xl bg-card p-4">
            <p className="text-[20px] font-extrabold tabular-nums">
              {route.totalMin}분
              <span className="ml-2 text-sm font-semibold text-muted-foreground">
                {route.transfers > 0 ? `환승 ${route.transfers}번` : "갈아타지 않아요"}
                {route.fare ? ` · ${route.fare.toLocaleString()}원` : ""}
              </span>
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              {route.legs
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
              {route.legs.every((l) => l.mode === "walk") && "걸어서 가요"}
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground">대중교통 경로 (ODsay) · 위치는 이 화면에서만 써요</p>
          </div>
        )}
        {msg && <p className="mt-3 text-sm text-muted-foreground">{msg}</p>}
        <a
          href={kakao}
          target="_blank"
          rel="noreferrer"
          className="mt-3 flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-foreground/15 text-[14px] font-semibold"
        >
          카카오맵 길찾기 <ExternalLink className="size-4" />
        </a>
      </div>
    </div>
  );
}
