"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { CalendarDays } from "lucide-react";
import { resolveTarget } from "@/engine/time";
import type { FormState } from "@/lib/form";
import { HOLIDAYS } from "@/lib/holidays";
import { addDays, kstNow, thisWeekend, useKstNow, WEEKDAY, weekdayOf } from "@/lib/when";
import { cn } from "@/lib/utils";

const DAYS = 14;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 10, 20, 30, 40, 50];
const pad = (n: number) => String(n).padStart(2, "0");

const pickStyle = (on: boolean) => (on ? "border-pick-border bg-pick text-pick-foreground" : "border-border bg-card text-foreground active:bg-muted");

/**
 * 언제 (feedback 2.3): 지금 · 오늘 · 내일 · 이번 주말, the next 14 days in a row with a calendar for later, and a 24-hour
 * wheel to drag. 지금 stays the default; touching a day or the wheel sets that moment. Old links (평일 저녁 …) show the
 * moment they resolve to.
 */
export function WhenPicker({ f, set }: { f: FormState; set: (p: Partial<FormState>) => void }) {
  const now = useKstNow();
  const base = now ?? kstNow();
  const custom = f.when === "custom" && !!f.at;
  const legacy = !custom && f.when !== "now" ? resolveTarget(f.when, undefined, base, HOLIDAYS) : null;
  const isNow = !custom && !legacy;
  const date = custom ? f.at!.slice(0, 10) : (legacy?.date ?? base.date);
  const [hour, minute] = custom ? f.at!.slice(11, 16).split(":").map(Number) : legacy ? [legacy.hour, legacy.minute] : [base.hour, base.minute];
  const m10 = Math.floor(minute / 10) * 10;
  const setAt = (d: string, h: number, m: number) => set({ when: "custom", at: `${d}T${pad(h)}:${pad(m)}` });

  const days = Array.from({ length: DAYS }, (_, i) => addDays(base.date, i));
  const later = !isNow && !days.includes(date);
  const quick: [string, string][] = [
    ["오늘", base.date],
    ["내일", addDays(base.date, 1)],
    ["이번 주말", thisWeekend(base.date)],
  ];
  const quickOn = isNow ? "지금" : quick.find(([, d]) => d === date)?.[0];

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          aria-pressed={isNow}
          onClick={() => set({ when: "now", at: undefined })}
          className={cn("h-11 rounded-xl border text-[13px] font-semibold transition-colors", pickStyle(isNow))}
        >
          지금
        </button>
        {quick.map(([label, d]) => (
          <button
            key={label}
            type="button"
            aria-pressed={quickOn === label}
            onClick={() => setAt(d, hour, m10)}
            className={cn("h-11 rounded-xl border text-[13px] font-semibold transition-colors", pickStyle(quickOn === label))}
          >
            {label}
          </button>
        ))}
      </div>

      {/* A row to swipe on touch; with a mouse all 14 days show at once (two weeks), so nothing scrolls or unfolds over the clock. */}
      <div
        role="group"
        aria-label="날짜"
        className="-mx-5 flex gap-1.5 overflow-x-auto overscroll-x-contain px-5 pb-1 [scrollbar-width:none] [@media(pointer:fine)]:mx-0 [@media(pointer:fine)]:grid [@media(pointer:fine)]:grid-cols-7 [@media(pointer:fine)]:overflow-visible [@media(pointer:fine)]:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {days.map((d) => {
          const on = !isNow && d === date;
          const wd = weekdayOf(d);
          const [, m, day] = d.split("-").map(Number);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              aria-label={`${m}월 ${day}일 ${WEEKDAY[wd]}요일`}
              onClick={() => setAt(d, hour, m10)}
              className={cn("flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl border transition-colors [@media(pointer:fine)]:w-auto", pickStyle(on))}
            >
              <span className={cn("text-[11px]", !on && (wd === 0 || HOLIDAYS.has(d) ? "text-destructive" : "text-muted-foreground"))}>{WEEKDAY[wd]}</span>
              <span className="text-[15px] leading-tight font-bold tabular-nums">{day === 1 ? `${m}/1` : day}</span>
            </button>
          );
        })}
        <label className={cn("relative flex h-14 w-14 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border transition-colors [@media(pointer:fine)]:col-span-7 [@media(pointer:fine)]:h-10 [@media(pointer:fine)]:w-auto [@media(pointer:fine)]:flex-row [@media(pointer:fine)]:gap-1.5", pickStyle(later))}>
          <CalendarDays className="size-4" aria-hidden />
          <span className="text-[11px] font-semibold tabular-nums">{later ? `${Number(date.slice(5, 7))}/${Number(date.slice(8))}` : "더 나중"}</span>
          <input
            type="date"
            aria-label="달력에서 날짜 고르기"
            value={later ? date : ""}
            min={base.date}
            onClick={(e) => {
              // The field is invisible: open its calendar wherever it is clicked (not every browser has showPicker).
              try {
                e.currentTarget.showPicker();
              } catch {
                /* the browser opens it itself */
              }
            }}
            onChange={(e) => e.target.value >= base.date && setAt(e.target.value, hour, m10)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>

      <div role="group" aria-label="시각" className={cn("relative flex items-center justify-center gap-3 rounded-2xl border bg-card transition-colors", isNow ? "border-border" : "border-pick-border")}>
        <div aria-hidden className="pointer-events-none absolute inset-x-3 top-1/2 h-11 -translate-y-1/2 rounded-xl bg-pick" />
        <Wheel label="시" values={HOURS} value={hour} onChange={(h) => setAt(date, h, m10)} />
        <span aria-hidden className="relative text-xl font-bold">
          :
        </span>
        <Wheel label="분" values={MINUTES} value={m10} onChange={(m) => setAt(date, hour, m)} />
      </div>
    </div>
  );
}

const ROW = 44;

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
      className="relative h-[132px] w-20 cursor-grab snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-xl select-none [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
    >
      <div style={{ height: ROW }} aria-hidden />
      {values.map((v, i) => (
        <div
          key={v}
          aria-hidden
          onClick={() => !drag.current?.moved && go(i)}
          style={{ height: ROW }}
          className={cn("grid snap-center place-items-center tabular-nums transition-colors", i === at ? "text-[22px] font-bold text-pick-foreground" : "text-[17px] text-muted-foreground/60")}
        >
          {pad(v)}
        </div>
      ))}
      <div style={{ height: ROW }} aria-hidden />
    </div>
  );
}
