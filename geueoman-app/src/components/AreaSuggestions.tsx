"use client";
import type { Ref } from "react";
import type { RouteStop, SuggestedRoute } from "@/engine/area";
import { specialIconRef } from "@/lib/placeIcons";
import { PlaceIcon } from "./PlaceIcon";
import { stopIconRef } from "./routeIcons";

/** Ready-made routes (nothing picked yet) or routes built around the picked places (checklist v2 G). */
export function AreaSuggestions({
  ref,
  routeLength,
  anchors,
  anchorIds,
  cards,
  onTake,
}: {
  ref: Ref<HTMLElement>;
  routeLength: number;
  anchors: RouteStop[];
  anchorIds: Set<string>;
  cards: SuggestedRoute[] | null;
  onTake: (r: SuggestedRoute) => void;
}) {
  return (
    <section ref={ref} aria-labelledby="suggested-h" className="scroll-mt-2 pt-4">
      <h2 id="suggested-h" className="px-5 text-lg font-extrabold lg:px-0">
        {routeLength ? "고른 곳 기준 추천" : "추천 동선"}
      </h2>
      {routeLength > 0 && (
        <p className="px-5 text-sm text-muted-foreground lg:px-0">
          📌 {anchors.map((r) => r.name).join(", ")} 기준으로 근처에서 채웠어요
        </p>
      )}
      {!cards && (
        <div className="mt-2 flex gap-2.5 px-5 lg:px-0" aria-busy="true">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="grid h-40 w-64 shrink-0 animate-pulse place-items-center rounded-2xl bg-muted text-sm text-muted-foreground"
            >
              {i === 0 ? "동선 짜는 중…" : ""}
            </div>
          ))}
        </div>
      )}
      {cards && !cards.length && (routeLength === 0 || routeLength < 3) && (
        <p className="mx-5 mt-2 rounded-2xl bg-muted p-4 text-sm lg:mx-0">
          {routeLength
            ? "근처에 더 없어요. 직접 골라주세요"
            : "추천할 동선을 못 찾았어요. 아래에서 골라 담아보세요"}
        </p>
      )}
      <div className="mt-2 flex gap-2.5 overflow-x-auto px-5 pb-1 lg:px-0">
        {(cards ?? []).map((r) => (
          <div key={r.kind} className="w-64 shrink-0 rounded-2xl bg-card p-4">
            <p className="flex items-center gap-1 text-[15px] font-bold">
              {(r.kind === "hot" || r.kind === "event") && (
                <PlaceIcon icon={specialIconRef(r.kind === "hot" ? "hot" : "event")} size={18} />
              )}
              {r.title}
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-xl" aria-hidden>
              {r.stops.map((x, i) => (
                <span key={x.id} className="flex items-center gap-1.5">
                  {i > 0 && <span className="text-sm text-muted-foreground">→</span>}
                  <span className="relative">
                    <PlaceIcon icon={stopIconRef(x)} size={26} />
                    {anchorIds.has(x.id) && (
                      <span className="absolute -top-2 -right-2 text-xs">📌</span>
                    )}
                  </span>
                </span>
              ))}
            </p>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {r.stops.map((x) => x.name).join(" · ")}
            </p>
            <button
              type="button"
              onClick={() => onTake(r)}
              className="mt-3 h-10 w-full rounded-xl bg-foreground text-sm font-bold text-background"
            >
              {routeLength ? "이걸로" : "담기"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
