"use client";
import { Check, ChevronRight } from "lucide-react";
import type { Recommendation } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CrowdBadge } from "./CrowdBadge";
import { TravelBars } from "./TravelBars";

const HUE = [12, 228, 152, 42, 262, 330];
/** Deterministic illustration colour per place (no photos: we have no licensed images). */
export function placeHue(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUE[h % HUE.length];
}

export function PlaceCard({
  rec,
  selected,
  onSelect,
  onOpen,
}: {
  rec: Recommendation;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
}) {
  const hue = placeHue(rec.hotspot.id);
  return (
    <article
      className={cn(
        "animate-pop-in overflow-hidden rounded-2xl border bg-card transition-shadow",
        selected ? "border-foreground shadow-[0_0_0_1px_var(--foreground)]" : "border-border",
      )}
      style={{ animationDelay: `${(rec.rank - 1) * 70}ms` }}
    >
      <div className="flex items-stretch">
        <button type="button" onClick={onOpen} className="flex-1 p-4 text-left" aria-label={`${rec.hotspot.label} 코스 보기`}>
          <div className="flex items-center gap-3">
            <span
              className="grid size-11 shrink-0 place-items-center rounded-xl text-lg font-extrabold text-white"
              style={{ background: `hsl(${hue} 85% 58%)` }}
            >
              {rec.rank}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[19px] font-bold leading-tight">{rec.hotspot.label}</h3>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{rec.hotspot.district}</span>
                <CrowdBadge crowd={rec.crowd} />
              </div>
            </div>
            <ChevronRight className="size-5 text-muted-foreground" />
          </div>
          <div className="mt-3.5">
            <TravelBars travel={rec.travel} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {rec.tags.map((t) => (
              <span key={t} className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary">
                {t}
              </span>
            ))}
            {rec.sponsored && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">광고</span>}
            <span className="text-[13px] text-foreground/80">{rec.reasons.join(" · ")}</span>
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
          className="flex w-14 shrink-0 items-start justify-center border-l border-border pt-5"
        >
          <span
            className={cn(
              "grid size-6 place-items-center rounded-full border-2",
              selected ? "border-foreground bg-foreground text-background" : "border-border",
            )}
          >
            {selected && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        </button>
      </div>
    </article>
  );
}
