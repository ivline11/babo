"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, Map, Plus } from "lucide-react";
import { ChipRow } from "./Chip";
import { StationInput } from "./StationInput";
import { StationNode } from "./Line";
import { resolveStation } from "@/lib/lines";
import { formToParams, paramsToForm, track, type FormState } from "@/lib/client";
import type { AgeGroup } from "@/engine/types";

const WHEN = [
  { value: "now", label: "지금" },
  { value: "tonight", label: "오늘 저녁" },
  { value: "weekend", label: "주말" },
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
  { value: 1, label: "~2만" },
  { value: 2, label: "~5만" },
  { value: 3, label: "5만+" },
] as const;
const AGE = [
  { value: "", label: "상관없음" },
  { value: "10", label: "10대" },
  { value: "20", label: "20대" },
  { value: "30", label: "30대" },
  { value: "40+", label: "40+" },
] as const;

export function MainForm({ search }: { search: string }) {
  const router = useRouter();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const [f, setF] = useState<FormState>(() => {
    const init = paramsToForm(params);
    const extra = params.get("add") === "1" || init.origins.length === 1 ? [""] : [];
    return { ...init, origins: init.origins.length ? [...init.origins, ...extra].slice(0, 8) : ["", ""] };
  });
  const [showAge, setShowAge] = useState(!!f.age);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<number[]>([]);

  useEffect(() => track("view", { from: params.get("from") ?? "direct" }), [params]);

  const set = (patch: Partial<FormState>) => setF((s) => ({ ...s, ...patch }));
  const setOrigin = (i: number, v: string) => set({ origins: f.origins.map((o, j) => (j === i ? v : o)) });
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
    if (!filled.length) return setMsg("출발역을 입력해 주세요");
    const bad = f.origins.map((o, i) => (o.trim() && !resolveStation(o) ? i : -1)).filter((i) => i >= 0);
    setInvalid(bad);
    if (bad.length) return;
    const origins = filled.map((o) => resolveStation(o)!);
    router.push(`/r?${formToParams({ ...f, origins })}`);
  }

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 pt-5 pb-2">
        <h1 className="flex items-center gap-2 text-[22px] font-extrabold tracking-tight">
          <RouteMark />
          그어만
        </h1>
        <Link href="/map" aria-label="만남 지도" className="grid size-10 place-items-center rounded-full active:bg-muted">
          <Map className="size-5" />
        </Link>
      </header>

      <main className="flex-1 space-y-8 px-5 pt-5 pb-36">
        <section aria-labelledby="origins-h">
          <h2 id="origins-h" className="mb-2.5 text-[13px] font-semibold text-muted-foreground">출발</h2>
          {/* Route-map stack: each origin is a station node on one vertical track. */}
          <div className="relative">
            <span aria-hidden className="absolute top-[26px] bottom-[22px] left-[10px] w-[3px] rounded-full bg-foreground/15" />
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
                      onRemove={f.origins.length > 1 && i > 0 ? () => set({ origins: f.origins.filter((_, j) => j !== i) }) : undefined}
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

        <section className="space-y-3">
          <ChipRow label="언제" options={[...WHEN]} value={f.when} onChange={(when) => set({ when })} />
          <ChipRow label="뭐 해" options={[...VIBE]} value={f.vibe} onChange={(vibe) => set({ vibe })} />
          <ChipRow label="예산" options={[...BUDGET]} value={f.budget} onChange={(budget) => set({ budget })} />
          {showAge ? (
            <ChipRow
              label="나잇대"
              options={[...AGE]}
              value={f.age ?? ""}
              onChange={(a) => set({ age: (a || undefined) as AgeGroup | undefined })}
            />
          ) : (
            <button type="button" onClick={() => setShowAge(true)} className="flex items-center gap-1 pl-15 text-sm text-muted-foreground">
              나잇대 <ChevronDown className="size-4" />
            </button>
          )}
        </section>

        {msg && (
          <p role="alert" className="rounded-xl bg-muted px-4 py-3 text-sm" onClick={() => setMsg(null)}>
            {msg}
          </p>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="submit"
          className="h-14 w-full rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground active:scale-[.99] disabled:opacity-30"
          disabled={!filled.length}
        >
          장소 추천
        </button>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          <Link href="/privacy" className="underline-offset-2 hover:underline">개인정보 안내</Link>
        </p>
      </footer>
    </form>
  );
}

/** Brand mark: two stations joined by a line (그어 = "draw a line"). */
function RouteMark() {
  return (
    <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden>
      <line x1="7" y1="8" x2="23" y2="8" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="7" cy="8" r="5" fill="var(--card)" stroke="currentColor" strokeWidth="3" />
      <circle cx="23" cy="8" r="5" fill="var(--signal)" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}
