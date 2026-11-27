"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HScroll } from "./HScroll";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { Recommendation } from "@/engine/types";
import { VIBE_LABEL } from "@/engine/config";
import { VIBE_OPTIONS } from "./MainOptions";
import { AGE_LABEL } from "@/lib/form";
import { CrowdBadge } from "./CrowdBadge";
import { useDoorTimes } from "./useDoorTimes";
import type { Target } from "@/engine/time";
import { formatTarget } from "@/lib/when";
import { formToParams, formToQuery, paramsToForm, track } from "@/lib/client";
import { originLabel } from "@/lib/origin";
import { DartOverlay, type DartOption } from "./DartOverlay";
import { PlaceCard } from "./PlaceCard";
import { createShareLink, ShareBar, ShareSheet, type ShareSheetData } from "./ShareBar";

type Weather = { tempC: number | null; pop: number | null; sky: string | null; precip: string | null; rainy: boolean; source: string };
type Resp = { recommendations: Recommendation[]; originPicks?: Recommendation[]; more?: Recommendation[]; sponsored: Recommendation | null; target: Target; weather: Weather | null; queryId: string; dartPool: DartOption[]; origins: string[]; crowdSource: "live" | "estimate" };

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
      // Travel too: V5-2 bus times arrive with the full phase.
      return f ? { ...r, travel: f.travel, crowd: f.crowd, reasons: f.reasons, tags: f.tags, alternative: f.alternative } : r;
    }),
  };
}

const LOADING = ["동선 그어보는 중…", "다들 몇 분 걸리는지 재는 중…", "붐비는 곳 피하는 중…"];


