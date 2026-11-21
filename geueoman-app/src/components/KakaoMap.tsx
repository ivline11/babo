"use client";
import { useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    kakao?: any;
  }
}

const KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
let loading: Promise<any> | null = null;

export function loadKakao(): Promise<any> {
  if (!KEY) return Promise.reject(new Error("no key"));
  if (typeof window !== "undefined" && window.kakao?.maps?.LatLng) return Promise.resolve(window.kakao);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEY}&autoload=false`;
    s.async = true;
    s.onload = () => window.kakao.maps.load(() => resolve(window.kakao));
    s.onerror = () => reject(new Error("sdk"));
    document.head.appendChild(s);
  });
  return loading;
}

export type MapPin = { lat: number; lng: number; label: string; n?: number | string };
export type MapLine = { from: { lat: number; lng: number }; to: { lat: number; lng: number }; weight: number };

/** Kakao map with numbered pins and optional weighted lines. Renders nothing without a JS key. */
export function KakaoMap({ pins, lines = [], className, level = 4 }: { pins: MapPin[]; lines?: MapLine[]; className?: string; level?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(!KEY);

  useEffect(() => {
    if (!KEY || !ref.current || !pins.length) return;
    let cancelled = false;
    loadKakao()
      .then((kakao) => {
        if (cancelled || !ref.current) return;
        const center = new kakao.maps.LatLng(pins[0].lat, pins[0].lng);
        const map = new kakao.maps.Map(ref.current, { center, level });
        const bounds = new kakao.maps.LatLngBounds();
        for (const p of pins) {
          const pos = new kakao.maps.LatLng(p.lat, p.lng);
          bounds.extend(pos);
          const el = document.createElement("div");
          el.className = "rounded-full bg-[#17191d] px-2 py-0.5 text-xs font-bold text-white shadow";
          el.textContent = p.n != null ? `${p.n} ${p.label}` : p.label;
          new kakao.maps.CustomOverlay({ position: pos, content: el, yAnchor: 1.2 }).setMap(map);
        }
        const maxW = Math.max(1, ...lines.map((l) => l.weight));
        for (const l of lines) {
          new kakao.maps.Polyline({
            map,
            path: [new kakao.maps.LatLng(l.from.lat, l.from.lng), new kakao.maps.LatLng(l.to.lat, l.to.lng)],
            strokeWeight: 2 + (l.weight / maxW) * 8,
            strokeColor: "#17191d",
            strokeOpacity: 0.35,
          });
        }
        if (pins.length > 1) map.setBounds(bounds);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [pins, lines, level]);

  if (failed || !pins.length) return null;
  return <div ref={ref} className={className} />;
}
