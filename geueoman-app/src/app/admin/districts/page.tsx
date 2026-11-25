import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { districtOf, hotspots, stationByName } from "@/lib/data";
import { KakaoMap, type MapLine, type MapPin } from "@/components/KakaoMap";

export const metadata: Metadata = { title: "번화가 확인", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function allowed(key: string | undefined) {
  if (!env.cronSecret || !key) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(env.cronSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Checklist V3-4: where each 1등급 area's 번화가 centre landed (data/districts.json) vs its station, to eyeball.
 * Open /admin/districts?key=CRON_SECRET. Lines go station → 번화가 centre.
 */
export default async function Districts({ searchParams }: { searchParams: Promise<{ key?: string; tier?: string }> }) {
  const sp = await searchParams;
  if (!allowed(sp.key)) notFound();
  const tier = sp.tier === "2" ? 2 : 1;
  const rows = hotspots
    .filter((h) => h.destTier === tier)
    .map((h) => {
      const d = districtOf(h.id);
      const st = stationByName.get(h.stations[0]);
      return { h, d, st };
    })
    .filter((r) => r.d && r.st)
    .sort((a, b) => a.h.label.localeCompare(b.h.label));
  const pins: MapPin[] = rows.map((r) => ({ lat: r.d!.lat, lng: r.d!.lng, label: r.h.label }));
  const lines: MapLine[] = rows.map((r) => ({ from: { lat: r.st!.lat, lng: r.st!.lng }, to: { lat: r.d!.lat, lng: r.d!.lng }, weight: 1 }));

  return (
    <main className="space-y-4 p-5">
      <h1 className="text-xl font-extrabold">번화가 중심 확인 ({tier}등급 {rows.length}곳)</h1>
      <p className="text-sm text-muted-foreground">선 = 역 → 번화가 중심. 이상한 곳은 이름을 알려주면 고칩니다.</p>
      <KakaoMap pins={pins} lines={lines} level={8} className="h-[60dvh] w-full overflow-hidden rounded-2xl bg-muted" />
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="py-1">동네</th>
            <th>역</th>
            <th className="text-right">역에서</th>
            <th className="text-right">반경</th>
            <th className="text-right">가게</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ h, d }) => (
            <tr key={h.id} className="border-t border-border">
              <td className="py-1.5 font-semibold">{h.label}</td>
              <td>{h.stations[0]}</td>
              <td className="text-right tabular-nums">{d!.fromStationM}m</td>
              <td className="text-right tabular-nums">{d!.radiusM}m</td>
              <td className="text-right tabular-nums">{d!.shops}</td>
              <td className="pl-2">
                <a className="underline" href={`https://map.kakao.com/link/map/${encodeURIComponent(h.label)},${d!.lat},${d!.lng}`} target="_blank" rel="noreferrer">
                  지도
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
