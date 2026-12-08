"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronsUpDown, RotateCcw } from "lucide-react";
import { resolveTarget } from "@/engine/time";
import type { FormState } from "@/lib/form";
import { HOLIDAYS } from "@/lib/holidays";
import { formatTarget, kstNow, useKstNow } from "@/lib/when";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * 언제 (owner 2026-12-08): a date field and, the same size, the time ("15 : 32", 24-hour). Tapping the time floats a
 * see-through clock over it to drag, 1-minute steps. Both start at now; changing either sets that moment and "지금" goes
 * back. Old links (평일 저녁 …) show the moment they resolve to.
 */
export function WhenPicker({ f, set }: { f: FormState; set: (p: Partial<FormState>) => void }) {
  const now = useKstNow();
  const base = now ?? kstNow();
  const custom = f.when === "custom" && !!f.at;
  const legacy = !custom && f.when !== "now" ? resolveTarget(f.when, undefined, base, HOLIDAYS) : null;
  const picked = custom || !!legacy;
  const date = custom ? f.at!.slice(0, 10) : (legacy?.date ?? base.date);
  const [hour, minute] = custom ? f.at!.slice(11, 16).split(":").map(Number) : legacy ? [legacy.hour, legacy.minute] : [base.hour, base.minute];
  const setAt = (d: string, h: number, m: number) => d && set({ when: "custom", at: `${d}T${pad(h)}:${pad(m)}` });
  const border = picked ? "border-pick-border" : "border-border";
  const field = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    // Below 375 px the three don't fit side by side: the date takes its own line, the time and 지금 go underneath.
    <div className="flex flex-wrap items-center gap-1.5">
      {/* The date in our own type, like every other choice; the phone's date field lies over it, invisible, and opens its calendar. */}
      <div
        className={cn(
          "relative flex h-11 min-w-0 basis-full items-center justify-center gap-2 rounded-xl border bg-card text-[13px] font-semibold tabular-nums focus-within:ring-2 focus-within:ring-foreground/30 min-[375px]:flex-1 min-[375px]:basis-0",
          border,
        )}
      >
        <span aria-hidden className="truncate">
          {date.slice(0, 4) !== base.date.slice(0, 4) && `${date.slice(0, 4)}년 `}
          {formatTarget({ date, weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), hour, minute }, false)}
        </span>
        <CalendarDays aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          type="date"
          aria-label="날짜"
          value={date}
          min={base.date}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker();
            } catch {
              /* browsers without showPicker open it themselves */
            }
          }}
          onChange={(e) => setAt(e.target.value, hour, minute)}
          className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
        />
      </div>
      <button
        ref={field}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`시각 ${pad(hour)}:${pad(minute)}, 눌러서 바꾸기`}
        onClick={() => setOpen(true)}
        className={cn("flex h-11 w-28 shrink-0 items-center justify-center gap-2 rounded-xl border bg-card text-[13px] font-semibold tabular-nums active:bg-muted max-[374px]:flex-1", border)}
      >
        {pad(hour)} : {pad(minute)}
        <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
      {picked && (
        <button
          type="button"
          onClick={() => set({ when: "now", at: undefined })}
          className="flex h-11 shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 text-[13px] font-semibold text-muted-foreground active:bg-muted"
        >
          <RotateCcw className="size-3.5" /> 지금
        </button>
      )}
      {open && (
        <ClockPopup
          anchor={field}
          hour={hour}
          minute={minute}
          onHour={(h) => setAt(date, h, minute)}
          onMinute={(m) => setAt(date, hour, m)}
          onClose={() => {
            setOpen(false);
            field.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}

/** Height of one number; three show: the chosen one over the button, one above and one below it. */
const ROW = 34;
const POP = { h: ROW * 3, edge: 8 };

/**
 * The clock, as wide as the time field (owner: no bigger than the button), its middle row on top of it. In a portal: the sheet scrolls and is transformed, so
 * anything inside it would be cut off or misplaced. The value changes while turning; a tap anywhere else just closes it.
 */
function ClockPopup({
  anchor,
  hour,
  minute,
  onHour,
  onMinute,
  onClose,
}: {
  anchor: React.RefObject<HTMLButtonElement | null>;
  hour: number;
  minute: number;
  onHour: (h: number) => void;
  onMinute: (m: number) => void;
  onClose: () => void;
}) {
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      setPos({
        left: r.left,
        width: r.width,
        top: Math.max(POP.edge, Math.min(r.top + r.height / 2 - POP.h / 2, window.innerHeight - POP.h - POP.edge)),
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor]);
  useEffect(() => {
    // Before the sheet's own Escape handler: Escape (or Enter) closes the clock, not the whole sheet.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "Enter") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  if (!pos) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="시각 고르기">
      <button type="button" aria-label="시계 닫기" onClick={onClose} className="absolute inset-0 size-full cursor-default bg-black/10" />
      <div
        style={{ ...pos, height: POP.h }}
        className="animate-pop-in absolute flex items-center justify-center overflow-hidden rounded-xl bg-card/70 shadow-[0_16px_40px_-12px_rgba(42,39,50,.45)] ring-1 ring-white/60 backdrop-blur-xl"
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-1 top-1/2 h-[34px] -translate-y-1/2 rounded-lg bg-pick/80" />
        <Wheel label="시" values={HOURS} value={hour} onChange={onHour} autoFocus />
        <span aria-hidden className="relative text-[13px] font-semibold text-pick-foreground">
          :
        </span>
        <Wheel label="분" values={MINUTES} value={minute} onChange={onMinute} />
      </div>
    </div>,
    document.body,
  );
}

/** A mouse drag turns a little faster than the hand moves (a finger can flick, a mouse can't). */
const MOUSE_GAIN = 2;

/**
 * One column of the clock: a snapping list the finger (native scroll) or the mouse (drag, wheel, click on a number) turns.
 * The middle row is the value, reported while it turns so closing right after a flick loses nothing. Arrow keys work too.
 */
function Wheel({ label, values, value, onChange, autoFocus }: { label: string; values: number[]; value: number; onChange: (v: number) => void; autoFocus?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const turning = useRef(false);
  const still = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<{ y: number; top: number; moved: boolean } | null>(null);
  const at = Math.max(0, values.indexOf(value));
  const latest = useRef({ at, onChange });
  latest.current = { at, onChange };

  // Follow the value when it changes from outside (a new minute), never while the wheel is being turned.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !turning.current && Math.round(el.scrollTop / ROW) !== at) el.scrollTop = at * ROW;
  }, [at]);
  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: true });
    return () => clearTimeout(still.current);
  }, [autoFocus]);

  const onScroll = () => {
    const el = ref.current!;
    turning.current = true;
    clearTimeout(still.current);
    still.current = setTimeout(() => {
      turning.current = false;
    }, 160);
    const i = Math.min(values.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
    if (i !== latest.current.at) latest.current.onChange(values[i]);
  };
  const go = (i: number, behavior: ScrollBehavior = "smooth") => ref.current?.scrollTo({ top: Math.min(values.length - 1, Math.max(0, i)) * ROW, behavior });
  const endDrag = () => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    el.style.scrollSnapType = "";
    if (d.moved) go(Math.round(el.scrollTop / ROW));
    // The click that ends a drag must not pick the number under the mouse.
    setTimeout(() => {
      drag.current = null;
    }, 0);
  };

  return (
    <div
      ref={ref}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={values[0]}
      aria-valuemax={values[values.length - 1]}
      aria-valuenow={value}
      aria-valuetext={`${value}${label}`}
      onScroll={onScroll}
      onKeyDown={(e) => {
        const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key];
        if (step) {
          e.preventDefault();
          const i = Math.min(values.length - 1, Math.max(0, at + step));
          go(i, "instant");
          onChange(values[i]); // not via the scroll event: closing right after the key must keep it
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        drag.current = { y: e.clientY, top: e.currentTarget.scrollTop, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || e.buttons === 0) return;
        if (!d.moved && Math.abs(e.clientY - d.y) < 4) return;
        if (!d.moved) {
          d.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.style.scrollSnapType = "none";
        }
        e.currentTarget.scrollTop = d.top - (e.clientY - d.y) * MOUSE_GAIN;
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="relative h-full w-11 cursor-grab snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none select-none [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
    >
      <div style={{ height: ROW }} aria-hidden />
      {values.map((v, i) => (
        <div
          key={v}
          aria-hidden
          onClick={() => !drag.current?.moved && go(i)}
          style={{ height: ROW }}
          className={cn("grid snap-center place-items-center tabular-nums", i === at ? "text-[13px] font-semibold text-pick-foreground" : "text-[13px] font-semibold text-foreground/40")}
        >
          {pad(v)}
        </div>
      ))}
      <div style={{ height: ROW }} aria-hidden />
    </div>
  );
}
