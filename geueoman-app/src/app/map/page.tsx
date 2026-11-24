import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { VIBE_LABEL } from "@/engine/config";
import { cn } from "@/lib/utils";
import { MapItemLink, MeetMapView } from "@/components/MeetMapView";
import { meetMapService, popularAreasThisWeek, type MeetRange } from "@/services/meetmap";

export const metadata: Metadata = {
  title: "만남 지도",
  description: "동네별로 어디서 많이 만나는지 모았어요",
};
export const revalidate = 300;

const RANGES: { v: MeetRange; t: string }[] = [
  { v: "week", t: "이번 주" },
  { v: "month", t: "이번 달" },
  { v: "all", t: "전체" },
];
const VIBES = ["any", "date", "drink", "cafe", "food", "walk", "culture", "shop"] as const;

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; vibe?: string }>;
}) {
  const sp = await searchParams;
  const range = (RANGES.find((r) => r.v === sp.range)?.v ?? "week") as MeetRange;
  const vibe = VIBES.find((v) => v === sp.vibe) ?? "any";
  const data = await meetMapService(range, vibe);
  const popular = data.topPlaces.length ? [] : await popularAreasThisWeek();
  const href = (p: { range?: string; vibe?: string }) =>
    `/map?${new URLSearchParams({ range, vibe, ...p })}`;
  const rangeLabel = RANGES.find((r) => r.v === range)!.t;

  return (
    <div className="min-h-dvh pb-12">
      <header className="flex items-center gap-2 px-3 py-3">
        <Link
          href="/"
          aria-label="홈"
          className="grid size-10 place-items-center rounded-full active:bg-muted"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-extrabold">만남 지도</h1>
      </header>

      <MeetMapView edges={data.edges} />

      <div className="space-y-2 px-5 pt-4">
        <div className="flex gap-1.5">
          {RANGES.map((r) => (
            <Link
              key={r.v}
              href={href({ range: r.v })}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-semibold",
                r.v === range
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card",
              )}
            >
              {r.t}
            </Link>
          ))}
        </div>
        <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1">
          {VIBES.map((v) => (
            <Link
              key={v}
              href={href({ vibe: v })}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-sm",
                v === vibe
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card",
              )}
            >
              {VIBE_LABEL[v]}
            </Link>
          ))}
        </div>
      </div>

      <main className="space-y-8 px-5 pt-6">
        {!data.topPlaces.length ? (
          <div className="rounded-2xl bg-muted p-6 text-center">
            <p className="text-3xl">🗺️</p>
            <p className="mt-2 font-semibold">
              {data.available ? `${rangeLabel}엔 아직 기록이 적어요` : "아직 준비 중이에요"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              같은 동네에서 3번 넘게 공유되면 여기 떠요
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground"
            >
              만날 곳 찾기
            </Link>
          </div>
        ) : null}
        {!data.topPlaces.length && popular.length > 0 && (
          <section>
            <h2 className="mb-1 text-[17px] font-bold">이번 주 많이 열어 본 동네</h2>
            <p className="mb-3 text-sm text-muted-foreground">
              추천 결과에서 사람들이 눌러 본 곳이에요
            </p>
            <ul className="space-y-2">
              {popular.map((p) => (
                <li key={p.hotspotId}>
                  <Link
                    href={`/place/${encodeURIComponent(p.hotspotId)}`}
                    className="flex items-center justify-between rounded-2xl bg-card p-4"
                  >
                    <span>
                      <span className="block text-base font-bold">{p.label}</span>
                      <span className="text-sm text-muted-foreground">{p.district}</span>
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground">
                      뭐 할지 보기
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {data.topPlaces.length > 0 && (
          <>
            <section>
              <h2 className="mb-3 text-[17px] font-bold">{rangeLabel} 가장 많이 만난 곳</h2>
              <ol className="space-y-2">
                {data.topPlaces.map((p, i) => (
                  <li
                    key={p.hotspotId}
                    className="flex items-center gap-3 rounded-2xl bg-card p-3.5"
                  >
                    <span className="w-6 text-center text-lg font-extrabold text-primary">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{p.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.district} · {p.count}번
                      </p>
                    </div>
                    <MapItemLink href={`/place/${p.hotspotId}`} id={p.hotspotId}>
                      자세히
                    </MapItemLink>
                  </li>
                ))}
              </ol>
            </section>
            {data.insights.length > 0 && (
              <section>
                <h2 className="mb-3 text-[17px] font-bold">동네별로 보면</h2>
                <ul className="space-y-2">
                  {data.insights.map((s) => (
                    <li key={s.district} className="rounded-2xl bg-card p-3.5 text-[15px]">
                      <b>{s.district}</b> 사람들은 주로 <b className="text-primary">{s.label}</b>
                      에서 만나요
                      <span className="ml-1 text-xs text-muted-foreground">({s.count}번)</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        <p className="text-center text-[11px] text-muted-foreground">
          공유된 결과를 구·시 단위로만 모아요. 개인 위치는 저장 안 해요.
        </p>
      </main>
    </div>
  );
}
