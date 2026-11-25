"use client";
import { useEffect, useState, type Ref } from "react";
import type { RouteStop } from "@/engine/area";
import type { ContentRoute } from "@/engine/contentRoutes";
import { cn } from "@/lib/utils";

const ROW_PX = 48;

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

/**
 * Suggested routes as short rows, flow only (checklist V6-2): "놀거리 동선 · 식사 → 방탈출 → 카페 · [담기]".
 * No icons, names or prices. Tapping a row shows it on the map; 담기 puts the real places into the route.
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
  anchorIds?: Set<string>;
  cards: ContentRoute[] | null;
  previewKey: string | null;
  onPreview: (r: ContentRoute) => void;
  onTake: (r: ContentRoute) => void;
}) {
  const fit = useRowsThatFit();
  const [all, setAll] = useState(false);
  const shown = all ? (cards ?? []) : (cards ?? []).slice(0, fit);

  return (
    <section ref={ref} aria-labelledby="suggested-h" className="scroll-mt-2 pt-4">
      <h2 id="suggested-h" className="px-5 text-lg font-extrabold lg:px-0">
        {routeLength ? "고른 곳 기준 추천" : "추천 동선"}
      </h2>
      {routeLength > 0 && (
        <p className="px-5 text-sm text-muted-foreground lg:px-0">
          📌 {anchors.map((r) => r.name).join(", ")} 근처로 채웠어요
        </p>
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
      {shown.length > 0 && (
        <ul className="mt-2 divide-y divide-border/60 px-5 lg:px-0">
          {shown.map((r) => {
            const on = previewKey === r.key;
            return (
              <li key={r.key} className={cn("-mx-2 flex h-12 items-center gap-2 rounded-xl px-2", on && "bg-muted")}>
                <button
                  type="button"
                  onClick={() => onPreview(r)}
                  aria-pressed={on}
                  aria-label={`${r.title}: ${r.flow.join(", ")} 지도에서 보기`}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="w-[4.75rem] shrink-0 truncate text-[13px] font-semibold text-muted-foreground">{r.title}</span>
                  <span className="truncate text-[15px] font-bold">{r.flow.join(" → ")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTake(r)}
                  className="h-8 shrink-0 rounded-lg bg-foreground px-3 text-[13px] font-bold text-background"
                >
                  {routeLength ? "이걸로" : "담기"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {cards && cards.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="mx-5 mt-1 h-10 text-sm font-semibold text-muted-foreground lg:mx-0">
          동선 {cards.length - shown.length}개 더 보기
        </button>
      )}
    </section>
  );
}
