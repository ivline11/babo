"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { Recommendation } from "@/engine/types";
import { VIBE_LABEL } from "@/engine/config";
import type { Target } from "@/engine/time";
import { formatTarget } from "@/lib/when";
import { formToParams, formToQuery, paramsToForm, track, visited } from "@/lib/client";
import { DartOverlay, type DartOption } from "./DartOverlay";
import { PlaceCard } from "./PlaceCard";
import { PlanSheet } from "./PlanSheet";
import { createShareLink, ShareBar, ShareSheet, type ShareSheetData } from "./ShareBar";

type Weather = { tempC: number | null; pop: number | null; sky: string | null; precip: string | null; rainy: boolean; source: string };
type Resp = { recommendations: Recommendation[]; originPicks?: Recommendation[]; sponsored: Recommendation | null; target: Target; weather: Weather | null; queryId: string; dartPool: DartOption[]; origins: string[]; crowdSource: "live" | "estimate" };

/**
 * Full result over the fast one. Untouched → take it whole (live crowd may reorder). Touched → keep the cards
 * in place and only refresh crowd/reasons/tags of the same places plus the weather.
 */
function mergeFull(fast: Resp, full: Resp, touched: boolean): Resp {
  if (!touched) return full;
  const byId = new Map(full.recommendations.map((r) => [r.hotspot.id, r]));
  return {
    ...fast,
    weather: full.weather,
    crowdSource: full.crowdSource,
    recommendations: fast.recommendations.map((r) => {
      const f = byId.get(r.hotspot.id);
      return f ? { ...r, crowd: f.crowd, reasons: f.reasons, tags: f.tags, alternative: f.alternative } : r;
    }),
  };
}

const LOADING = ["동선 그어보는 중…", "다들 몇 분 걸리는지 재는 중…", "붐비는 곳 피하는 중…"];

const VIBES = ["any", "date", "drink", "cafe", "food", "walk", "culture", "shop"] as const;

