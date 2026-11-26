"use client";
import { Check, ExternalLink, Heart, Plus } from "lucide-react";
import { MAP_ONLY_TABS, type AreaPlace } from "@/engine/area";
import { placeIconRef, specialIconRef } from "@/lib/placeIcons";
import { cn } from "@/lib/utils";
import { PlaceIcon } from "./PlaceIcon";

/**
 * One place in the area list. Touch-first (owner test on a phone, 2026-11-26):
 * - the row selects the place (map moves there); the Kakao Map link appears only on the selected row, so a thumb
 *   aiming at 담기 never lands on a link that leaves the app
 * - 담기 is a wide 44 px pill with a word on it, not a small ＋ next to another round button
 * - 숙박 (map-only) has no 담기
 * - ♡ 찜 (checklist N1) sits left of 담기 with a gap, so the two never get mixed up
 */
export function AreaPlaceRow({
  place: p,
  selected,
  inRoute,
  distText,
  onSelect,
  onToggle,
  onOpenLink,
  saved,
  onSave,
}: {
  place: AreaPlace;
  selected: boolean;
  inRoute: boolean;
  distText: string;
  onSelect: () => void;
  onToggle: () => void;
  onOpenLink: () => void;
  saved: boolean;
  onSave: () => void;
}) {
  const mapOnly = MAP_ONLY_TABS.has(p.tab);
  return (
    <li data-id={p.id}>
      <div
        className={cn(
          "rounded-2xl border-2 bg-card transition-colors",
          selected ? "border-foreground" : "border-transparent",
        )}
      >
        <div className="flex items-center gap-2 p-3">
          <button type="button" onClick={onSelect} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-xl">
              <PlaceIcon icon={placeIconRef(p.tab, p.sub)} size={28} />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1">
                <span className="truncate text-base font-bold">{p.name}</span>
                {p.hot && (
                  <span aria-label="요즘 많이 언급됨">
                    <PlaceIcon icon={specialIconRef("hot")} size={16} />
                  </span>
                )}
              </span>
              <span className="block truncate text-sm text-muted-foreground">
                {p.category} · {distText}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={onSave}
            aria-pressed={saved}
            aria-label={saved ? `${p.name} 찜 풀기` : `${p.name} 찜하기`}
            className="mr-1 grid size-11 shrink-0 place-items-center rounded-full active:bg-muted"
          >
            <Heart className={cn("size-5", saved ? "fill-[#ff4d6d] text-[#ff4d6d]" : "text-muted-foreground")} />
          </button>
          {!mapOnly && (
            <button
              type="button"
              onClick={onToggle}
              aria-pressed={inRoute}
              aria-label={inRoute ? `${p.name} 동선에서 빼기` : `${p.name} 동선에 담기`}
              className={cn(
                "flex h-11 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-bold transition-colors active:scale-95",
                inRoute ? "bg-signal text-foreground" : "border-2 border-foreground/15 text-foreground",
              )}
            >
              {inRoute ? <Check className="size-4" strokeWidth={3} /> : <Plus className="size-4" strokeWidth={2.5} />}
              {inRoute ? "담음" : "담기"}
            </button>
          )}
        </div>
        {(selected || mapOnly) && (
          <a
            href={p.url}
            target="_blank"
            rel="noreferrer"
            onClick={onOpenLink}
            className="flex h-10 items-center gap-1 border-t border-border px-4 text-sm font-semibold text-muted-foreground"
          >
            카카오맵에서 자세히 보기 <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>
    </li>
  );
}
