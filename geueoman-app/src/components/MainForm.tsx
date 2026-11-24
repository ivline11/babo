"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarClock, ChevronDown, Map, Plus } from "lucide-react";
import { ChipRow } from "./Chip";
import { StationInput } from "./StationInput";
import { StationNode } from "./Line";
import { resolveStation } from "@/lib/lines";
import { formToParams, lastOrigins, paramsToForm, track, type FormState } from "@/lib/client";
import type { AgeGroup } from "@/engine/types";
import { resolveTarget } from "@/engine/time";
import { HOLIDAYS, holidayName } from "@/lib/holidays";
import { formatClock, formatTarget, kstNow, useKstNow } from "@/lib/when";
import { cn } from "@/lib/utils";
import { Chip } from "./Chip";
import { AreaPicker, type PickedArea } from "./AreaPicker";

const WHEN = [
  { value: "weekday_day", label: "평일 낮" },
  { value: "weekday_eve", label: "평일 저녁" },
  { value: "weekend_day", label: "주말 낮" },
  { value: "weekend_eve", label: "주말 저녁" },
] as const;
const VIBE = [
  { value: "any", label: "아무거나" },
  { value: "date", label: "데이트" },
  { value: "drink", label: "술" },
  { value: "cafe", label: "카페" },
  { value: "food", label: "맛집" },
  { value: "walk", label: "산책" },
  { value: "culture", label: "전시" },
  { value: "shop", label: "쇼핑" },
] as const;
const BUDGET = [
  { value: "any", label: "상관없음" },
  { value: 1, label: "2만 이하" },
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

export function MainForm({ search }: { search: string }) {
  const router = useRouter();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const [f, setF] = useState<FormState>(() => {
    const init = paramsToForm(params);
    const extra = params.get("add") === "1" || init.origins.length === 1 ? [""] : [];
    return {
      ...init,
      origins: init.origins.length ? [...init.origins, ...extra].slice(0, 8) : ["", ""],
    };
  });
  const [gpsBusy, setGpsBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<number[]>([]);
  // Two ways in (checklist v2 D): find where to meet, or "만날 동네 정했어" → straight to that area's screen.
  const [mode, setMode] = useState<"find" | "area">(params.get("m") === "area" ? "area" : "find");
  const [area, setArea] = useState<PickedArea | null>(() => {
    const id = params.get("area");
    return id ? { id, label: params.get("al") ?? id } : null;
  });
  const [friends, setFriends] = useState(() => params.get("m") === "area" && !!params.get("o"));

  useEffect(() => track("view", { from: params.get("from") ?? "direct" }), [params]);
  // Prefill last time's stations when the URL brings none (after mount: localStorage isn't available on the server).
  useEffect(() => {
    if (params.get("o")) return;
    const saved = lastOrigins.get();
    if (saved.length)
      setF((s) =>
        s.origins.some((o) => o.trim())
          ? s
          : { ...s, origins: saved.length === 1 ? [...saved, ""] : saved },
      );
  }, [params]);

  const set = (patch: Partial<FormState>) => setF((s) => ({ ...s, ...patch }));
  const setOrigin = (i: number, v: string) =>
    set({ origins: f.origins.map((o, j) => (j === i ? v : o)) });
  const filled = f.origins.map((o) => o.trim()).filter(Boolean);

  async function gps() {
    if (!navigator.geolocation) return setMsg("이 기기에서는 위치를 쓸 수 없어요");
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        track("gps_allow");
        try {
          const r = await fetch("/api/nearest", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          });
          const d = await r.json();
          if (!r.ok) setMsg(d.error);
          else setOrigin(0, d.station);
        } catch {
          setMsg("위치를 확인할 수 없어요");
        } finally {
          setGpsBusy(false);
        }
      },
      () => {
        track("gps_deny");
        setGpsBusy(false);
        setMsg("위치 권한이 꺼져 있어요. 역 이름을 입력해 주세요");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (mode === "area") return openArea();
    if (!filled.length) return setMsg("출발역을 입력해 주세요");
    const bad = f.origins
      .map((o, i) => (o.trim() && !resolveStation(o) ? i : -1))
      .filter((i) => i >= 0);
    setInvalid(bad);
    if (bad.length) return;
    const origins = filled.map((o) => resolveStation(o)!);
    lastOrigins.set(origins);
    router.push(`/r?${formToParams({ ...f, origins })}`);
  }

  function openArea() {
    if (!area) return setMsg("만날 동네를 골라 주세요");
    const list = friends ? f.origins : [];
    const bad = list.map((o, i) => (o.trim() && !resolveStation(o) ? i : -1)).filter((i) => i >= 0);
    setInvalid(bad);
    if (bad.length) return;
    const origins = list
      .map((o) => o.trim())
      .filter(Boolean)
      .map((o) => resolveStation(o)!);
    if (origins.length) lastOrigins.set(origins);
    const qs = new URLSearchParams(formToParams({ ...f, origins }));
    if (!origins.length) qs.delete("o");
    router.push(`/place/${encodeURIComponent(area.id)}${qs.size ? `?${qs}` : ""}`);
  }

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 pt-5 pb-2">
        <h1 className="flex items-center gap-2 text-[22px] font-extrabold tracking-tight">
          <RouteMark />
          그어만
        </h1>
        <Link
          href="/map"
          aria-label="만남 지도"
          className="grid size-10 place-items-center rounded-full active:bg-muted"
        >
          <Map className="size-5" />
        </Link>
      </header>

      <main className="flex-1 space-y-8 px-5 pt-5 pb-36">
        <div
          className="grid grid-cols-2 rounded-2xl bg-muted p-1"
          role="tablist"
          aria-label="어떻게 찾을까"
        >
          {(
            [
              ["find", "어디서 만날지 찾기"],
              ["area", "만날 동네 정했어"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setMsg(null);
              }}
              className={cn(
                "h-11 rounded-xl text-[15px] font-bold",
                mode === m ? "bg-card shadow-sm" : "text-muted-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "find" ? (
          <section aria-labelledby="origins-h">
            <h2 id="origins-h" className="mb-2.5 text-[13px] font-semibold text-muted-foreground">
              출발
            </h2>
            {/* Route-map stack: each origin is a station node on one vertical track. */}
            <div className="relative">
              <span
                aria-hidden
                className="absolute top-[26px] bottom-[22px] left-[10px] w-[3px] rounded-full bg-foreground/15"
              />
              <ol className="space-y-2">
                {f.origins.map((o, i) => (
                  <li key={i} className="relative flex items-start gap-3">
                    <span className="relative z-10 flex h-[52px] w-[23px] shrink-0 items-center justify-center">
                      <StationNode station={resolveStation(o)} size={i === 0 ? 23 : 19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <StationInput
                        index={i}
                        value={o}
                        invalid={invalid.includes(i)}
                        onChange={(v) => {
                          setOrigin(i, v);
                          if (invalid.includes(i)) setInvalid(invalid.filter((x) => x !== i));
                        }}
                        onRemove={
                          f.origins.length > 1 && i > 0
                            ? () => set({ origins: f.origins.filter((_, j) => j !== i) })
                            : undefined
                        }
                        onGps={i === 0 ? gps : undefined}
                        gpsBusy={gpsBusy}
                        autoFocus={params.get("add") === "1" && i === f.origins.length - 1}
                      />
                    </div>
                  </li>
                ))}
              </ol>
              {f.origins.length < 8 && (
                <button
                  type="button"
                  onClick={() => set({ origins: [...f.origins, ""] })}
                  className="relative z-10 mt-2 flex h-11 items-center gap-3 rounded-xl pr-3 text-[15px] font-semibold text-muted-foreground active:bg-muted"
                >
                  <span className="grid size-[23px] place-items-center rounded-full border-[2.5px] border-dashed border-foreground/30 bg-background">
                    <Plus className="size-3" strokeWidth={3} />
                  </span>
                  추가
                </button>
              )}
            </div>
          </section>
        ) : (
          <>
            <section aria-labelledby="area-h">
              <h2 id="area-h" className="mb-2.5 text-[13px] font-semibold text-muted-foreground">
                만날 동네
              </h2>
              <AreaPicker value={area} onChange={setArea} autoFocus={!area} />
            </section>
            {friends ? (
              <section aria-labelledby="origins-h">
                <h2
                  id="origins-h"
                  className="mb-2.5 text-[13px] font-semibold text-muted-foreground"
                >
                  각자 출발역{" "}
                  <span className="font-normal">(넣으면 몇 분 걸리는지·막차가 나와요)</span>
                </h2>
                {/* Route-map stack: each origin is a station node on one vertical track. */}
                <div className="relative">
                  <span
                    aria-hidden
                    className="absolute top-[26px] bottom-[22px] left-[10px] w-[3px] rounded-full bg-foreground/15"
                  />
                  <ol className="space-y-2">
                    {f.origins.map((o, i) => (
                      <li key={i} className="relative flex items-start gap-3">
                        <span className="relative z-10 flex h-[52px] w-[23px] shrink-0 items-center justify-center">
                          <StationNode station={resolveStation(o)} size={i === 0 ? 23 : 19} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <StationInput
                            index={i}
                            value={o}
                            invalid={invalid.includes(i)}
                            onChange={(v) => {
                              setOrigin(i, v);
                              if (invalid.includes(i)) setInvalid(invalid.filter((x) => x !== i));
                            }}
                            onRemove={
                              f.origins.length > 1 && i > 0
                                ? () => set({ origins: f.origins.filter((_, j) => j !== i) })
                                : undefined
                            }
                            onGps={i === 0 ? gps : undefined}
                            gpsBusy={gpsBusy}
                            autoFocus={params.get("add") === "1" && i === f.origins.length - 1}
                          />
                        </div>
                      </li>
                    ))}
                  </ol>
                  {f.origins.length < 8 && (
                    <button
                      type="button"
                      onClick={() => set({ origins: [...f.origins, ""] })}
                      className="relative z-10 mt-2 flex h-11 items-center gap-3 rounded-xl pr-3 text-[15px] font-semibold text-muted-foreground active:bg-muted"
                    >
                      <span className="grid size-[23px] place-items-center rounded-full border-[2.5px] border-dashed border-foreground/30 bg-background">
                        <Plus className="size-3" strokeWidth={3} />
                      </span>
                      추가
                    </button>
                  )}
                </div>
              </section>
            ) : (
              <button
                type="button"
                onClick={() => setFriends(true)}
                className="flex h-11 items-center gap-2 text-[15px] font-semibold text-muted-foreground"
              >
                <Plus className="size-4" /> 각자 출발역도 넣기{" "}
                <span className="font-normal">(선택)</span>
              </button>
            )}
          </>
        )}

        <section className="space-y-3.5">
          <WhenPicker f={f} set={set} />
          <ChipRow
            label="뭐할까"
            options={f.age === "10" ? VIBE.filter((v) => v.value !== "drink") : [...VIBE]}
            value={f.vibe}
            onChange={(vibe) => set({ vibe })}
          />
          {mode === "find" && (
            <ChipRow
              label="예산"
              sub="인당"
              options={[...BUDGET]}
              value={f.budget}
              onChange={(budget) => set({ budget })}
            />
          )}
          {mode === "find" && (
            <ChipRow
              label="나잇대"
              options={[...AGE]}
              value={f.age ?? ""}
              onChange={(a) =>
                set({
                  age: (a || undefined) as AgeGroup | undefined,
                  ...(a === "10" && f.vibe === "drink" ? { vibe: "any" } : {}),
                })
              }
            />
          )}
        </section>

        {msg && (
          <p
            role="alert"
            className="rounded-xl bg-muted px-4 py-3 text-sm"
            onClick={() => setMsg(null)}
          >
            {msg}
          </p>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="submit"
          className="h-14 w-full rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground active:scale-[.99] disabled:opacity-30"
          disabled={mode === "find" ? !filled.length : !area}
        >
          {mode === "find" ? "만날 곳 찾기" : area ? `${area.label}에서 뭐 할지 보기` : "동네 보기"}
        </button>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          <Link href="/privacy" className="underline-offset-2 hover:underline">
            개인정보 안내
          </Link>
        </p>
      </footer>
    </form>
  );
}

/** Brand mark: two stations joined by a line. */
function RouteMark() {
  return (
    <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden>
      <line
        x1="7"
        y1="8"
        x2="23"
        y2="8"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="7" cy="8" r="5" fill="var(--card)" stroke="currentColor" strokeWidth="3" />
      <circle cx="23" cy="8" r="5" fill="var(--signal)" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}

/**
 * 언제: 지금 (with a live clock) or a preset slot; a collapsible detail row sets an exact date and time.
 * Presets show the concrete date they resolve to, so "평일 저녁" is never ambiguous.
 */
function WhenPicker({ f, set }: { f: FormState; set: (p: Partial<FormState>) => void }) {
  const now = useKstNow();
  const [open, setOpen] = useState(f.when === "custom");
  const preset = f.when !== "now" && f.when !== "custom" ? f.when : null;
  const resolved = now && f.when !== "now" ? resolveTarget(f.when, f.at, now, HOLIDAYS) : null;
  const base = now ?? kstNow();
  const date = f.when === "custom" && f.at ? f.at.slice(0, 10) : base.date;
  const time =
    f.when === "custom" && f.at
      ? f.at.slice(11, 16)
      : `${String(Math.min(23, base.hour + 1)).padStart(2, "0")}:00`;
  const setCustom = (d: string, t: string) => d && t && set({ when: "custom", at: `${d}T${t}` });

  return (
    <div className="flex items-start gap-3">
      <span className="w-[3.25rem] shrink-0 pt-2 text-sm font-semibold text-muted-foreground">
        언제
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap gap-1.5">
          <Chip
            active={f.when === "now"}
            onClick={() => set({ when: "now", at: undefined })}
            ariaLabel="지금"
          >
            지금
            {f.when === "now" && now && (
              <span
                className="ml-1.5 border-l border-background/30 pl-1.5 text-[13px] font-semibold tabular-nums"
                aria-live="polite"
              >
                {formatClock(now.hour, now.minute)}
              </span>
            )}
          </Chip>
          {WHEN.map((w) => (
            <Chip
              key={w.value}
              active={preset === w.value}
              onClick={() => set({ when: w.value, at: undefined })}
            >
              {w.label}
            </Chip>
          ))}
        </div>
        {resolved && (
          <p className="pl-0.5 text-[13px] font-medium text-foreground/75">
            {formatTarget(resolved)} 기준
            {resolved.holiday && ` · ${holidayName(resolved.date) ?? "공휴일"}`}
          </p>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex items-center gap-1 pl-0.5 text-[13px] font-medium text-muted-foreground"
        >
          <CalendarClock className="size-3.5" /> 날짜·시간 직접 고르기
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
        {open && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5",
              f.when === "custom" ? "border-foreground" : "border-border",
            )}
          >
            <input
              type="date"
              aria-label="날짜"
              value={date}
              min={base.date}
              onChange={(e) => setCustom(e.target.value, time)}
              className="h-10 rounded-lg bg-muted px-2.5 text-[15px] font-semibold tabular-nums"
            />
            <input
              type="time"
              aria-label="시각"
              step={600}
              value={time}
              onChange={(e) => setCustom(date, e.target.value)}
              className="h-10 rounded-lg bg-muted px-2.5 text-[15px] font-semibold tabular-nums"
            />
            {f.when !== "custom" && (
              <button
                type="button"
                onClick={() => setCustom(date, time)}
                className="h-10 rounded-lg bg-foreground px-3 text-[14px] font-semibold text-background"
              >
                이 시간으로
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
