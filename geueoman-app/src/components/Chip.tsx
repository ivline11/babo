"use client";
import { cn } from "@/lib/utils";

export function Chip({ active, onClick, children, ariaLabel }: { active: boolean; onClick: () => void; children: React.ReactNode; ariaLabel?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        "h-9 shrink-0 rounded-full border px-3.5 text-[14px] font-medium transition-colors",
        active ? "border-pick-border bg-pick font-semibold text-pick-foreground" : "border-border bg-card text-foreground active:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

export function ChipRow<T extends string | number>({
  label,
  sub,
  options,
  value,
  onChange,
  children,
}: {
  label: string;
  sub?: string;
  options: { value: T; label: React.ReactNode; ariaLabel?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-[3.25rem] shrink-0 pt-2 text-sm leading-tight font-semibold text-muted-foreground">
        {label}
        {sub && <span className="block text-[11px] font-normal">{sub}</span>}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <Chip key={String(o.value)} active={o.value === value} onClick={() => onChange(o.value)} ariaLabel={o.ariaLabel}>
              {o.label}
            </Chip>
          ))}
        </div>
        {children}
      </div>
    </div>
  );
}
