"use client";
import { useEffect, useId, useRef, useState } from "react";
import { LocateFixed, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { originColor } from "@/lib/hue";

type Suggestion = { name: string; lines: string[] };


export function StationInput({
  index,
  value,
  onChange,
  onRemove,
  onGps,
  gpsBusy,
  autoFocus,
}: {
  index: number;
  value: string;
  onChange: (v: string) => void;
  onRemove?: () => void;
  onGps?: () => void;
  gpsBusy?: boolean;
  autoFocus?: boolean;
}) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const seq = useRef(0);

  useEffect(() => {
    const q = value.trim();
    if (!q || !open) return setItems([]);
    const n = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/stations?q=${encodeURIComponent(q)}`);
        const d = (await r.json()) as Suggestion[];
        if (n === seq.current) setItems(d.filter((s) => s.name !== q || d.length > 1));
      } catch {
        /* offline: keep typing */
      }
    }, 120);
    return () => clearTimeout(t);
  }, [value, open]);

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <div className="flex h-12 flex-1 items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 focus-within:border-foreground">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: originColor(index) }} />
          <input
            value={value}
            autoFocus={autoFocus}
            onChange={(e) => {
              onChange(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            placeholder={index === 0 ? "신촌" : index === 1 ? "잠실" : "출발역"}
            aria-label={`출발역 ${index + 1}`}
            aria-controls={open && items.length ? listId : undefined}
            aria-expanded={open && items.length > 0}
            role="combobox"
            aria-autocomplete="list"
            enterKeyHint="next"
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground/60"
          />
          {onRemove && (
            <button type="button" onClick={onRemove} aria-label="출발역 삭제" className="-mr-1 p-1 text-muted-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
        {onGps && (
          <button
            type="button"
            onClick={onGps}
            aria-label="내 위치로 찾기"
            className={cn("grid size-12 place-items-center rounded-xl border border-border bg-card", gpsBusy && "animate-pulse")}
          >
            <LocateFixed className="size-5" />
          </button>
        )}
      </div>
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-13 z-20 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          {items.map((s) => (
            <li key={s.name}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(s.name);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-4 py-3 text-left active:bg-muted"
              >
                <span className="text-[16px]">{s.name}</span>
                <span className="text-xs text-muted-foreground">{s.lines.slice(0, 3).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
