import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { VIBE_LABEL } from "@/engine/config";
import { TravelBars } from "@/components/TravelBars";
import { LineBadges } from "@/components/Line";
import { ReactButton, ShareCta, ShareOpenTracker } from "@/components/ShareActions";
import { getShare } from "@/services/share";

type Props = { params: Promise<{ shareId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getShare((await params).shareId);
  if (!s) return { title: "공유 결과" };
  const title = "우리 여기서 볼까?";
  const description = `${s.query.s.join(" · ")} → ${s.items.map((i) => i.label).join(", ")}`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description }, robots: { index: false } };
}

export default async function SharePage({ params }: Props) {
  const { shareId } = await params;
  const s = await getShare(shareId);
  if (!s) notFound();
  const cta = `/?${new URLSearchParams({ o: s.query.s.join(","), add: "1", from: "share", ...(s.query.v !== "any" ? { v: s.query.v } : {}) })}`;

  return (
    <div className="min-h-dvh px-5 pt-8 pb-32">
      <ShareOpenTracker id={shareId} />
      <p className="text-sm font-semibold text-primary">{s.viaDart ? "🎯 다트로 뽑았어요" : "그어만 추천"}</p>
      <h1 className="mt-1 text-[26px] font-extrabold leading-tight">우리 여기서 볼까?</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {s.query.s.join(" · ")} 출발 · {VIBE_LABEL[s.query.v]}
      </p>

      <ul className="mt-6 space-y-3">
        {s.items.map((it, i) => (
          <li key={it.hotspotId} className="rounded-2xl bg-card p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-foreground text-[17px] font-extrabold text-background">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[19px] font-bold">{it.label}</h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1 font-medium text-foreground/80">{it.station.endsWith("역") ? it.station : `${it.station}역`} <LineBadges station={it.station} size="xs" max={3} /></span>{it.district}</p>
              </div>
              <ReactButton shareId={shareId} hotspotId={it.hotspotId} initial={s.reactions[it.hotspotId] ?? 0} enabled={s.persisted} />
            </div>
            <div className="mt-3.5">
              <TravelBars travel={it.travel.map((t) => ({ ...t, source: "graph" as const }))} />
            </div>
            {it.stops.length > 0 && (
              <ol className="mt-3.5 space-y-1 border-t border-border pt-3 text-sm">
                {it.stops.map((st, j) => (
                  <li key={j} className="flex items-center gap-2">
                    <span className="grid size-5 place-items-center rounded-full bg-foreground text-[11px] font-bold text-background">{j + 1}</span>
                    <span className="text-xs text-muted-foreground">{st.label}</span>
                    <a href={st.url} target="_blank" rel="noreferrer" className="truncate font-medium">{st.name}</a>
                    {j > 0 && st.walkMin ? <span className="ml-auto shrink-0 text-xs text-muted-foreground">걸어서 {st.walkMin}분</span> : null}
                  </li>
                ))}
              </ol>
            )}
            <a
              href={`https://map.kakao.com/?q=${encodeURIComponent(it.station + "역")}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground"
            >
              지도에서 보기 <ExternalLink className="size-3" />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-center text-[11px] text-muted-foreground">지하철 기준 예상 시간 · 장소 정보 카카오맵</p>
      <p className="mt-4 text-center">
        <a href={`/s/${shareId}/story?dl=1`} download className="inline-block rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold">
          인스타 스토리용 이미지 저장
        </a>
      </p>
      <p className="mt-6 text-center text-sm">
        <Link href="/map" className="underline underline-offset-2">요즘 다들 어디서 만나는지 보기</Link>
      </p>
      <ShareCta href={cta} />
    </div>
  );
}
