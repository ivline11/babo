import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { VIBE_LABEL } from "@/engine/config";
import { AREA_TABS } from "@/engine/area";
import { TravelBars } from "@/components/TravelBars";
import { LineBadges } from "@/components/Line";
import { PlaceIcon } from "@/components/PlaceIcon";
import { ImportRoute } from "@/components/ImportRoute";
import { ReactButton, ShareCta, ShareOpenTracker } from "@/components/ShareActions";
import { placeIconRef, TAB_COLOR } from "@/lib/placeIcons";
import { getShare, type ShareView } from "@/services/share";
import { originLabel } from "@/lib/origin";

type Props = { params: Promise<{ shareId: string }> };

/** A single place with a route = shared from the area screen ("이렇게 놀자"); otherwise a pick of places. */
const isRoute = (s: ShareView) => s.items.length === 1 && s.items[0].stops.length > 0 && !s.viaDart;

/** Stop label → the tab's colour (the node ring on the shared line map). */
function stopColor(label: string): string {
  const tab = AREA_TABS.find((t) => t.label === label);
  return tab ? TAB_COLOR[tab.id] : "#17191d";
}

/** Stop label ("식사", "놀거리", "행사" …) → icon. */
function stopIcon(label: string) {
  if (label === "행사") return placeIconRef("culture", null, true);
  const tab = AREA_TABS.find((t) => t.label === label);
  return placeIconRef(tab?.id ?? "food", null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getShare((await params).shareId);
  if (!s) return { title: "공유 결과" };
  const title = isRoute(s) ? `${s.items[0].label}에서 이렇게 놀자` : "우리 여기서 볼까?";
  const description = isRoute(s)
    ? s.items[0].stops.map((st) => `${st.label} ${st.name}`).join(" → ")
    : `${s.query.s.length ? `${s.query.s.map(originLabel).join(" · ")} → ` : ""}${s.items.map((i) => i.label).join(", ")}`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description }, robots: { index: false } };
}

export default async function SharePage({ params }: Props) {
  const { shareId } = await params;
  const s = await getShare(shareId);
  if (!s) notFound();
  const route = isRoute(s);
  const cta = `/?${new URLSearchParams({ ...(s.query.s.length ? { o: s.query.s.join(","), add: "1" } : {}), from: "share", ...(s.query.v !== "any" ? { v: s.query.v } : {}) })}`;

  return (
    <div className="min-h-dvh px-5 pt-8 pb-32">
      <ShareOpenTracker id={shareId} />
      <p className="text-sm font-semibold text-primary">{s.viaDart ? "🎯 다트로 뽑았어요" : route ? "그어만 동선" : "그어만 추천"}</p>
      <h1 className="mt-1 text-[26px] leading-tight font-extrabold">{route ? `${s.items[0].label}에서 이렇게 놀자` : "우리 여기서 볼까?"}</h1>
      {s.query.s.length > 0 && (
        <p className="mt-1 text-sm text-muted-foreground">
          {s.query.s.map(originLabel).join(" · ")} 출발{route ? "" : ` · ${VIBE_LABEL[s.query.v]}`}
        </p>
      )}

      <ul className="mt-6 space-y-3">
        {s.items.map((it, i) => (
          <li key={it.hotspotId} className="rounded-2xl bg-card p-4">
            <div className="flex items-center gap-3">
              {!route && (
                <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-foreground text-[17px] font-extrabold text-background">{i + 1}</span>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[19px] font-bold">{it.label}</h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                    {it.station.endsWith("역") ? it.station : `${it.station}역`} <LineBadges station={it.station} size="xs" max={3} />
                  </span>
                  {it.district}
                </p>
              </div>
              <ReactButton shareId={shareId} hotspotId={it.hotspotId} initial={s.reactions[it.hotspotId] ?? 0} enabled={s.persisted} />
            </div>
            {it.travel.length > 0 && (
              <div className="mt-3.5">
                <TravelBars travel={it.travel.map((t) => ({ ...t, source: "graph" as const }))} />
              </div>
            )}
            {it.stops.length > 0 && (
              // Where we go and what kind of place: no clock times or durations (the group decides those).
              // A shared route is drawn like a line map (V8): one node per stop on a single track.
              <ol className={route ? "relative mt-4 space-y-3" : "mt-3.5 space-y-1 border-t border-border pt-3 text-sm"}>
                {route && it.stops.length > 1 && (
                  <span aria-hidden className="absolute top-5 bottom-5 left-[19px] w-[3px] rounded-full bg-foreground/15" />
                )}
                {it.stops.map((st, j) => (
                  <li key={j} className={route ? "relative" : undefined}>
                    <a href={st.url} target="_blank" rel="noreferrer" className={route ? "flex items-center gap-3" : "flex items-center gap-2"}>
                      {route ? (
                        <span
                          className="relative z-10 grid size-10 shrink-0 place-items-center rounded-full border-[3px] bg-card text-xl"
                          style={{ borderColor: stopColor(st.label) }}
                        >
                          <PlaceIcon icon={stopIcon(st.label)} size={24} />
                        </span>
                      ) : (
                        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-foreground text-[11px] font-bold text-background">{j + 1}</span>
                      )}
                      <span className="min-w-0">
                        <span className={route ? "block truncate text-base font-bold" : "truncate font-medium"}>{st.name}</span>
                        {route && <span className="block text-sm text-muted-foreground">{st.label}</span>}
                      </span>
                      {!route && <span className="ml-auto text-xs text-muted-foreground">{st.label}</span>}
                    </a>
                  </li>
                ))}
              </ol>
            )}
            {route && <ImportRoute areaId={it.hotspotId} stops={it.stops} />}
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
      <p className="mt-4 text-center text-[11px] text-muted-foreground">{s.query.s.length ? "지하철 기준 예상 시간 · " : ""}장소 정보 카카오맵</p>
      <p className="mt-4 text-center">
        <a href={`/s/${shareId}/story?dl=1`} download className="inline-block rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold">
          인스타 스토리용 이미지 저장
        </a>
      </p>
      <p className="mt-6 text-center text-sm">
        <Link href="/map" className="underline underline-offset-2">
          요즘 다들 어디서 만나는지 보기
        </Link>
      </p>
      <ShareCta href={cta} />
    </div>
  );
}
