import type { TravelLeg } from "@/engine/types";
import { shownMinutes } from "@/engine/minutes";
import { stationColor } from "@/lib/lines";
import { StationNode } from "./Line";

/** One bar per person, drawn in the colour of their departure line; length relative to the slowest trip. */
export function TravelBars({ travel, compact }: { travel: Pick<TravelLeg, "originLabel" | "minutes" | "source" | "walkOnly" | "bus" | "door">[]; compact?: boolean }) {
  const scale = Math.max(60, ...travel.map((t) => t.minutes));
  return (
    <ul className="space-y-2">
      {travel.map((t, i) => (
        <li key={i} className="flex items-center gap-2.5 text-[14px]">
          <StationNode station={t.originLabel.replace(/ 근처$/, "")} size={14} />
          <span className="w-[5.5rem] shrink-0 truncate font-medium text-foreground/80">{t.originLabel}</span>
          <span className="relative h-2 flex-1 rounded-full bg-muted">
            <span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{ width: `${Math.max(6, (t.minutes / scale) * 100)}%`, background: stationColor(t.originLabel) }}
            />
          </span>
          <span className="w-[4.5rem] shrink-0 text-right font-bold tabular-nums">
            {t.minutes > 0 && <span className="mr-0.5 text-xs font-normal text-muted-foreground">{t.walkOnly ? "도보" : t.door ? (t.bus ? "버스" : "실제") : t.bus ? "버스" : "약"}</span>}
            {t.walkOnly || t.bus || t.door ? t.minutes : shownMinutes(t.minutes)}분{!compact && t.source === "estimate" && <span className="ml-0.5 text-[11px] font-normal text-muted-foreground">추정</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
