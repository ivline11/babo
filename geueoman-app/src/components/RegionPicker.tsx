"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { REGION_LABEL, type MetroRegion } from "@/lib/lines";
import { cn } from "@/lib/utils";

const ORDER: MetroRegion[] = ["capital", "busan", "daegu", "gwangju", "daejeon"];

/**
 * "수도권 ▾" above the departures (owner 2026-12-02): which subway network this meetup is in, like the city switch of
 * a subway map. Station search, line lists and the 만날 동네 browser follow it.
 */
export function RegionPicker({ value, onChange }: { value: MetroRegion; onChange: (r: MetroRegion) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`지역: ${REGION_LABEL[value]} (바꾸기)`}
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 items-center gap-0.5 rounded-full bg-card px-3 text-[13px] font-bold active:bg-muted"
      >
        {REGION_LABEL[value]}
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul role="listbox" aria-label="지역" className="absolute right-0 z-40 mt-1 w-32 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg">
          {ORDER.map((r) => (
            <li key={r}>
              <button
                type="button"
                role="option"
                aria-selected={r === value}
                onClick={() => {
                  setOpen(false);
                  if (r !== value) onChange(r);
                }}
                className={cn("flex h-10 w-full items-center px-3.5 text-[14px]", r === value ? "font-bold text-pick-foreground" : "active:bg-muted")}
              >
                {REGION_LABEL[r]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
