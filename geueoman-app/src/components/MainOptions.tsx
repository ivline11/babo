"use client";
import { useEffect, useState } from "react";
import { CalendarClock, ChevronDown, ChevronRight } from "lucide-react";
import { TAB_BY_ID, type AreaTabId } from "@/engine/area";
import type { AgeGroup, Budget, VibeQuery } from "@/engine/types";
import { resolveTarget } from "@/engine/time";
import type { FormState } from "@/lib/form";
import { HOLIDAYS, holidayName } from "@/lib/holidays";
import { formatClock, formatTarget, kstNow, useKstNow } from "@/lib/when";
import { cn } from "@/lib/utils";
import { Chip } from "./Chip";

type Set = (p: Partial<FormState>) => void;

/** The big buttons (checklist V6-1). "맛집·카페" covers both food and cafe; 더보기 opens the rest. */
type Big = { id: string; label: string; vibe: VibeQuery; also?: VibeQuery[]; picks: string[] };
const c = (tab: AreaTabId, ...subs: string[]) => subs.map((s) => `${tab}.${s}`);
// Order (owner feedback 2026-11-27: "남자가 만든 티가 난다"): what most groups pick first leads — 데이트 · 맛집·카페 ·
// 놀거리, then 술; 더보기 opens with 쇼핑 · 문화 · 체험. Chips lead with 디저트·브런치, 와인바·칵테일, 팝업·소품샵, 전시·공방.
const MAIN: Big[] = [
  { id: "any", label: "아무거나", vibe: "any", picks: [] },
  { id: "date", label: "데이트", vibe: "date", picks: [...c("culture", "exhibit"), ...c("exp", "craft", "photo"), ...c("shop", "popup"), ...c("culture", "cinema"), ...c("indoor", "escape"), ...c("outdoor", "walk")] },
  { id: "food", label: "맛집·카페", vibe: "food", also: ["cafe"], picks: [...c("cafe", "dessert", "bakery", "theme"), ...c("food", "brunch", "western", "japanese", "korean", "meat", "chinese"), ...c("cafe", "large")] },
  { id: "play", label: "놀거리", vibe: "play", picks: c("indoor", "escape", "board", "karaoke", "comic", "claw", "arcade", "vr") },
  { id: "drink", label: "술", vibe: "drink", picks: c("drink", "wine", "izakaya", "whisky", "craft", "pocha", "hof") },
];
const MORE: Big[] = [
  { id: "shop", label: "쇼핑", vibe: "shop", picks: c("shop", "popup", "props", "vintage", "select", "beauty", "gacha", "dept") },
  { id: "culture", label: "문화", vibe: "culture", picks: c("culture", "exhibit", "gallery", "cinema", "stage") },
  { id: "exp", label: "체험", vibe: "exp", picks: c("exp", "craft", "photo", "fortune", "animal", "nail", "spa") },
  { id: "walk", label: "야외", vibe: "walk", picks: c("outdoor", "walk", "park", "view", "market") },
  { id: "sport", label: "운동", vibe: "sport", picks: c("sport", "climbing", "bowling", "pingpong", "screenball", "billiards") },
];
const ALL = [...MAIN, ...MORE];
/** The same options, flat (results screen header): one vocabulary everywhere. */
export const VIBE_OPTIONS: { id: string; label: string; vibe: VibeQuery; also?: VibeQuery[] }[] = ALL.map(({ id, label, vibe, also }) => ({ id, label, vibe, also }));
const bigOf = (v: VibeQuery) => ALL.find((b) => b.vibe === v || b.also?.includes(v)) ?? MAIN[0];

const pickLabel = (k: string) => {
  const [tab, sub] = k.split(".");
  return TAB_BY_ID.get(tab as AreaTabId)?.subs.find((s) => s.id === sub)?.label ?? k;
};