export function Results({ search }: { search: string }) {
  const router = useRouter();
  const form = useMemo(() => paramsToForm(new URLSearchParams(search)), [search]);
  const [data, setData] = useState<Resp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [dartSeed, setDartSeed] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ShareSheetData | null>(null);
  const [loadingMsg, setLoadingMsg] = useState(0);


  // Whether the user already acted on the first result (then the full result must not reshuffle the cards).
  const touched = useRef(false);
  useEffect(() => {
    if (selected.length || dartSeed !== null) touched.current = true;
  }, [selected, dartSeed]);

  const load = useCallback(async () => {
    setError(null);
    setData(null);
    touched.current = false;
    if (!form.origins.length) return setError("출발역을 입력해 주세요");
    const body = JSON.stringify(formToQuery(form));
    const post = (phase: "fast" | "full") => fetch(`/api/recommend?phase=${phase}`, { method: "POST", headers: { "content-type": "application/json" }, body });
    // Checklist R9: graph result first, live crowd + weather fill in when they arrive.
    const full = post("full");
    try {
      const r = await post("fast");
      const d = await r.json();
      if (!r.ok) return setError(d.error ?? "추천을 못 불러왔어요");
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
  }, [form]);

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
    setSheet({ url: out.url, title: "우리 여기서 볼까?", description: `${data.origins.join(" · ")} → ${labels.join(", ")}`, origins: form.origins, vibe: form.vibe });
  };



  /** "다른 데 보기": swap one card for the next spare candidate, keeping the others in place. */
  const skip = (r: Recommendation) => {
    if (!data) return;
    touched.current = true;
    const shown = new Set([...data.recommendations, ...(data.originPicks ?? [])].map((x) => x.hotspot.id));
    const next = (data.more ?? []).find((m) => !shown.has(m.hotspot.id));
    track("skip", { hotspot: r.hotspot.id, next: next?.hotspot.id ?? null });
    if (!next) return setToast("더 없어요. 조건을 바꿔보세요");
    setSelected((s) => s.filter((x) => x !== r.hotspot.id));
    setData({
      ...data,
      recommendations: data.recommendations.map((x) => (x.hotspot.id === r.hotspot.id ? { ...next, rank: x.rank } : x)),
      more: (data.more ?? []).filter((m) => m.hotspot.id !== next.hotspot.id),
    });
  };

  // What all three cards share (all "여유 · 덜 붐빔") tells nothing apart: hide it on the cards (V8).
  const top = data?.recommendations ?? [];
  const quiet =
    top.length >= 2
      ? {
          crowd: top.every((x) => x.crowd.label === top[0].crowd.label && x.crowd.source === top[0].crowd.source),
          tags: top[0].tags.filter((t) => top.every((x) => x.tags.includes(t))),
        }
      : undefined;
  // N2: for anyone who started from GPS or an address on this phone, the three picks get a real door-to-door route.
  const door = useDoorTimes(data?.recommendations ?? [], form.origins);
  const withDoor = (r: Recommendation): Recommendation => {
    const d = door[r.hotspot.id];
    if (!d) return r;
    return { ...r, travel: r.travel.map((t, i) => (d[i] ? { ...t, minutes: d[i].minutes, bus: d[i].bus, door: true, source: "odsay" as const } : t)) };
  };
  const card = (r0: Recommendation) => {
    const r = withDoor(r0);
    return (
    <PlaceCard
      key={r.hotspot.id}
      rec={r}
      primary={r.rank === 1 && !r.originSpot}
      quiet={r.originSpot ? undefined : quiet}
      selected={selected.includes(r.hotspot.id)}
      onSelect={() => {
        track("select", { hotspot: r.hotspot.id });
        setSelected((s) => (s.includes(r.hotspot.id) ? s.filter((x) => x !== r.hotspot.id) : [...s, r.hotspot.id]));
      }}
      onOpen={() => {
        track("card_open", { hotspot: r.hotspot.id, rank: r.rank });
        router.push(`/place/${encodeURIComponent(r.hotspot.id)}?${formToParams(form)}`);
      }}
      onSkip={r.originSpot ? undefined : () => skip(r)}
    />
    );
  };

  const whenText = form.when === "now" ? "지금" : data?.target ? formatTarget(data.target) : "";
  const ageText = form.age ? AGE_LABEL[form.age] : "";
  const whoText = form.companion ? { friends: "친구", couple: "연인", work: "동료·모임", family: "가족" }[form.companion] : "";
  const vibeText = VIBE_OPTIONS.find((o) => o.vibe === form.vibe)?.label ?? VIBE_LABEL[form.vibe];
  const summary = [whenText, whoText, ageText, vibeText].filter(Boolean).join(" · ");

  return (
    <div className="wide-page min-h-dvh pb-32">
      <header className="sticky top-0 z-10 bg-background/95 backdrop-blur">
        <div className="flex items-center gap-2 px-3 pt-3 pb-2">
          <Link href={`/?${formToParams(form)}`} aria-label="다시 입력" className="grid size-10 place-items-center rounded-full active:bg-muted">
            <ArrowLeft className="size-5" />
          </Link>
          <div className="min-w-0">
            <p className="truncate text-[16px] font-bold">{form.origins.map(originLabel).join(" · ")}</p>
            <p className="text-sm text-muted-foreground">
              {summary}
              {data?.weather && <WeatherText w={data.weather} />}
            </p>
          </div>
        </div>
        {/* Change the vibe in place — no trip back to the main screen. */}
        <HScroll className="-mb-px flex gap-1.5 px-5 pb-2.5" role="group" aria-label="뭐할까 바꾸기">
          {/* Another kind of outing drops the detail chips picked for the old one. */}
          {VIBE_OPTIONS.filter((o) => !(form.age === "10" && o.vibe === "drink")).map((o) => {
            const on = form.vibe === o.vibe || !!o.also?.includes(form.vibe);
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                onClick={() => !on && router.replace(`/r?${formToParams({ ...form, vibe: o.vibe, picks: [] })}`, { scroll: false })}
                className={`h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium ${on ? "border-pick-border bg-pick text-pick-foreground" : "border-border bg-card"}`}
              >
                {o.label}
              </button>
            );
          })}
        </HScroll>
      </header>

      <main className="space-y-3 px-5 pt-2">
        {!data && !error && (
          <div className="space-y-3" aria-busy="true">
            <p className="py-2 text-center text-sm font-semibold text-muted-foreground">{LOADING[loadingMsg]}</p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-3xl bg-muted" />
            ))}
          </div>
        )}
        {error && (
          <div className="rounded-2xl bg-muted p-6 text-center">
            <p className="text-3xl">🧭</p>
            <p className="mt-2 font-semibold">{error}</p>
            <div className="mt-4 flex justify-center gap-2">
              <Link href={`/?${formToParams(form)}`} className="rounded-xl bg-card px-4 py-2.5 text-sm font-semibold">다시 입력</Link>
              <button type="button" onClick={load} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">다시 시도</button>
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
        {quiet && (quiet.crowd || quiet.tags.length > 0) && top[0] && (
          <p className="flex flex-wrap items-center gap-2 px-1 text-sm text-muted-foreground">
            세 곳 모두
            {quiet.crowd && <CrowdBadge crowd={top[0].crowd} />}
            {quiet.tags.map((t) => (
              <span key={t} className="rounded-md bg-signal px-1.5 py-0.5 text-xs font-bold text-foreground">
                {t}
              </span>
            ))}
          </p>
        )}
        <div data-testid="picks" className="grid gap-3 lg:grid-cols-3 lg:gap-4">{data?.recommendations.map((r) => card(r))}</div>
        {data?.originPicks && data.originPicks.length > 0 && (
          <section aria-labelledby="origin-picks" className="space-y-3 pt-3">
            <div className="px-1">
              <h2 id="origin-picks" className="text-lg font-bold">각자 출발점</h2>
            </div>
            <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">{data.originPicks.map((r) => card(r))}</div>
          </section>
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
              onOpen={() => router.push(`/place/${encodeURIComponent(data.sponsored!.hotspot.id)}?${formToParams(form)}`)}
            />
          </div>
        )}
        {data && data.recommendations.length > 0 && (
          <Link
            href={`/?m=area&${formToParams(form)}`}
            className="flex h-12 items-center justify-center rounded-2xl border border-dashed border-border text-[14px] font-semibold text-muted-foreground"
          >
            다른 동네 직접 고르기
          </Link>
        )}
        {data && data.recommendations.length > 0 && (
          <p className="pt-1 text-center text-xs text-muted-foreground">
            지하철 기준 예상 시간 · 혼잡도 {data.crowdSource === "live" ? "서울시 실시간 데이터" : "추정"}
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

      {data && dartSeed !== null && (
        <DartOverlay
          pool={data.dartPool}
          seed={dartSeed}
          onRetry={() => setDartSeed(Math.floor(Math.random() * 2 ** 31))}
          onClose={() => setDartSeed(null)}
          onOpen={(o) => router.push(`/place/${encodeURIComponent(o.hotspotId)}?${formToParams(form)}`)}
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
      {w.rainy && <span className="ml-1 font-semibold text-foreground/80">비 와서 실내 위주</span>}
    </span>
  );
}
