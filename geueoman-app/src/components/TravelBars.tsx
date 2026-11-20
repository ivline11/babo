import type { TravelLeg } from "@/engine/types";
import { originColor } from "./StationInput";

/** One bar per person; width relative to the slowest trip (max 90 min scale). */
export function TravelBars({ travel, compact }: { travel: TravelLeg[]; compact?: boolean }) {
  const scale = Math.max(60, ...travel.map((t) => t.minutes));
  return (
    <ul className="space-y-1.5">
      {travel.map((t, i) => (
        <li key={i} className="flex items-center gap-2 text-[13px]">
          <span className="w-16 shrink-0 truncate text-muted-foreground">{t.originLabel}</span>
          <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{ width: `${Math.max(6, (t.minutes / scale) * 100)}%`, background: originColor(i) }}
            />
          </span>
          <span className="w-12 shrink-0 text-right font-semibold tabular-nums">
            {t.minutes}분{!compact && t.source !== "graph" && <span className="ml-0.5 text-[10px] font-normal text-muted-foreground">추정</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
