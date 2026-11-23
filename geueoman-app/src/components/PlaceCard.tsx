"use client";
import { Check, ChevronRight } from "lucide-react";
import type { Recommendation } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CrowdBadge } from "./CrowdBadge";
import { LineBadges } from "./Line";
import { TravelBars } from "./TravelBars";

/**
 * Result card styled like a station sign: rank plate, place name, destination station with its line badges,
 * then one coloured bar per person. Selection uses the signal yellow.
 */
export function PlaceCard({
  rec,
  selected,
  onSelect,
  onOpen,
  onVisited,
}: {
  rec: Recommendation;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  /** "가봤어요" — hide this place and re-recommend. */
  onVisited?: () => void;
}) {
  const station = rec.hotspot.stations[0];
  return (
    <article
      className={cn(
        "animate-pop-in overflow-hidden rounded-2xl border-2 bg-card transition-colors",
        selected ? "border-foreground" : "border-transparent",
      )}
      style={{ animationDelay: `${(rec.rank - 1) * 60}ms` }}
    >
      <div className="flex items-stretch">
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 p-4 text-left" aria-label={`${rec.hotspot.label} 코스 보기`}>
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-foreground text-[17px] font-extrabold text-background">
              {rec.sponsored ? <span className="text-[11px]">광고</span> : rec.originSpot ? <span className="text-[11px]">출발</span> : rec.rank}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[19px] leading-tight font-extrabold">{rec.hotspot.label}</h3>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                  {station.endsWith("역") ? station : `${station}역`} <LineBadges station={station} size="xs" max={3} />
                </span>
                <span>{rec.hotspot.district}</span>
              </p>
            </div>
            <ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground" />
          </div>
          <div className="mt-4">
            <TravelBars travel={rec.travel} />
          </div>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-border pt-3">
            <CrowdBadge crowd={rec.crowd} />
            {rec.tags.map((t) => (
              <span key={t} className="rounded-md bg-signal px-1.5 py-0.5 text-[11px] font-bold text-foreground">
                {t}
              </span>
            ))}
            {rec.sponsored && <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">광고</span>}
            {rec.reasons.length > 0 && <span className="text-[13px] text-foreground/75">{rec.reasons.join(", ")}</span>}
          </div>
          {rec.alternative && (
            <p className="mt-2 text-xs text-muted-foreground">
              붐비면 <b className="text-foreground">{rec.alternative.label}</b>도 가까워요
            </p>
          )}
        </button>
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={selected ? "선택 해제" : "공유할 곳으로 선택"}
          className="flex w-14 shrink-0 items-start justify-center pt-5"
        >
          <span
            className={cn(
              "grid size-7 place-items-center rounded-full border-2 transition-colors",
              selected ? "border-foreground bg-signal" : "border-border bg-card",
            )}
          >
            {selected && <Check className="size-4" strokeWidth={3.5} />}
          </span>
        </button>
      </div>
      {onVisited && !rec.sponsored && (
        <div className="-mt-1 px-4 pb-3">
          <button
            type="button"
            onClick={onVisited}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground active:bg-muted"
          >
            가봤어요 ✕ 다른 곳 보기
          </button>
        </div>
      )}
    </article>
  );
}
