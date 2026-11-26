"use client";
import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { lastOrigins, track } from "@/lib/client";
import { originStation } from "@/lib/origin";
import { KakaoMap, type MapPin } from "./KakaoMap";
import type { RankedPlace } from "@/engine/meetmap";

/** Where people met this period: one pin per place with its count. */
export function MeetMapView({ places }: { places: RankedPlace[] }) {
  useEffect(() => track("map_open"), []);
  const pins: MapPin[] = useMemo(
    () => places.filter((p) => p.lat != null && p.lng != null).map((p) => ({ lat: p.lat!, lng: p.lng!, label: p.label, n: p.devices })),
    [places],
  );
  if (!pins.length) return null;
  return <KakaoMap pins={pins} level={8} className="h-[40dvh] w-full bg-muted" />;
}

export function MapItemLink({ href, children, id }: { href: string; children: React.ReactNode; id: string }) {
  return (
    <a href={href} onClick={() => track("map_item_click", { hotspot: id })} className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-xs font-bold text-background">
      {children}
    </a>
  );
}

/**
 * "우리 동네" picker: defaults to the district of this device's last departure station (kept on the device),
 * then lets people switch to any district that has enough data.
 */
export function DistrictPicker({ current, options, stationDistricts }: { current: string | null; options: string[]; stationDistricts: Record<string, string> }) {
  const router = useRouter();
  const go = (d: string) => {
    const p = new URLSearchParams(window.location.search);
    p.set("d", d);
    router.replace(`/map?${p}`, { scroll: false });
  };
  useEffect(() => {
    if (current) return;
    const mine = lastOrigins.get().map((s) => stationDistricts[originStation(s) ?? s]).find((d) => d && options.includes(d));
    if (mine) go(mine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!options.length) return null;
  return (
    <select
      value={current ?? ""}
      onChange={(e) => e.target.value && go(e.target.value)}
      aria-label="동네 고르기"
      className="h-10 rounded-xl border border-border bg-card px-3 text-[15px] font-bold"
    >
      {!current && <option value="">동네 고르기</option>}
      {options.map((d) => (
        <option key={d} value={d}>
          {d}
        </option>
      ))}
    </select>
  );
}