/** 뭐할까: big buttons, then optional detail chips under the chosen one (up to 3). */
export function VibePicker({ f, set }: { f: FormState; set: Set }) {
  const teen = f.age === "10";
  const big = bigOf(f.vibe);
  const [more, setMore] = useState(() => MORE.some((b) => b.id === big.id));
  const picks = f.picks ?? [];
  const main = MAIN.filter((b) => !(teen && b.id === "drink"));

  const choose = (b: Big) => set({ vibe: b.vibe, picks: [] });
  const toggle = (k: string) => {
    const tab = k.split(".")[0];
    let next = picks.includes(k) ? picks.filter((x) => x !== k) : [...picks, k];
    // 맛집·카페: one kind of food and one kind of café (a route has one meal and one café).
    if (big.id === "food" && !picks.includes(k)) next = next.filter((x) => x === k || x.split(".")[0] !== tab);
    next = next.slice(-3);
    const vibe = big.id === "food" ? (next.length && next.every((x) => x.startsWith("cafe.")) ? "cafe" : "food") : f.vibe;
    set({ picks: next, vibe });
  };

  const btn = (b: Big, on: boolean, small = false) => (
    <button
      key={b.id}
      type="button"
      aria-pressed={on}
      onClick={() => choose(b)}
      className={cn(
        "rounded-2xl font-bold transition-colors",
        small ? "h-11 text-[14px]" : "h-14 text-[15px]",
        on ? "bg-pick text-pick-foreground ring-1 ring-pick-border" : "bg-card text-foreground active:bg-muted",
      )}
    >
      {b.label}
    </button>
  );

  return (
    <section aria-labelledby="vibe-h">
      <h2 id="vibe-h" className="mb-2.5 text-[14px] font-bold">
        뭐할까
      </h2>
      <div className="grid grid-cols-3 gap-2">
        {main.map((b) => btn(b, big.id === b.id))}
        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
          className={cn(
            "flex h-14 items-center justify-center gap-1 rounded-2xl text-[15px] font-bold",
            MORE.some((b) => b.id === big.id) && !more ? "bg-pick text-pick-foreground ring-1 ring-pick-border" : "bg-card active:bg-muted",
          )}
        >
          {MORE.some((b) => b.id === big.id) && !more ? big.label : "더보기"}
          <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} />
        </button>
      </div>
      {more && <div className="mt-2 grid grid-cols-5 gap-1.5">{MORE.map((b) => btn(b, big.id === b.id, true))}</div>}
      {big.picks.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[12px] text-muted-foreground">끌리는 게 있으면 골라요 (안 골라도 돼요)</p>
          <div className="flex flex-wrap gap-1.5">
            {big.picks.map((k) => (
              <Chip key={k} active={picks.includes(k)} onClick={() => toggle(k)}>
                {pickLabel(k)}
              </Chip>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const WHEN = [
  { value: "weekday_day", label: "평일 낮" },
  { value: "weekday_eve", label: "평일 저녁" },
  { value: "weekend_day", label: "주말 낮" },
  { value: "weekend_eve", label: "주말 저녁" },
] as const;
const BUDGET = [
  { value: "any", label: "상관없음" },
  { value: 2, label: "2~5만" },
  { value: 3, label: "5~10만" },
  { value: 4, label: "10~20만" },
  { value: 5, label: "20만 이상" },
] as const;
const AGE = [
  { value: "", label: "상관없음" },
  { value: "10", label: "10대" },
  { value: "20", label: "20대" },
  { value: "30", label: "30대" },
  { value: "40+", label: "40대+" },
] as const;

function whenText(f: FormState): string {
  if (f.when === "custom" && f.at) return `${Number(f.at.slice(5, 7))}/${Number(f.at.slice(8, 10))} ${f.at.slice(11, 16)}`;
  return WHEN.find((w) => w.value === f.when)?.label ?? "지금";
}

/**
 * 뭐할까 · 언제 · 예산 · 나잇대 folded into one line; tapping it opens one sheet with all of them (owner 2026-11-26: the
 * first screen is just the departures and this line).
 */
export function SettingsLine({ f, set }: { f: FormState; set: Set }) {
  const [open, setOpen] = useState(false);
  const budget = BUDGET.find((b) => b.value === f.budget)?.label ?? "상관없음";
  const age = AGE.find((a) => a.value === (f.age ?? ""))?.label ?? "상관없음";
  const vibe = VIBE_OPTIONS.find((o) => o.vibe === f.vibe || o.also?.includes(f.vibe))?.label ?? "아무거나";
  const picks = (f.picks ?? []).map((k) => pickLabel(k).split("·")[0]);
  const what = picks.length ? `${vibe}(${picks.join("·")})` : vibe;
  const parts = [what, whenText(f), f.budget === "any" ? "예산 상관없음" : `인당 ${budget}`, f.age ? age : "누구나"];
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl bg-card px-4 py-2.5 text-left active:bg-muted"
      >
        <span className="min-w-0">
          <span className="block text-[12px] text-muted-foreground">뭐할까 · 언제 · 예산 · 나잇대</span>
          <span className="block truncate text-[14px] font-semibold">{parts.join(" · ")}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="뭐할까 · 언제 · 예산 · 나잇대">
          <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[28px] bg-background">
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-foreground/15" aria-hidden />
            {/* 뭐할까 → 언제 → 누구랑 → 예산: what people change most first, budget (rarely changed) last. */}
            <div className="space-y-6 overflow-y-auto px-5 pt-4 pb-4">
              <VibePicker f={f} set={set} />
              <Field title="언제">
                <WhenPicker f={f} set={set} />
              </Field>
              <Field title="나잇대">
                <Pills
                  options={[...AGE]}
                  value={f.age ?? ""}
                  onChange={(a) =>
                    set({
                      age: (a || undefined) as AgeGroup | undefined,
                      // 10대 never get drinks: 술 becomes 아무거나.
                      ...(a === "10" && f.vibe === "drink" ? { vibe: "any", picks: [] } : {}),
                    })
                  }
                />
              </Field>
              <Field title="예산" hint="1인 기준">
                <Pills options={[...BUDGET]} value={f.budget === 1 ? 2 : f.budget} onChange={(budget: Budget) => set({ budget })} />
              </Field>
            </div>
            <div className="shrink-0 border-t border-border bg-background px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button type="button" onClick={() => setOpen(false)} className="h-12 w-full rounded-2xl bg-primary text-[15px] font-bold text-primary-foreground active:opacity-90">
                확인
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** A sheet section: its title on top (no left label column), then the choices. */
function Field({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 text-[14px] font-bold">
        {title}
        {hint && <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">{hint}</span>}
      </h3>
      {children}
    </section>
  );
}

/** One row of choices as pills. */
function Pills<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Chip key={String(o.value)} active={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

/**
 * 언제: 지금 (with a live clock) or a preset slot; a collapsible detail row sets an exact date and time.
 * Presets show the concrete date they resolve to, so "평일 저녁" is never ambiguous.
 */
function WhenPicker({ f, set }: { f: FormState; set: Set }) {
  const now = useKstNow();
  const [open, setOpen] = useState(f.when === "custom");
  const preset = f.when !== "now" && f.when !== "custom" ? f.when : null;
  const resolved = now && f.when !== "now" ? resolveTarget(f.when, f.at, now, HOLIDAYS) : null;
  const base = now ?? kstNow();
  const date = f.when === "custom" && f.at ? f.at.slice(0, 10) : base.date;
  const time = f.when === "custom" && f.at ? f.at.slice(11, 16) : `${String(Math.min(23, base.hour + 1)).padStart(2, "0")}:00`;
  const setCustom = (d: string, t: string) => d && t && set({ when: "custom", at: `${d}T${t}` });

  return (
    <div>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          <Chip active={f.when === "now"} onClick={() => set({ when: "now", at: undefined })} ariaLabel="지금">
            지금
            {f.when === "now" && now && (
              <span className="ml-1.5 border-l border-current/25 pl-1.5 text-[12px] font-semibold tabular-nums" aria-live="polite">
                {formatClock(now.hour, now.minute)}
              </span>
            )}
          </Chip>
          {WHEN.map((w) => (
            <Chip key={w.value} active={preset === w.value} onClick={() => set({ when: w.value, at: undefined })}>
              {w.label}
            </Chip>
          ))}
        </div>
        {resolved && (
          <p className="pl-0.5 text-[12px] font-medium text-foreground/75">
            {formatTarget(resolved)} 기준
            {resolved.holiday && ` · ${holidayName(resolved.date) ?? "공휴일"}`}
          </p>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex items-center gap-1 pl-0.5 text-[12px] font-medium text-muted-foreground"
        >
          <CalendarClock className="size-3.5" /> 날짜·시간 직접 고르기
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
        {open && (
          <div className={cn("flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5", f.when === "custom" ? "border-foreground" : "border-border")}>
            <input
              type="date"
              aria-label="날짜"
              value={date}
              min={base.date}
              onChange={(e) => setCustom(e.target.value, time)}
              className="h-10 rounded-lg bg-muted px-2.5 text-[14px] font-semibold tabular-nums"
            />
            <input
              type="time"
              aria-label="시각"
              step={600}
              value={time}
              onChange={(e) => setCustom(date, e.target.value)}
              className="h-10 rounded-lg bg-muted px-2.5 text-[14px] font-semibold tabular-nums"
            />
            {f.when !== "custom" && (
              <button type="button" onClick={() => setCustom(date, time)} className="h-10 rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground">
                이 시간으로
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
