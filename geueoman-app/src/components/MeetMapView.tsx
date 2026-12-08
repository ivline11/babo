"use client";
import { useEffect, useMemo } from "react";
import { track } from "@/lib/client";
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
    <a href={href} onClick={() => track("map_item_click", { hotspot: id })} className="shrink-0 rounded-full bg-pick px-3 py-1.5 text-xs font-bold text-pick-foreground">
      {children}
    </a>
  );
}
