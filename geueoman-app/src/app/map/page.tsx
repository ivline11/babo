import { VIBE_QUERIES } from "@/engine/types";
import { HScroll } from "@/components/HScroll";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { VIBE_LABEL } from "@/engine/config";
import { cn } from "@/lib/utils";
import { DistrictPicker, MapItemLink, MeetMapView } from "@/components/MeetMapView";
import { meetMapService, popularAreasThisWeek, stationDistricts, type MeetRange } from "@/services/meetmap";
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
const VIBES = VIBE_QUERIES;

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
          <span className="w-6 text-center text-lg font-extrabold">{p.rank}</span>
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

export default async function MapPage({ searchParams }: { searchParams: Promise<{ range?: string; vibe?: string; d?: string }> }) {
  const sp = await searchParams;
  const range = (RANGES.find((r) => r.v === sp.range)?.v ?? "week") as MeetRange;
  const vibe = VIBES.find((v) => v === sp.vibe) ?? "any";
  const district = sp.d?.slice(0, 20) ?? null;
  const data = await meetMapService(range, vibe, district);
  const popular = data.trending.length ? [] : await popularAreasThisWeek();
  const href = (p: { range?: string; vibe?: string }) => `/map?${new URLSearchParams({ range, vibe, ...(district ? { d: district } : {}), ...p })}`;
  const rangeLabel = RANGES.find((r) => r.v === range)!.t;

  return (
    <div className="min-h-dvh pb-12">
      <header className="flex items-center gap-2 px-3 py-3">
        <Link href="/" aria-label="홈" className="grid size-10 place-items-center rounded-full active:bg-muted">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-extrabold">만남 지도</h1>
      </header>

      <MeetMapView places={data.trending} />

      <div className="space-y-2 px-5 pt-4">
        <div className="flex gap-1.5">
          {RANGES.map((r) => (
            <Link
              key={r.v}
              href={href({ range: r.v })}
              className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold", r.v === range ? "border-foreground bg-foreground text-background" : "border-border bg-card")}
            >
              {r.t}
            </Link>
          ))}
        </div>
        <HScroll className="-mx-5 flex gap-1.5 px-5 pb-1">
          {VIBES.map((v) => (
            <Link key={v} href={href({ vibe: v })} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-sm", v === vibe ? "border-foreground bg-foreground text-background" : "border-border bg-card")}>
              {VIBE_LABEL[v]}
            </Link>
          ))}
        </HScroll>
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

        {data.districts.length > 0 && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <DistrictPicker current={data.forDistrict?.district ?? null} options={data.districts} stationDistricts={stationDistricts} />
              <h2 className="text-[16px] font-bold">사람들은 여기서 만나요</h2>
            </div>
            {data.forDistrict && data.forDistrict.places.length > 0 ? (
              <PlaceList places={data.forDistrict.places} />
            ) : (
              <p className="rounded-2xl bg-muted p-4 text-sm">동네를 고르면 보여요</p>
            )}
          </section>
        )}

        <p className="text-center text-[11px] text-muted-foreground">공유된 약속을 기기당 한 번씩만 세요. 3명 넘게 모인 곳만 보여요. 개인 위치는 저장 안 해요.</p>
      </main>
    </div>
  );
}
