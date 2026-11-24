import type { CrowdInfo } from "@/engine/types";
import { cn } from "@/lib/utils";

const BG: Record<number, string> = { 1: "bg-lv1", 2: "bg-lv2", 3: "bg-lv3", 4: "bg-lv4" };

/** Crowd level + honest source tag (실시간 / 추정). Unknown → "혼잡 정보 없음". */
export function CrowdBadge({ crowd, className }: { crowd: CrowdInfo; className?: string }) {
  if (!crowd.level) return <span className={cn("text-sm text-muted-foreground", className)}>혼잡 정보 없음</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", className)}>
      <span className={cn("size-2 rounded-full", BG[crowd.level])} />
      {crowd.label}
      <span className="font-normal text-muted-foreground">{crowd.source === "live" ? "실시간" : "추정"}</span>
    </span>
  );
}
