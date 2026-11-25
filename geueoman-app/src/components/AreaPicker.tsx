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
export function AreaPicker({ value, onChange, autoFocus }: { value: PickedArea | null; onChange: (a: PickedArea | null) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [recent, setRecent] = useState<PickedArea[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        <button type="button" onClick={() => onChange(null)} aria-label="동네 다시 고르기" className="grid size-9 place-items-center rounded-full text-muted-foreground active:bg-muted">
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
        <ul className="mt-2 overflow-hidden rounded-2xl border border-border bg-card" role="listbox" aria-label="동네 검색 결과">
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
              <button key={a.id} type="button" onClick={() => onChange(a)} className="h-9 rounded-full border border-border bg-card px-3.5 text-sm font-medium">
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
