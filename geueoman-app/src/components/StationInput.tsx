"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LocateFixed, X } from "lucide-react";
import { resolveStation, searchStations, type StationHit } from "@/lib/lines";
import { cn } from "@/lib/utils";
import { LineBadges, StationNode } from "./Line";

/**
 * Station combobox. Searches the 640-station index locally (no network, no race conditions):
 * prefix, contains, alias (홍대 → 홍대입구) and 초성 (ㅅㅊ → 신촌). Keyboard: ↑ ↓ Enter Esc.
 */
export function StationInput({
  index,
  value,
  onChange,
  onRemove,
  onGps,
  gpsBusy,
  autoFocus,
  invalid,
}: {
  index: number;
  value: string;
  onChange: (v: string) => void;
  onRemove?: () => void;
  onGps?: () => void;
  gpsBusy?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [composing, setComposing] = useState(false);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const resolved = resolveStation(value);
  const hits: StationHit[] = useMemo(() => {
    const h = searchStations(value);
    // Hide the list when the only suggestion is exactly what's typed.
    return h.length === 1 && h[0].name === resolved ? [] : h;
  }, [value, resolved]);
  const show = open && hits.length > 0;

  useEffect(() => setActive(0), [value]);

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (composing || e.nativeEvent.isComposing) return; // let the Korean IME finish the syllable
    if (e.key === "ArrowDown" && hits.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % hits.length);
    } else if (e.key === "ArrowUp" && hits.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter" && show) {
      e.preventDefault(); // pick instead of submitting the form
      pick(hits[active].name);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex h-[52px] flex-1 items-center gap-2 rounded-xl border bg-card pr-2 pl-3.5 transition-colors focus-within:border-foreground",
            invalid ? "border-destructive" : "border-border",
          )}
        >
          <input
            ref={inputRef}
            value={value}
            autoFocus={autoFocus}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={show}
            aria-controls={show ? listId : undefined}
            aria-activedescendant={show ? `${listId}-${active}` : undefined}
            aria-invalid={invalid || undefined}
            aria-label={`출발역 ${index + 1}`}
            placeholder={index === 0 ? "신촌" : index === 1 ? "잠실" : "출발역"}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            onChange={(e) => {
              onChange(e.target.value);
              setOpen(true);
            }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              setOpen(false);
              // Normalise aliases on blur: "홍대" → "홍대입구", "잠실역" → "잠실".
              if (resolved && resolved !== value) onChange(resolved);
            }}
            onKeyDown={onKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none focus-visible:outline-none placeholder:font-normal placeholder:text-muted-foreground/50"
          />
          {resolved && <LineBadges station={resolved} />}
          {onRemove && (
            <button type="button" onClick={onRemove} aria-label="출발역 삭제" className="grid size-8 place-items-center rounded-full text-muted-foreground active:bg-muted">
              <X className="size-4" />
            </button>
          )}
        </div>
        {onGps && (
          <button
            type="button"
            onClick={onGps}
            aria-label="내 위치로 찾기"
            className={cn("grid size-[52px] shrink-0 place-items-center rounded-xl border border-border bg-card active:bg-muted", gpsBusy && "animate-pulse")}
          >
            <LocateFixed className="size-5" />
          </button>
        )}
      </div>

      {show && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-[58px] z-30 max-h-80 overflow-y-auto rounded-xl border border-border bg-card py-1 shadow-[0_12px_32px_-12px_rgba(23,25,29,.35)]">
          {hits.map((h, i) => (
            <li
              key={h.name}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // pointerdown + preventDefault keeps focus in the input on touch and mouse, so blur can't eat the tap
              onPointerDown={(e) => {
                e.preventDefault();
                pick(h.name);
              }}
              onPointerEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5", i === active && "bg-muted")}
            >
              <StationNode station={h.name} size={14} />
              <span className="flex-1 text-[16px]">
                <Highlight text={h.name} match={h.match} />
              </span>
              <LineBadges station={h.name} size="xs" />
            </li>
          ))}
        </ul>
      )}
      {invalid && <p className="mt-1 pl-1 text-xs font-medium text-destructive">이 역을 찾을 수 없어요. 목록에서 골라 주세요</p>}
    </div>
  );
}

function Highlight({ text, match }: { text: string; match: [number, number] | null }) {
  if (!match) return <>{text}</>;
  const [a, b] = match;
  return (
    <>
      {text.slice(0, a)}
      <b className="font-bold">{text.slice(a, b)}</b>
      {text.slice(b)}
    </>
  );
}
