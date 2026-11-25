"use client";
import { useEffect, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import { read } from "@/lib/client";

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
}: {
  value: PickedArea | null;
  onChange: (a: PickedArea | null) => void;
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [recent, setRecent] = useState<PickedArea[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Browse without typing: 도/광역시 → 시/구 → places (가나다순).
  const [tree, setTree] = useState<
    | {
        sido: string;
        cities: { city: string; items: (PickedArea & { kind: "place" | "hub" })[] }[];
      }[]
    | null
  >(null);
  const [sido, setSido] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/areas/browse")
      .then((r) => (r.ok ? r.json() : []))
      .then(setTree)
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
        <span className="flex-1 truncate text-[17px] font-bold">{value.label}</span>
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
          placeholder="성수, 연남동, 천안역…"
          aria-label="만날 동네"
          autoFocus={autoFocus}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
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
      {!q && tree && tree.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-sm text-muted-foreground">지역에서 고르기</p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {tree.map((t) => (
              <button
                key={t.sido}
                type="button"
                aria-pressed={sido === t.sido}
                onClick={() => {
                  setSido(sido === t.sido ? null : t.sido);
                  setCity(null);
                }}
                className={`h-9 shrink-0 rounded-full border px-3.5 text-sm font-semibold ${sido === t.sido ? "border-foreground bg-foreground text-background" : "border-border bg-card"}`}
              >
                {t.sido}
              </button>
            ))}
          </div>
          {sido && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tree
                .find((t) => t.sido === sido)!
                .cities.map((c) => (
                  <button
                    key={c.city}
                    type="button"
                    aria-pressed={city === c.city}
                    onClick={() => setCity(city === c.city ? null : c.city)}
                    className={`h-8 rounded-full px-3 text-[13px] font-medium ${city === c.city ? "bg-signal font-bold" : "bg-muted"}`}
                  >
                    {c.city}
                    <span className="ml-1 text-xs text-muted-foreground">{c.items.length}</span>
                  </button>
                ))}
            </div>
          )}
          {sido && city && (
            <ul
              className="mt-2 overflow-hidden rounded-2xl border border-border bg-card"
              aria-label={`${city} 동네`}
            >
              {tree
                .find((t) => t.sido === sido)!
                .cities.find((c) => c.city === city)!
                .items.map((it) => (
                  <li key={it.id}>
                    <button
                      type="button"
                      onClick={() => onChange({ id: it.id, label: it.label })}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted"
                    >
                      <span className="w-5 shrink-0 text-center" aria-hidden>
                        {KIND[it.kind]}
                      </span>
                      <span className="truncate font-semibold">{it.label}</span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
