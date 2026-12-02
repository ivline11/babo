"use client";
import { useEffect, useRef, useState } from "react";
import { HScroll } from "./HScroll";
import { MapPin, Search, X } from "lucide-react";
import { read } from "@/lib/client";
import type { AreaBrowse } from "@/app/api/areas/browse/route";
import { lineColor, LINE_SHORT } from "@/lib/lines";
import { cn } from "@/lib/utils";

export type PickedArea = { id: string; label: string };
type Hit = PickedArea & { hint: string; kind?: "place" | "hub" | "station" };
const KIND = { place: "📍", hub: "🏙", station: "🚉" } as const;
const KIND_LABEL = { place: "동네", hub: "번화가", station: "역" } as const;

export const RECENT_AREAS_KEY = "gm_recent_areas";

/** "만날 동네 정했어": one search box for places (연남동) and any station (천안역), with recent areas. */
export function AreaPicker({
  value,
  onChange,
  autoFocus,
  region: initialRegion = "capital",
}: {
  value: PickedArea | null;
  onChange: (a: PickedArea | null) => void;
  autoFocus?: boolean;
  /** The 지역 chosen on the first screen: the browser opens on it. */
  region?: string;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [recent, setRecent] = useState<PickedArea[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Browse without typing (owner 2026-11-26): 지역 → 인기 번화가 / 번화가 / 지하철역, every one listed.
  const [tree, setTree] = useState<AreaBrowse | null>(null);
  const [region, setRegion] = useState<string>(initialRegion);
  useEffect(() => setRegion(initialRegion), [initialRegion]);
  const [view, setView] = useState<"top" | "areas" | "stations">("top");
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    // ?v=2: phones may still hold the old shape for a day (the list is cached 24 h); check the shape anyway.
    fetch("/api/areas/browse?v=2")
      .then((r) => (r.ok ? r.json() : []))
      .then((t: AreaBrowse) => setTree(Array.isArray(t) && t.every((x) => Array.isArray(x?.top) && Array.isArray(x?.areas) && Array.isArray(x?.lines)) ? t : []))
      .catch(() => setTree([]));
  }, []);

  useEffect(() => setRecent(read<PickedArea[]>(RECENT_AREAS_KEY, []).slice(0, 6)), []);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!q.trim()) return setHits([]);
    timer.current = setTimeout(() => {
      fetch(`/api/areas?q=${encodeURIComponent(q.trim())}`)
        .then((r) => (r.ok ? r.json() : []))
        .then(setHits)
        .catch(() => setHits([]));
    }, 120);
  }, [q]);

  if (value) {
    return (
      <div className="flex h-[52px] items-center gap-2.5 rounded-2xl border-2 border-foreground bg-card px-4">
        <MapPin className="size-5 shrink-0" />
        <span className="flex-1 truncate text-[16px] font-bold">{value.label}</span>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="동네 다시 고르기"
          className="grid size-9 place-items-center rounded-full text-muted-foreground active:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div>
      <label className="flex h-[52px] items-center gap-2.5 rounded-2xl border border-border bg-card px-4 focus-within:border-foreground">
        <Search className="size-5 shrink-0 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="성수, 연남, 서면…"
          aria-label="만날 동네"
          autoFocus={autoFocus}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
        />
      </label>
      {hits.length > 0 && (
        <ul
          className="mt-2 overflow-hidden rounded-2xl border border-border bg-card"
          role="listbox"
          aria-label="동네 검색 결과"
        >
          {hits.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onChange({ id: h.id, label: h.label });
                  setQ("");
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted"
              >
                <span className="w-5 shrink-0 text-center" aria-hidden>
                  {KIND[h.kind ?? "place"]}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{h.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {KIND_LABEL[h.kind ?? "place"]} · {h.hint}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!q && recent.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-sm text-muted-foreground">최근 본 동네</p>
          <div className="flex flex-wrap gap-1.5">
            {recent.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onChange(a)}
                className="h-9 rounded-full border border-border bg-card px-3.5 text-sm font-medium"
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!q && tree && tree.length > 0 && <Browse tree={tree} region={region} setRegion={setRegion} view={view} setView={setView} line={line} setLine={setLine} onPick={(a) => onChange(a)} />}
    </div>
  );
}

type BrowseProps = {
  tree: AreaBrowse;
  region: string;
  setRegion: (r: string) => void;
  view: "top" | "areas" | "stations";
  setView: (v: "top" | "areas" | "stations") => void;
  line: string | null;
  setLine: (l: string | null) => void;
  onPick: (a: PickedArea) => void;
};

const chip = "h-9 rounded-full border border-border bg-card px-3.5 text-[13px] font-semibold active:bg-muted";

/** 지역 tabs, then 인기 · 번화가 · 지하철역 — each a full list of tappable chips. */
function Browse({ tree, region, setRegion, view, setView, line, setLine, onPick }: BrowseProps) {
  const r = tree.find((t) => t.region === region) ?? tree[0];
  const lineStations = line ? r.lines.find((l) => l.line === line)?.stations : null;
  return (
    <div className="mt-4">
      <HScroll className="flex gap-1.5 pb-2" role="tablist" aria-label="지역">
        {tree.map((t) => (
          <button
            key={t.region}
            type="button"
            role="tab"
            aria-selected={t.region === r.region}
            onClick={() => {
              setRegion(t.region);
              setLine(null);
            }}
            className={cn("h-9 shrink-0 rounded-full px-4 text-[13px] font-bold", t.region === r.region ? "bg-pick text-pick-foreground" : "bg-muted")}
          >
            {t.label}
          </button>
        ))}
      </HScroll>
      <div className="grid grid-cols-3 rounded-xl bg-muted p-0.5 text-[13px] font-semibold" role="tablist" aria-label="무엇으로 고를까">
        {(
          [
            ["top", `인기 ${r.top.length}`],
            ["areas", `번화가 ${r.areas.reduce((a, c) => a + c.items.length, 0)}`],
            ["stations", "지하철역"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={cn("h-9 rounded-[10px]", view === v ? "bg-card shadow-sm" : "text-muted-foreground")}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "top" && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {r.top.map((it) => (
            <button key={it.id} type="button" onClick={() => onPick({ id: it.id, label: it.label })} className={chip}>
              {it.label}
            </button>
          ))}
        </div>
      )}

      {view === "areas" && (
        <div className="mt-3 space-y-3">
          {r.areas.map((c) => (
            <section key={c.city} aria-label={c.city}>
              <h4 className="mb-1 text-[12px] font-semibold text-muted-foreground">{c.city}</h4>
              <div className="flex flex-wrap gap-1.5">
                {c.items.map((it) => (
                  <button key={it.id} type="button" onClick={() => onPick({ id: it.id, label: it.label })} className={chip}>
                    {it.kind === "hub" && <span className="mr-1" aria-hidden>🏙</span>}
                    {it.label}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {view === "stations" && (
        <div className="mt-3">
          <div className="flex flex-wrap gap-1.5">
            {r.lines.map((l) => (
              <button
                key={l.line}
                type="button"
                aria-pressed={line === l.line}
                onClick={() => setLine(line === l.line ? null : l.line)}
                className={cn("flex h-9 items-center gap-1.5 rounded-full border pr-3 pl-1.5 text-[13px] font-semibold", line === l.line ? "border-foreground bg-card" : "border-border bg-card")}
              >
                <span className="inline-grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[11px] font-bold text-white" style={{ background: lineColor(l.line) }}>
                  {LINE_SHORT[l.line] ?? l.line}
                </span>
                {l.line.replace(/^(부산|대구|광주|대전)(?=\d)/, "")}
              </button>
            ))}
          </div>
          {lineStations ? (
            <div className="mt-3 flex flex-wrap gap-1.5 rounded-2xl bg-card p-3" aria-label={`${line} 역`}>
              {lineStations.map((st) => (
                <button key={`${line}-${st.label}`} type="button" onClick={() => onPick({ id: st.id, label: st.label })} className="h-8 rounded-full bg-muted px-3 text-[13px] font-medium active:bg-foreground/10">
                  {st.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[12px] text-muted-foreground">노선을 누르면 역이 나와요</p>
          )}
        </div>
      )}
    </div>
  );
}
