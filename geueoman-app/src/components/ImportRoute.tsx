"use client";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { AREA_TABS, type RouteStop } from "@/engine/area";
import { track } from "@/lib/client";
import { importRoute } from "@/lib/routeStore";

type SharedStop = { label: string; name: string; lat: number; lng: number; url: string };

/**
 * "이 동선 내 걸로 가져오기": copies a shared route into this device's lists for that area and opens it, so the
 * friend can change it and share their own version. The original share never changes.
 */
export function ImportRoute({ areaId, stops }: { areaId: string; stops: SharedStop[] }) {
  const router = useRouter();
  const toStop = (s: SharedStop): RouteStop => {
    const kakaoId = s.url.match(/place\.map\.kakao\.com\/(\d+)/)?.[1];
    const tab = AREA_TABS.find((t) => t.label === s.label)?.id ?? "culture";
    return { id: kakaoId ?? `event:${s.url}`, name: s.name, lat: s.lat, lng: s.lng, url: s.url, tab, sub: null, ...(s.label === "행사" ? { event: true } : {}) };
  };
  return (
    <button
      type="button"
      onClick={() => {
        importRoute(areaId, "받은 동선", stops.map(toStop));
        track("route_add", { hotspot: areaId, imported: true });
        router.push(`/place/${encodeURIComponent(areaId)}`);
      }}
      className="mt-4 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-foreground text-[15px] font-bold text-background"
    >
      <Download className="size-4" /> 이 동선 내 걸로 가져와서 고치기
    </button>
  );
}
