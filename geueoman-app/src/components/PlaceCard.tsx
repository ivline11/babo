"use client";
import { Check, ChevronRight, RefreshCw } from "lucide-react";
import type { Recommendation } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CrowdBadge } from "./CrowdBadge";
import { LineBadges } from "./Line";
import { TravelBars } from "./TravelBars";

/** What sits above the name: "추천 1위", "광고" or "강남 출발점". Quiet on purpose; every card has the same size. */
function kindLabel(rec: Recommendation): string {
  if (rec.sponsored) return "광고";
  if (rec.originSpot) return `${rec.originSpot.originLabel} 출발점`;
  return `추천 ${rec.rank}위`;
}

/**
 * Result card: small kind label, place name, destination station with its line badges, then one bar per person.
 * Selection uses the signal yellow.
 */
export function PlaceCard({
  rec,
  selected,
  onSelect,
  onOpen,
  onSkip,
  primary = false,
  quiet,
}: {
  rec: Recommendation;
  /** The one dark "추천 동선 보기" on the screen (V8: 1위 only). */
  primary?: boolean;
  /** Crowd/tags every card shares say nothing about this card (V8): hidden. */
  quiet?: { crowd: boolean; tags: string[] };
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  /** "다른 데 보기" — swap this card for the next candidate. */
  onSkip?: () => void;
}) {
  const station = rec.hotspot.stations[0];
  return (
    <article
      className={cn(
        "animate-pop-in relative overflow-hidden rounded-3xl border-2 bg-card transition-colors",
        selected ? "border-foreground" : "border-transparent",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="block w-full p-5 text-left"
        aria-label={`${rec.hotspot.label} 자세히 보기`}
      >
        <p className="text-[12px] font-semibold text-muted-foreground">{kindLabel(rec)}</p>
        <div className="mt-0.5 flex items-center gap-1 pr-12">
          <h3 className="truncate text-[21px] leading-tight font-bold">{rec.hotspot.label}</h3>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
            {station.endsWith("역") ? station : `${station}역`}{" "}
            <LineBadges station={station} size="xs" max={3} />
          </span>
          <span>{rec.hotspot.district}</span>
        </p>
        <div className="mt-4">
          <TravelBars travel={rec.travel} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-border pt-3.5">
          {rec.blurb && <span className="w-full text-[14px] font-semibold">{rec.blurb}</span>}
          {!quiet?.crowd && <CrowdBadge crowd={rec.crowd} />}
          {rec.tags.filter((t) => !quiet?.tags.includes(t)).map((t) => (
            <span
              key={t}
              className="rounded-md bg-signal px-1.5 py-0.5 text-xs font-bold text-foreground"
            >
              {t}
            </span>
          ))}
          {rec.reasons.length > 0 && (
            <span className="text-[14px] text-foreground/80">{rec.reasons.join(", ")}</span>
          )}
        </div>
        {rec.alternative && (
          <p className="mt-2 text-sm text-muted-foreground">
            붐비면 <b className="text-foreground">{rec.alternative.label}</b>도 가까워요
          </p>
        )}
      </button>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={selected ? "선택 해제" : "공유할 곳으로 선택"}
        className="absolute top-3 right-3 grid size-12 place-items-center"
      >
        <span
          className={cn(
            "grid size-8 place-items-center rounded-full border-2 transition-colors",
            selected ? "border-foreground bg-signal" : "border-border bg-card",
          )}
        >
          {selected && <Check className="size-4" strokeWidth={3.5} />}
        </span>
      </button>
      {/* The next step has to be obvious: people missed that tapping the card opens the area screen. */}
      <div className="-mt-1 flex items-center gap-2 px-5 pb-4">
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "flex h-11 flex-1 items-center justify-center gap-1 rounded-xl text-[14px] font-bold active:opacity-90",
            primary ? "bg-primary text-primary-foreground" : "border border-foreground/20 text-foreground",
          )}
        >
          추천 동선 보기 <ChevronRight className="size-4" />
        </button>
        {onSkip && !rec.sponsored && (
          <button
            type="button"
            onClick={onSkip}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-muted-foreground active:bg-muted"
          >
            <RefreshCw className="size-3.5" /> 다른 데
          </button>
        )}
      </div>
    </article>
  );
}
