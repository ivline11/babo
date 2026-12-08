import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { MapItemLink, MeetMapView } from "@/components/MeetMapView";
import { meetMapService, popularAreasThisWeek, type MeetRange } from "@/services/meetmap";
import type { RankedPlace } from "@/engine/meetmap";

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

/** Rank change against the previous period: NEW, ▲2, ▼1 or nothing. */
function Change({ p }: { p: RankedPlace }) {
  if (p.prevDevices == null) return null;
  if (p.prevRank == null) return <span className="rounded bg-signal px-1.5 text-[11px] font-bold">NEW</span>;
  const d = p.prevRank - p.rank;
  if (!d) return <span className="text-xs text-muted-foreground">–</span>;
  return <span className={cn("text-xs font-bold", d > 0 ? "text-[#e5484d]" : "text-muted-foreground")}>{d > 0 ? `▲${d}` : `▼${-d}`}</span>;
}

function PlaceList({ places }: { places: RankedPlace[] }) {
  return (
    <ol className="space-y-2">
      {places.map((p) => (
        <li key={p.key} className="flex items-center gap-3 rounded-2xl bg-card p-3.5">
          <span className="w-6 text-center text-lg font-bold">{p.rank}</span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 truncate font-bold">
              {p.label} <Change p={p} />
            </p>
            <p className="text-xs text-muted-foreground">
              {p.district} · {p.devices}명
            </p>
          </div>
          <MapItemLink href={`/place/${encodeURIComponent(p.hotspotId)}`} id={p.hotspotId}>
            둘러보기
          </MapItemLink>
        </li>
      ))}
    </ol>
  );
}

export default async function MapPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const sp = await searchParams;
  const range = (RANGES.find((r) => r.v === sp.range)?.v ?? "week") as MeetRange;
  const data = await meetMapService(range, "any");
  const popular = data.trending.length ? [] : await popularAreasThisWeek();
  const rangeLabel = RANGES.find((r) => r.v === range)!.t;

  return (
    <div className="min-h-dvh pb-12">
      <header className="flex items-center gap-2 px-3 py-3">
        <Link href="/" aria-label="홈" className="grid size-10 place-items-center rounded-full active:bg-muted">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-bold">만남 지도</h1>
      </header>

      <MeetMapView places={data.trending} />

      <div className="space-y-2 px-5 pt-4">
        <div className="flex gap-1.5">
          {RANGES.map((r) => (
            <Link
              key={r.v}
              href={`/map?range=${r.v}`}
              className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold", r.v === range ? "border-pick-border bg-pick text-pick-foreground" : "border-border bg-card")}
            >
              {r.t}
            </Link>
          ))}
        </div>
      </div>

      <main className="space-y-8 px-5 pt-6">
        {data.trending.length > 0 ? (
          <section>
            <h2 className="mb-3 text-[16px] font-bold">{rangeLabel} 뜨는 동네</h2>
            <PlaceList places={data.trending} />
          </section>
        ) : (
          <section>
            <div className="rounded-2xl bg-muted p-5 text-center">
              <p className="font-semibold">{data.available ? "아직 모이는 중이에요" : "준비 중이에요"}</p>
              <p className="mt-1 text-sm text-muted-foreground">공유가 쌓이면 여기 떠요</p>
              <Link href="/" className="mt-3 inline-block rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">
                만날 곳 찾기
              </Link>
            </div>
            {popular.length > 0 && (
              <div className="mt-6">
                <h2 className="mb-3 text-[16px] font-bold">이번 주 많이 본 동네</h2>
                <ul className="space-y-2">
                  {popular.map((p) => (
                    <li key={p.hotspotId}>
                      <Link href={`/place/${encodeURIComponent(p.hotspotId)}`} className="flex items-center justify-between rounded-2xl bg-card p-4">
                        <span>
                          <span className="block text-base font-bold">{p.label}</span>
                          <span className="text-sm text-muted-foreground">{p.district}</span>
                        </span>
                        <span className="text-sm font-semibold text-muted-foreground">둘러보기</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
