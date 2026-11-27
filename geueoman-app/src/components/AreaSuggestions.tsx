"use client";
import { Fragment, useEffect, useState, type Ref } from "react";
import { needsBooking, type RouteStop } from "@/engine/area";
import type { ContentRoute } from "@/engine/contentRoutes";
import { TAB_COLOR } from "@/lib/placeIcons";
import { cn } from "@/lib/utils";

const ROW_PX = 48;
const EVENT_COLOR = "#2e2a38";

/**
 * How many rows fit next to the map (V6-2: "지도랑 사이즈 맞게"): on phones the map takes ~38 % of the screen, so
 * about as many rows as fit in that height; on wide screens the list column has room for all of them.
 */
function useRowsThatFit(): number {
  const [n, setN] = useState(5);
  useEffect(() => {
    const fit = () => setN(window.innerWidth >= 1024 ? 10 : Math.max(4, Math.min(10, Math.floor((window.innerHeight * 0.38) / ROW_PX))));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return n;
}

/** "놀거리 동선" → "놀거리"; rows with the same kind sit under one heading (V8: no repeated titles). */
const groupOf = (r: ContentRoute) => r.title.replace(/ 동선$/, "");

/** The flow as a small line map: a tab-coloured node per stop, joined by a line (the app's 노선도 look). */
function FlowLine({ r }: { r: ContentRoute }) {
  return (
    <span className="flex min-w-0 items-center overflow-hidden">
      {r.flow.map((label, i) => {
        const s = r.stops[i];
        const color = s?.event ? EVENT_COLOR : s ? TAB_COLOR[s.tab] : EVENT_COLOR;
        return (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden className="mx-1 h-[2px] w-3 shrink-0 rounded-full bg-foreground/25" />}
            <span className="flex shrink-0 items-center gap-1">
              <span aria-hidden className="size-2.5 rounded-full border-2 bg-card" style={{ borderColor: color }} />
              <span className="text-[14px] font-bold whitespace-nowrap">{label}</span>
              {s && needsBooking(s) && <span className="text-[11px] font-semibold text-muted-foreground">예약</span>}
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}

/**
 * Suggested routes as short rows, flow only (checklist V6-2 / V8): grouped by kind, each row a small line map
 * "● 식사 ─ ● 방탈출 ─ ● 카페". No icons, names or prices. Tapping a row shows it on the map; 담기 puts the real
 * places into the route. Only the row on the map has a filled button.
 */
export function AreaSuggestions({
  ref,
  routeLength,
  anchors,
  cards,
  previewKey,
  onPreview,
  onTake,
}: {
  ref: Ref<HTMLElement>;
  routeLength: number;
  anchors: RouteStop[];
  cards: ContentRoute[] | null;
  previewKey: string | null;
  onPreview: (r: ContentRoute) => void;
  onTake: (r: ContentRoute) => void;
}) {
  const fit = useRowsThatFit();
  const [all, setAll] = useState(false);
  const shown = all ? (cards ?? []) : (cards ?? []).slice(0, fit);
  // Keep the first-appearance order of the kinds (picks first), rows in their own order within a kind.
  const groups: { name: string; rows: ContentRoute[] }[] = [];
  for (const r of shown) {
    const g = groups.find((x) => x.name === groupOf(r));
    if (g) g.rows.push(r);
    else groups.push({ name: groupOf(r), rows: [r] });
  }

  return (
    <section ref={ref} aria-labelledby="suggested-h" className="scroll-mt-2 pt-4">
      <h2 id="suggested-h" className="px-5 text-lg font-bold lg:px-0">
        {routeLength ? "고른 곳 기준 추천" : "추천 동선"}
      </h2>
      {routeLength > 0 && (
        <p className="px-5 text-sm text-muted-foreground lg:px-0">📌 {anchors.map((r) => r.name).join(", ")} 근처로 채웠어요</p>
      )}
      {!cards && (
        <ul className="mt-2 space-y-1.5 px-5 lg:px-0" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex h-11 animate-pulse items-center rounded-xl bg-muted px-3.5 text-sm text-muted-foreground">
              {i === 0 ? "동선 짜는 중…" : ""}
            </li>
          ))}
        </ul>
      )}
      {cards && !cards.length && (
        <p className="mx-5 mt-2 rounded-2xl bg-muted p-4 text-sm lg:mx-0">
          {routeLength ? "근처에 더 없어요. 직접 골라주세요" : "추천할 동선을 못 찾았어요. 아래에서 골라 담아보세요"}
        </p>
      )}
      {groups.map((g) => (
        <div key={g.name} className="mt-3 px-5 lg:px-0">
          <h3 className="text-[12px] font-semibold text-muted-foreground">{g.name}</h3>
          <ul className="mt-1 space-y-1">
            {g.rows.map((r) => {
              const on = previewKey === r.key;
              return (
                <li
                  key={r.key}
                  className={cn("-mx-2 flex h-12 items-center gap-2 rounded-xl px-2 transition-colors", on ? "bg-card shadow-sm" : "active:bg-muted")}
                >
                  <button
                    type="button"
                    onClick={() => onPreview(r)}
                    aria-pressed={on}
                    aria-label={`${r.title}: ${r.flow.join(", ")} 지도에서 보기`}
                    className="flex min-w-0 flex-1 items-center text-left"
                  >
                    <FlowLine r={r} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTake(r)}
                    className={cn(
                      "h-8 shrink-0 rounded-lg px-3 text-[12px] font-bold",
                      on ? "bg-primary text-primary-foreground" : "border border-foreground/20 text-foreground",
                    )}
                  >
                    {routeLength ? "이걸로" : "담기"}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {cards && cards.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="mx-5 mt-1 h-10 text-sm font-semibold text-muted-foreground lg:mx-0">
          동선 {cards.length - shown.length}개 더 보기
        </button>
      )}
    </section>
  );
}
