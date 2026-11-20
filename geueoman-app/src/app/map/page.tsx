import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { VIBE_LABEL } from "@/engine/config";
import { cn } from "@/lib/utils";
import { MapItemLink, MeetMapView } from "@/components/MeetMapView";
import { meetMapService, type MeetRange } from "@/services/meetmap";

export const metadata: Metadata = { title: "만남 지도", description: "어느 동네 사람들이 어디서 만나는지 모아봤어요." };
export const revalidate = 300;

const RANGES: { v: MeetRange; t: string }[] = [
  { v: "week", t: "이번 주" },
  { v: "month", t: "이번 달" },
  { v: "all", t: "전체" },
];
const VIBES = ["any", "date", "drink", "cafe", "food", "walk", "culture", "shop"] as const;

export default async function MapPage({ searchParams }: { searchParams: Promise<{ range?: string; vibe?: string }> }) {
  const sp = await searchParams;
  const range = (RANGES.find((r) => r.v === sp.range)?.v ?? "week") as MeetRange;
  const vibe = VIBES.find((v) => v === sp.vibe) ?? "any";
  const data = await meetMapService(range, vibe);
  const href = (p: { range?: string; vibe?: string }) => `/map?${new URLSearchParams({ range, vibe, ...p })}`;
  const rangeLabel = RANGES.find((r) => r.v === range)!.t;

  return (
    <div className="min-h-dvh pb-12">
      <header className="flex items-center gap-2 px-3 py-3">
        <Link href="/" aria-label="홈" className="grid size-10 place-items-center rounded-full active:bg-muted">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-extrabold">만남 지도</h1>
      </header>

      <MeetMapView edges={data.edges} />

      <div className="space-y-2 px-5 pt-4">
        <div className="flex gap-1.5">
          {RANGES.map((r) => (
            <Link key={r.v} href={href({ range: r.v })} className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold", r.v === range ? "border-foreground bg-foreground text-background" : "border-border bg-card")}>
              {r.t}
            </Link>
          ))}
        </div>
        <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1">
          {VIBES.map((v) => (
            <Link key={v} href={href({ vibe: v })} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-sm", v === vibe ? "border-foreground bg-foreground text-background" : "border-border bg-card")}>
              {VIBE_LABEL[v]}
            </Link>
          ))}
        </div>
      </div>

      <main className="space-y-8 px-5 pt-6">
        {!data.topPlaces.length ? (
          <div className="rounded-2xl bg-muted p-6 text-center">
            <p className="text-3xl">🗺️</p>
            <p className="mt-2 font-semibold">{data.available ? `${rangeLabel}엔 아직 모인 만남이 적어요` : "만남 지도를 준비하고 있어요"}</p>
            <p className="mt-1 text-sm text-muted-foreground">공유된 약속이 같은 동네에서 3번 이상 모이면 보여요</p>
            <Link href="/" className="mt-4 inline-block rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">장소 추천받기</Link>
          </div>
        ) : (
          <>
            <section>
              <h2 className="mb-3 text-[17px] font-bold">{rangeLabel} 가장 많이 만난 곳</h2>
              <ol className="space-y-2">
                {data.topPlaces.map((p, i) => (
                  <li key={p.hotspotId} className="flex items-center gap-3 rounded-2xl bg-card p-3.5">
                    <span className="w-6 text-center text-lg font-extrabold text-primary">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{p.label}</p>
                      <p className="text-xs text-muted-foreground">{p.district} · {p.count}번</p>
                    </div>
                    <MapItemLink href={`/place/${p.hotspotId}`} id={p.hotspotId}>여기로 추천받기</MapItemLink>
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
                      <b>{s.district}</b> 사람들은 주로 <b className="text-primary">{s.label}</b>에서 만나요
                      <span className="ml-1 text-xs text-muted-foreground">({s.count}번)</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        <p className="text-center text-[11px] text-muted-foreground">공유된 결과를 구·시 단위로만 모아요. 개인 위치는 저장하지 않아요.</p>
      </main>
    </div>
  );
}
