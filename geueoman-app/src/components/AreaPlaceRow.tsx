"use client";
import { Check, ExternalLink, Plus } from "lucide-react";
import type { AreaPlace } from "@/engine/area";
import { placeIconRef, specialIconRef } from "@/lib/placeIcons";
import { cn } from "@/lib/utils";
import { PlaceIcon } from "./PlaceIcon";

/** One place in the area list: select (moves the map), ＋ to the route, open on Kakao Map. */
export function AreaPlaceRow({
  place: p,
  selected,
  inRoute,
  distText,
  onSelect,
  onToggle,
  onOpenLink,
}: {
  place: AreaPlace;
  selected: boolean;
  inRoute: boolean;
  distText: string;
  onSelect: () => void;
  onToggle: () => void;
  onOpenLink: () => void;
}) {
  return (
    <li data-id={p.id}>
      <div
        className={cn(
          "flex items-center gap-3 rounded-2xl border-2 bg-card p-3.5 transition-colors",
          selected ? "border-foreground" : "border-transparent",
        )}
      >
        <button
          type="button"
          onClick={onSelect}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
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
          onClick={onToggle}
          aria-pressed={inRoute}
          aria-label={inRoute ? `${p.name} 동선에서 빼기` : `${p.name} 동선에 담기`}
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full border-2",
            inRoute ? "border-foreground bg-signal" : "border-border",
          )}
        >
          {inRoute ? <Check className="size-4" strokeWidth={3} /> : <Plus className="size-4" />}
        </button>
        <a
          href={p.url}
          target="_blank"
          rel="noreferrer"
          onClick={onOpenLink}
          aria-label={`${p.name} 카카오맵에서 보기`}
          className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
        >
          <ExternalLink className="size-4" />
        </a>
      </div>
    </li>
  );
}
