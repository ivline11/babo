"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { RotateCcw } from "lucide-react";
import { resolveTarget } from "@/engine/time";
import type { FormState } from "@/lib/form";
import { HOLIDAYS } from "@/lib/holidays";
import { kstNow, useKstNow } from "@/lib/when";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * 언제: one date field and a small 24-hour clock to drag, 1-minute steps (owner 2026-12-08). Both start at now; changing
 * either sets that moment and "지금" goes back. Old links (평일 저녁 …) show the moment they resolve to.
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

  return (
    // Below 375 px the date was cut ("2026. 12. 0"): it takes its own line there, the clock and 지금 go underneath.
    <div className="flex flex-wrap items-center gap-1.5">
      <input
        type="date"
        aria-label="날짜"
        value={date}
        min={base.date}
        onChange={(e) => setAt(e.target.value, hour, minute)}
        className={cn("h-11 min-w-0 basis-full rounded-xl border bg-card px-3 text-[14px] font-semibold tabular-nums min-[375px]:flex-1 min-[375px]:basis-0", border)}
      />
      <div role="group" aria-label="시각" className={cn("relative flex h-[86px] w-28 shrink-0 items-center justify-center gap-1 rounded-xl border bg-card max-[374px]:flex-1", border)}>
        <div aria-hidden className="pointer-events-none absolute inset-x-1.5 top-1/2 h-7 -translate-y-1/2 rounded-lg bg-pick" />
        <Wheel label="시" values={HOURS} value={hour} onChange={(h) => setAt(date, h, minute)} />
        <span aria-hidden className="relative font-bold">
          :
        </span>
        <Wheel label="분" values={MINUTES} value={minute} onChange={(m) => setAt(date, hour, m)} />
      </div>
      {picked && (
        <button
          type="button"
          onClick={() => set({ when: "now", at: undefined })}
          className="flex h-11 shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 text-[12px] font-semibold text-muted-foreground active:bg-muted"
        >
          <RotateCcw className="size-3.5" /> 지금
        </button>
      )}
    </div>
  );
}

/** Height of one number; three show at a time (84 px in all, so the column is still easy to grab). */
const ROW = 28;

/**
 * One column of the clock: a snapping list the finger (native scroll) or the mouse (drag, wheel, click) turns; the row in
 * the middle is the value, reported while it turns so closing the sheet right after a flick loses nothing. Arrow keys work too.
 */
function Wheel({ label, values, value, onChange }: { label: string; values: number[]; value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const turning = useRef(false);
  const still = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<{ y: number; top: number; moved: boolean } | null>(null);
  const at = Math.max(0, values.indexOf(value));
  const latest = useRef({ at, onChange });
  latest.current = { at, onChange };

  // Follow the value when it changes from outside (지금, a new minute), never while the wheel is being turned.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !turning.current && Math.round(el.scrollTop / ROW) !== at) el.scrollTop = at * ROW;
  }, [at]);
  useEffect(() => () => clearTimeout(still.current), []);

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
    // The click that ends a drag must not pick the row under the mouse.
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
        const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 3, PageUp: -3 }[e.key];
        if (step) {
          e.preventDefault();
          go(at + step, "instant");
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
        e.currentTarget.scrollTop = d.top - (e.clientY - d.y);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="relative h-full w-9 cursor-grab snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-xl select-none [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
    >
      <div style={{ height: ROW }} aria-hidden />
      {values.map((v, i) => (
        <div
          key={v}
          aria-hidden
          onClick={() => !drag.current?.moved && go(i)}
          style={{ height: ROW }}
          className={cn("grid snap-center place-items-center tabular-nums transition-colors", i === at ? "text-[16px] font-bold text-pick-foreground" : "text-[13px] text-muted-foreground/60")}
        >
          {pad(v)}
        </div>
      ))}
      <div style={{ height: ROW }} aria-hidden />
    </div>
  );
}
