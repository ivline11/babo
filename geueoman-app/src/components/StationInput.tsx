"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LocateFixed, X } from "lucide-react";
import { LINE_COLORS, LINE_SHORT, LINE_STATIONS, lineColor, resolveStation, searchStations } from "@/lib/lines";
import { cn } from "@/lib/utils";
import { LineBadges, StationNode } from "./Line";

type Row = { kind: "station"; name: string; match: [number, number] | null } | { kind: "line"; line: string };

/**
 * Station combobox, searched locally over the 640-station index.
 * - Empty field: browse by line (호선 → that line's stations in route order).
 * - Typing: prefix, contains, alias (홍대 → 홍대입구) and 초성 (ㅅㅊ → 신촌); the list stays open even on an exact name.
 * - Keyboard ↑ ↓ Enter Esc; IME-safe; touch-safe (selection on pointerdown keeps focus).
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
  const [browseLine, setBrowseLine] = useState<string | null>(null);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  const resolved = resolveStation(value);
  const typing = value.trim().length > 0;
  const rows: Row[] = useMemo(() => {
    if (typing) return searchStations(value).map((h) => ({ kind: "station" as const, name: h.name, match: h.match }));
    if (browseLine) return (LINE_STATIONS.get(browseLine) ?? []).map((name) => ({ kind: "station" as const, name, match: null }));
    return Object.keys(LINE_COLORS).filter((l) => LINE_STATIONS.has(l)).map((line) => ({ kind: "line" as const, line }));
  }, [value, typing, browseLine]);
  const show = open && rows.length > 0;

  useEffect(() => setActive(0), [value, browseLine]);
  useEffect(() => {
    if (!typing) return;
    setBrowseLine(null);
  }, [typing]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = (r: Row) => {
    if (r.kind === "line") {
      setBrowseLine(r.line);
      listRef.current?.scrollTo({ top: 0 });
      return;
    }
    onChange(r.name);
    setOpen(false);
    setBrowseLine(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (composing || e.nativeEvent.isComposing) return; // let the Korean IME finish the syllable
    if (e.key === "ArrowDown" && rows.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % rows.length);
    } else if (e.key === "ArrowUp" && rows.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + rows.length) % rows.length);
    } else if (e.key === "Enter" && show) {
      e.preventDefault(); // pick instead of submitting the form
      choose(rows[active]);
    } else if (e.key === "Escape") {
      if (browseLine) setBrowseLine(null);
      else setOpen(false);
    } else if (e.key === "Backspace" && !typing && browseLine) {
      setBrowseLine(null);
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
            onClick={() => setOpen(true)}
            onBlur={() => {
              setOpen(false);
              setBrowseLine(null);
              // Normalise aliases on blur: "홍대" → "홍대입구", "잠실역" → "잠실".
              if (resolved && resolved !== value) onChange(resolved);
            }}
            onKeyDown={onKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground/50 focus-visible:outline-none"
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
        <div className="absolute inset-x-0 top-[58px] z-30 overflow-hidden rounded-xl border border-border bg-card shadow-[0_12px_32px_-12px_rgba(23,25,29,.35)]">
          {!typing && (
            <div className="flex h-10 items-center gap-1.5 border-b border-border px-2 text-[13px] font-semibold text-muted-foreground">
              {browseLine ? (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setBrowseLine(null);
                  }}
                  className="flex items-center gap-1 rounded-md px-1.5 py-1 active:bg-muted"
                >
                  <ChevronLeft className="size-4" /> 호선 목록
                  <span className="ml-1 rounded-full px-1.5 text-[11px] font-bold text-white" style={{ background: lineColor(browseLine) }}>
                    {browseLine}
                  </span>
                </button>
              ) : (
                <span className="px-1.5">호선에서 고르기</span>
              )}
            </div>
          )}
          <ul ref={listRef} id={listId} role="listbox" className="max-h-[min(22rem,55dvh)] overflow-y-auto overscroll-contain py-1">
            {rows.map((r, i) => (
              <li
                key={r.kind === "line" ? `L:${r.line}` : r.name}
                id={`${listId}-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === active}
                // pointerdown + preventDefault keeps focus in the input on touch and mouse, so blur can't eat the tap
                onPointerDown={(e) => {
                  e.preventDefault();
                  choose(r);
                }}
                onPointerEnter={() => setActive(i)}
                className={cn("flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5", i === active && "bg-muted")}
              >
                {r.kind === "line" ? (
                  <>
                    <span
                      className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full px-1.5 text-[12px] font-bold text-white"
                      style={{ background: lineColor(r.line) }}
                    >
                      {LINE_SHORT[r.line] ?? r.line}
                    </span>
                    <span className="flex-1 text-[16px]">{r.line}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{LINE_STATIONS.get(r.line)?.length}개 역</span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </>
                ) : (
                  <>
                    {browseLine ? <RouteDot color={lineColor(browseLine)} first={i === 0} last={i === rows.length - 1} /> : <StationNode station={r.name} size={14} />}
                    <span className="flex-1 text-[16px]">
                      <Highlight text={r.name} match={r.match} />
                    </span>
                    <LineBadges station={r.name} size="xs" />
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {invalid && <p className="mt-1 pl-1 text-xs font-medium text-destructive">이 역을 찾을 수 없어요. 목록에서 골라 주세요</p>}
    </div>
  );
}

/** Station dot on a continuous line, so a browsed line reads like a line map. */
function RouteDot({ color, first, last }: { color: string; first: boolean; last: boolean }) {
  return (
    <span aria-hidden className="relative -my-2.5 flex w-3.5 shrink-0 justify-center self-stretch">
      <span className="absolute w-[3px]" style={{ background: color, top: first ? "50%" : 0, bottom: last ? "50%" : 0 }} />
      <span className="relative my-auto size-3 rounded-full border-[3px] bg-card" style={{ borderColor: color }} />
    </span>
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
