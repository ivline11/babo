"use client";
import { useEffect, useState } from "react";
import { ChevronRight, RotateCcw } from "lucide-react";
import type { Companion, VibeQuery } from "@/engine/types";
import { resolveTarget } from "@/engine/time";
import { AGE_CHOICES, AGE_LABEL, type AgeChoice, type FormState } from "@/lib/form";
import { HOLIDAYS } from "@/lib/holidays";
import { formatTarget, kstNow, useKstNow } from "@/lib/when";
import { cn } from "@/lib/utils";

type Set = (p: Partial<FormState>) => void;

/**
 * 뭐할까 (2026-11-27): one list, no 더보기, every choice the same size with a short example so 놀거리 / 체험 / 문화
 * aren't guesswork. Order: what most groups browse first (쇼핑 · 카페 · 맛집 · 문화 · 체험), then the rest. Nothing
 * picked = 아무거나. 데이트 is no longer here: it is 누구랑 = 연인.
 */
const WHAT: { vibe: VibeQuery; label: string; emoji: string; eg: string }[] = [
  { vibe: "shop", label: "쇼핑", emoji: "🛍️", eg: "백화점·쇼핑몰" },
  { vibe: "cafe", label: "카페", emoji: "☕", eg: "디저트·베이커리" },
  { vibe: "food", label: "맛집", emoji: "🍽️", eg: "브런치·한식·양식" },
  { vibe: "culture", label: "문화", emoji: "🖼️", eg: "영화·전시·공연" },
  { vibe: "exp", label: "체험", emoji: "🎨", eg: "사진관·공방" },
  { vibe: "play", label: "놀거리", emoji: "🎲", eg: "노래방·방탈출" },
  { vibe: "walk", label: "야외", emoji: "🌳", eg: "공원·산책" },
  { vibe: "drink", label: "술", emoji: "🍷", eg: "와인바·이자카야" },
  { vibe: "sport", label: "운동", emoji: "🏃", eg: "클라이밍·볼링" },
];
const WHO: { value: Companion; label: string; emoji: string }[] = [
  { value: "friends", label: "친구", emoji: "🙌" },
  { value: "couple", label: "연인", emoji: "💞" },
  { value: "work", label: "동료·모임", emoji: "👥" },
  { value: "family", label: "가족", emoji: "🏡" },
];
export const COMPANION_LABEL: Record<Companion, string> = { friends: "친구", couple: "연인", work: "동료·모임", family: "가족" };

/** The same vocabulary on the results screen: 아무거나 + the list above. */
export const VIBE_OPTIONS: { id: string; label: string; vibe: VibeQuery; also?: VibeQuery[] }[] = [
  { id: "any", label: "아무거나", vibe: "any", also: ["date"] },
  ...WHAT.map((w) => ({ id: w.vibe, label: w.label, vibe: w.vibe })),
];

/** One size for every choice in the sheet (owner 2026-11-27: "버튼 크기 통일"). */
const cell = (on: boolean) =>
  cn(
    "flex h-11 items-center justify-center gap-1 rounded-xl border text-[13px] font-semibold transition-colors",
    on ? "border-pick-border bg-pick text-pick-foreground" : "border-border bg-card text-foreground active:bg-muted",
  );

function whenText(f: FormState): string {
  if (f.when === "now") return "지금";
  const t = resolveTarget(f.when, f.at, kstNow(), HOLIDAYS);
  return formatTarget(t);
}

/**
 * 누구랑 · 뭐할까 · 언제, folded into one line on the first screen; tapping it opens one sheet with all three
 * (owner 2026-11-27). 예산 is gone (little weight in the ranking).
 */
