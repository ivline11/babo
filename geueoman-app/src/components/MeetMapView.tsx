"use client";
import { useEffect, useMemo } from "react";
import { track } from "@/lib/client";
import { KakaoMap, type MapLine, type MapPin } from "./KakaoMap";
import type { MeetEdge } from "@/engine/meetmap";

export function MeetMapView({ edges }: { edges: MeetEdge[] }) {
  useEffect(() => track("map_open"), []);
  const { pins, lines } = useMemo(() => {
    const placed = edges.filter((e) => e.fromPoint && e.toPoint);
    const dest = new Map<string, MapPin & { c: number }>();
    for (const e of placed) {
      const d = dest.get(e.to) ?? { ...e.toPoint!, label: e.label, c: 0 };
      d.c += e.count;
      dest.set(e.to, d);
    }
    const pins: MapPin[] = [...dest.values()].sort((a, b) => b.c - a.c).slice(0, 15).map((d) => ({ lat: d.lat, lng: d.lng, label: d.label, n: d.c }));
    const lines: MapLine[] = placed.map((e) => ({ from: e.fromPoint!, to: e.toPoint!, weight: e.count }));
    return { pins, lines };
  }, [edges]);
  return <KakaoMap pins={pins} lines={lines} level={8} className="h-[46dvh] w-full bg-muted" />;
}

export function MapItemLink({ href, children, id }: { href: string; children: React.ReactNode; id: string }) {
  return (
    <a href={href} onClick={() => track("map_item_click", { hotspot: id })} className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-xs font-bold text-background">
      {children}
    </a>
  );
}
