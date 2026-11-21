import { LINE_SHORT, lineColor, stationLines } from "@/lib/lines";
import { cn } from "@/lib/utils";

/** Station node as drawn on route maps: white fill, ring in the line colour. Transfer stations get a split ring. */
export function StationNode({ station, size = 18, className }: { station?: string | null; size?: number; className?: string }) {
  const lines = station ? stationLines(station) : [];
  const c1 = lineColor(lines[0]);
  const c2 = lines[1] ? lineColor(lines[1]) : c1;
  const ring = Math.max(3, Math.round(size / 5));
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 rounded-full bg-card", className)}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle, var(--card) ${size / 2 - ring}px, transparent ${size / 2 - ring + 0.5}px), conic-gradient(${c1} 0 50%, ${c2} 50% 100%)`,
        opacity: lines.length ? 1 : 0.45,
      }}
    />
  );
}

/** Line badges as on station signs: coloured rounded tags with the short line name. */
export function LineBadges({ station, max = 4, size = "sm" }: { station: string; max?: number; size?: "sm" | "xs" }) {
  const lines = stationLines(station);
  if (!lines.length) return null;
  return (
    <span className="inline-flex items-center gap-0.5">
      {lines.slice(0, max).map((l) => {
        const short = LINE_SHORT[l] ?? l;
        const round = short.length === 1;
        return (
          <span
            key={l}
            title={l}
            className={cn(
              "inline-grid place-items-center font-bold text-white",
              size === "sm" ? "h-[18px] min-w-[18px] text-[11px]" : "h-[15px] min-w-[15px] text-[9.5px]",
              round ? "rounded-full" : "rounded-full px-1.5",
            )}
            style={{ background: lineColor(l) }}
          >
            {short}
          </span>
        );
      })}
      {lines.length > max && <span className="text-[10px] text-muted-foreground">+{lines.length - max}</span>}
    </span>
  );
}