export function SettingsLine({ f, set }: { f: FormState; set: Set }) {
  const [open, setOpen] = useState(false);
  const what = WHAT.find((w) => w.vibe === f.vibe)?.label ?? "아무거나";
  const parts = [f.companion ? COMPANION_LABEL[f.companion] : null, f.age ? AGE_LABEL[f.age] : null, what, whenText(f)].filter(Boolean);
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
          <span className="block text-[12px] text-muted-foreground">누구랑 · 뭐할까 · 언제</span>
          <span className="block truncate text-[14px] font-semibold">{parts.join(" · ")}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="누구랑 · 뭐할까 · 언제">
          <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[28px] bg-background">
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-foreground/15" aria-hidden />
            <div className="space-y-6 overflow-y-auto px-5 pt-4 pb-4">
              <Field title="누구랑">
                <div className="grid grid-cols-4 gap-1.5">
                  {WHO.map((w) => (
                    <button
                      key={w.value}
                      type="button"
                      aria-pressed={f.companion === w.value}
                      onClick={() => set({ companion: f.companion === w.value ? undefined : w.value })}
                      className={cell(f.companion === w.value)}
                    >
                      {/* On 320 px phones "👥 동료·모임" broke onto two lines: the emoji steps aside there. */}
                      <span aria-hidden className="max-[374px]:hidden">
                        {w.emoji}
                      </span>
                      <span className="whitespace-nowrap">{w.label}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-3 mb-1.5 text-[12px] text-muted-foreground">나잇대 (선택)</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {AGE_CHOICES.map((a) => (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={f.age === a}
                      onClick={() =>
                        set({
                          age: f.age === a ? undefined : (a as AgeChoice),
                          // 10대 never get drinks: 술 becomes 아무거나.
                          ...(a === "10" && f.vibe === "drink" ? { vibe: "any" as VibeQuery } : {}),
                        })
                      }
                      className={cell(f.age === a)}
                    >
                      {AGE_LABEL[a]}
                    </button>
                  ))}
                </div>
              </Field>

              <Field title="뭐할까" hint="안 고르면 아무거나">
                <div className="grid grid-cols-3 gap-1.5">
                  {WHAT.filter((w) => !(f.age === "10" && w.vibe === "drink")).map((w) => {
                    const on = f.vibe === w.vibe;
                    return (
                      <button
                        key={w.vibe}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set({ vibe: on ? "any" : w.vibe, picks: [] })}
                        className={cn(
                          "flex h-16 flex-col items-center justify-center rounded-xl border px-1 transition-colors",
                          on ? "border-pick-border bg-pick text-pick-foreground" : "border-border bg-card active:bg-muted",
                        )}
                      >
                        <span className="text-[13px] font-semibold">
                          <span aria-hidden className="mr-1">
                            {w.emoji}
                          </span>
                          {w.label}
                        </span>
                        <span className={cn("mt-0.5 text-[11px]", on ? "text-pick-foreground/80" : "text-muted-foreground")}>{w.eg}</span>
                      </button>
                    );
                  })}
                </div>
              </Field>

              <Field title="언제" hint="안 바꾸면 지금">
                <WhenPicker f={f} set={set} />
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

/** A sheet section: its title on top, then the choices. */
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

/**
 * 언제 (2026-11-27): a date and a time, nothing else — they start at now; changing either sets that moment.
 * "지금" goes back to now. Old links (평일 저녁 …) show the moment they resolve to.
 */
function WhenPicker({ f, set }: { f: FormState; set: Set }) {
  const now = useKstNow();
  const base = now ?? kstNow();
  const custom = f.when === "custom" && !!f.at;
  const legacy = !custom && f.when !== "now" ? resolveTarget(f.when, undefined, base, HOLIDAYS) : null;
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = custom ? f.at!.slice(0, 10) : (legacy?.date ?? base.date);
  const time = custom
    ? f.at!.slice(11, 16)
    : legacy
      ? `${pad(legacy.hour)}:${pad(legacy.minute)}`
      : `${pad(base.hour)}:${pad(Math.floor(base.minute / 10) * 10)}`;
  const setAt = (d: string, t: string) => d && t && set({ when: "custom", at: `${d}T${t}` });

  return (
    // Below 375 px the date was cut ("2026. 12. 0"): it takes its own line there, time and 지금 go underneath.
    <div className="flex flex-wrap items-center gap-1.5">
      <input
        type="date"
        aria-label="날짜"
        value={date}
        min={base.date}
        onChange={(e) => setAt(e.target.value, time)}
        className={cn("h-11 min-w-0 basis-full rounded-xl border bg-card px-3 min-[375px]:basis-0 min-[375px]:flex-1 text-[14px] font-semibold tabular-nums", custom ? "border-pick-border" : "border-border")}
      />
      <input
        type="time"
        aria-label="시각"
        step={600}
        value={time}
        onChange={(e) => setAt(date, e.target.value)}
        className={cn("h-11 w-[8.5rem] shrink-0 rounded-xl max-[374px]:flex-1 border bg-card px-2.5 text-[14px] font-semibold tabular-nums", custom ? "border-pick-border" : "border-border")}
      />
      {(custom || legacy) && (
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