export function Results({ search }: { search: string }) {
  const router = useRouter();
  const form = useMemo(() => paramsToForm(new URLSearchParams(search)), [search]);
  const [data, setData] = useState<Resp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState<Recommendation | null>(null);
  const [dartSeed, setDartSeed] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ShareSheetData | null>(null);
  const [loadingMsg, setLoadingMsg] = useState(0);

  const [excluded, setExcluded] = useState<string[] | null>(null);
  useEffect(() => setExcluded(visited.list()), []);

  // Whether the user already acted on the first result (then the full result must not reshuffle the cards).
  const touched = useRef(false);
  useEffect(() => {
    if (open || selected.length || dartSeed !== null) touched.current = true;
  }, [open, selected, dartSeed]);

  const load = useCallback(async () => {
    if (excluded === null) return; // wait for the device's "가봤어요" list
    setError(null);
    setData(null);
    touched.current = false;
    if (!form.origins.length) return setError("출발역을 입력해 주세요");
    const body = JSON.stringify({ ...formToQuery(form), exclude: excluded });
    const post = (phase: "fast" | "full") => fetch(`/api/recommend?phase=${phase}`, { method: "POST", headers: { "content-type": "application/json" }, body });
    // Checklist R9: graph result first, live crowd + weather fill in when they arrive.
    const full = post("full");
    try {
      const r = await post("fast");
      const d = await r.json();
      if (!r.ok) return setError(d.error ?? "추천하지 못했어요");
      setData(d);
      track("recommend", { n: form.origins.length, vibe: form.vibe, when: form.when });
    } catch {
      setError("인터넷 연결을 확인해 주세요");
      return;
    }
    try {
      const r = await full;
      if (!r.ok) return;
      const d: Resp = await r.json();
      setData((prev) => (prev ? mergeFull(prev, d, touched.current) : d));
    } catch {
      /* the fast result stays; crowd stays "추정" */
    }
  }, [form, excluded]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (data || error) return;
    const t = setInterval(() => setLoadingMsg((m) => (m + 1) % LOADING.length), 900);
    return () => clearInterval(t);
  }, [data, error]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const doShare = async (ids: string[], viaDart: boolean) => {
    if (!data) return;
    const labels = ids
      .map((id) => [...data.recommendations, ...(data.originPicks ?? [])].find((r) => r.hotspot.id === id)?.hotspot.label ?? data.dartPool.find((d) => d.hotspotId === id)?.label)
      .filter(Boolean);
    const out = await createShareLink({ queryId: data.queryId, ids, viaDart });
    if ("error" in out) return setToast(out.error);
    setSheet({ url: out.url, title: "우리 여기서 만나요?", description: `${data.origins.join(" · ")} → ${labels.join(", ")}`, origins: data.origins, vibe: form.vibe });
  };



  const card = (r: Recommendation) => (
    <PlaceCard
      key={r.hotspot.id}
      rec={r}
      selected={selected.includes(r.hotspot.id)}
      onSelect={() => {
        track("select", { hotspot: r.hotspot.id });
        setSelected((s) => (s.includes(r.hotspot.id) ? s.filter((x) => x !== r.hotspot.id) : [...s, r.hotspot.id]));
      }}
      onOpen={() => {
        track("card_open", { hotspot: r.hotspot.id, rank: r.rank });
        setOpen(r);
      }}
      onVisited={() => {
        track("select", { hotspot: r.hotspot.id, visited: true });
        visited.add(r.hotspot.id);
        setSelected((s) => s.filter((x) => x !== r.hotspot.id));
        setExcluded(visited.list());
      }}
    />
  );

  const whenText = form.when === "now" ? "지금" : data?.target ? formatTarget(data.target) : "";
  const budgetText = form.budget === "any" ? "" : ["", "2만 이하", "2~5만", "5~10만", "10~20만", "20만 이상"][form.budget];
  const ageText = form.age ? (form.age === "40+" ? "40대+" : `${form.age}대`) : "";
  const summary = [whenText, VIBE_LABEL[form.vibe], budgetText, ageText].filter(Boolean).join(" · ");

  return (
    <div className="min-h-dvh pb-32">
      <header className="sticky top-0 z-10 bg-background/95 backdrop-blur">
        <div className="flex items-center gap-2 px-3 pt-3 pb-2">
          <Link href={`/?${formToParams(form)}`} aria-label="다시 입력" className="grid size-10 place-items-center rounded-full active:bg-muted">
            <ArrowLeft className="size-5" />
          </Link>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold">{form.origins.join(" · ")}</p>
            <p className="text-xs text-muted-foreground">
              {summary}
              {data?.weather && <WeatherText w={data.weather} />}
            </p>
          </div>
        </div>
        {/* Change the vibe in place — no trip back to the main screen. */}
        <div className="-mb-px flex gap-1.5 overflow-x-auto px-5 pb-2.5" role="group" aria-label="뭐할까 바꾸기">
          {VIBES.filter((v) => !(form.age === "10" && v === "drink")).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={form.vibe === v}
              onClick={() => form.vibe !== v && router.replace(`/r?${formToParams({ ...form, vibe: v })}`, { scroll: false })}
              className={`h-8 shrink-0 rounded-full border px-3 text-[13px] font-medium ${form.vibe === v ? "border-foreground bg-foreground text-background" : "border-border bg-card"}`}
            >
              {VIBE_LABEL[v]}
            </button>
          ))}
        </div>
      </header>

      <main className="space-y-3 px-5 pt-2">
        {!data && !error && (
          <div className="space-y-3" aria-busy="true">
            <p className="py-2 text-center text-sm font-semibold text-muted-foreground">{LOADING[loadingMsg]}</p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        )}
        {error && (
          <div className="rounded-2xl bg-muted p-6 text-center">
            <p className="text-3xl">🧭</p>
            <p className="mt-2 font-semibold">{error}</p>
            <div className="mt-4 flex justify-center gap-2">
              <Link href={`/?${formToParams(form)}`} className="rounded-xl bg-card px-4 py-2.5 text-sm font-semibold">다시 입력</Link>
              <button type="button" onClick={load} className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-semibold text-background">다시 시도</button>
            </div>
          </div>
        )}
        {data && !data.recommendations.length && (
          <div className="rounded-2xl bg-muted p-6 text-center">
            <p className="text-3xl">🫥</p>
            <p className="mt-2 font-semibold">조건에 맞는 곳이 없어요</p>
            <Link href={`/?${formToParams({ ...form, vibe: "any", budget: "any" })}`} className="mt-3 inline-block text-sm underline">조건 풀고 다시 보기</Link>
          </div>
        )}
        {data?.recommendations.map((r) => card(r))}
        {data?.originPicks && data.originPicks.length > 0 && (
          <section aria-labelledby="origin-picks" className="space-y-3 pt-3">
            <div className="px-1">
              <h2 id="origin-picks" className="text-[15px] font-extrabold">각자 출발점</h2>
              <p className="text-xs text-muted-foreground">중간 말고, 한 명이 상대 쪽으로 가는 경우</p>
            </div>
            {data.originPicks.map((r) => card(r))}
          </section>
        )}
        {excluded && excluded.length > 0 && data && (
          <p className="text-center text-xs text-muted-foreground">
            가본 곳 {excluded.length}곳은 빼고 추천했어요 ·{" "}
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={() => {
                visited.clear();
                setExcluded([]);
              }}
            >
              다시 포함
            </button>
          </p>
        )}
        {data?.sponsored && (
          <div className="pt-2 opacity-90">
            <PlaceCard
              rec={data.sponsored}
              selected={selected.includes(data.sponsored.hotspot.id)}
              onSelect={() => {
                const id = data.sponsored!.hotspot.id;
                setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
              }}
              onOpen={() => setOpen(data.sponsored)}
            />
          </div>
        )}
        {data && data.recommendations.length > 0 && (
          <p className="pt-1 text-center text-[11px] text-muted-foreground">
            이동 시간은 지하철 기준 추정 · 혼잡도 {data.crowdSource === "live" ? "서울시 실시간 도시데이터" : "추정"}
          </p>
        )}
      </main>

      {data && data.recommendations.length > 0 && (
        <ShareBar
          count={selected.length}
          onDart={() => {
            track("dart");
            setDartSeed(Math.floor(Math.random() * 2 ** 31));
          }}
          onShare={() => doShare(selected.length ? selected : [data.recommendations[0].hotspot.id], false)}
        />
      )}

      {open && <PlanSheet rec={open} vibe={form.vibe} budget={form.budget} date={data?.target.date} age={form.age} rainy={!!data?.weather?.rainy} withRoutes={open.rank === 1 && !open.sponsored} onClose={() => setOpen(null)} />}
      {data && dartSeed !== null && (
        <DartOverlay
          pool={data.dartPool}
          seed={dartSeed}
          onRetry={() => setDartSeed(Math.floor(Math.random() * 2 ** 31))}
          onClose={() => setDartSeed(null)}
          onPick={async (o) => {
            setDartSeed(null);
            await doShare([o.hotspotId], true);
          }}
        />
      )}
      {sheet && <ShareSheet data={sheet} onClose={() => setSheet(null)} onToast={setToast} />}
      {toast && (
        <div role="status" className="animate-pop-in fixed inset-x-0 bottom-28 z-50 mx-auto w-fit rounded-full bg-foreground px-4 py-2.5 text-sm font-semibold text-background">
          {toast}
        </div>
      )}
    </div>
  );
}

function WeatherText({ w }: { w: Weather }) {
  const icon = w.precip === "눈" ? "❄️" : w.precip ? "☔" : w.sky === "맑음" ? "☀️" : w.sky === "흐림" ? "☁️" : "⛅";
  const what = w.precip ?? w.sky ?? "";
  return (
    <span className="ml-1.5 whitespace-nowrap">
      · {icon} {what}
      {w.pop != null && w.pop > 0 ? ` ${w.pop}%` : ""}
      {w.tempC != null ? ` · ${w.tempC}°` : ""}
      <span className="ml-1 text-[10px]">{w.source}</span>
      {w.rainy && <span className="ml-1 font-semibold text-foreground/80">실내 위주로 골랐어요</span>}
    </span>
  );
}
