"use client";
import { Heart } from "lucide-react";
import { HScroll } from "./HScroll";
import { AREA_TABS, TAB_BY_ID, type AreaTabId } from "@/engine/area";
import { placeIconRef, specialIconRef } from "@/lib/placeIcons";
import { cn } from "@/lib/utils";
import { PlaceIcon } from "./PlaceIcon";

/**
 * Chips shown first in a tab (owner feedback 2026-11-27): display order only — the order in AREA_TABS decides which
 * chip a place is filed under, so it stays as it is.
 */
const CHIP_FIRST: Partial<Record<AreaTabId, string[]>> = {
  drink: ["wine", "izakaya", "whisky", "craft", "rooftop", "pocha", "trad", "lp"],
  // 쇼핑 · 문화 · 체험 · 놀거리 · 야외 (owner 2026-11-27): where most people go and the biggest places first.
  shop: ["dept", "mall", "underground", "clothes", "beauty", "living", "select", "popup", "props", "vintage", "books", "shoes", "stationery", "gacha", "goods"],
  culture: ["cinema", "exhibit", "gallery", "stage", "aquarium"],
  exp: ["photo", "craft", "spa", "nail", "fortune", "animal", "massage", "hanbok"],
  outdoor: ["park", "walk", "sight", "market", "view", "themepark"],
  sport: ["climbing", "bowling", "pingpong", "skate", "tennis"],
  indoor: ["karaoke", "escape", "board", "arcade", "claw", "comic", "pc", "ps", "vr"],
};
function orderedSubs<T extends { id: string }>(tab: AreaTabId, subs: T[]): T[] {
  const first = CHIP_FIRST[tab] ?? [];
  const rank = (id: string) => (first.includes(id) ? first.indexOf(id) : first.length + subs.findIndex((s) => s.id === id));
  return [...subs].sort((a, b) => rank(a.id) - rank(b.id));
}

/** Sticky tabs (식사·카페 …) and the open tab's chips; nothing is open at first (empty map). */
export function AreaTabs({
  savedCount,
  savedActive,
  onSaved,
  tab,
  sub,
  hotOnly,
  showHot,
  aroundName,
  loadingSub,
  onTab,
  onSub,
  onHotOnly,
}: {
  /** 찜 (checklist N1): saved places in this area, first in the row. */
  savedCount: number;
  savedActive: boolean;
  onSaved: () => void;
  tab: AreaTabId | null;
  sub: string | null;
  hotOnly: boolean;
  showHot: boolean;
  aroundName?: string;
  /** The chip whose list is still on its way (shows a spinner on it). */
  loadingSub?: string | null;
  onTab: (id: AreaTabId) => void;
  onSub: (id: string) => void;
  onHotOnly: () => void;
}) {
  const tabDef = tab ? TAB_BY_ID.get(tab)! : null;
  return (
    <nav className="sticky top-0 z-10 -mb-px bg-background/95 pt-3 backdrop-blur" aria-label="분류">
      <HScroll className="flex gap-1.5 px-5 pb-2 lg:px-0">
        <button
          type="button"
          aria-pressed={savedActive}
          onClick={onSaved}
          className={cn(
            "flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[14px] font-semibold",
            savedActive ? "border-pick-border bg-pick text-pick-foreground" : "border-border bg-card",
          )}
        >
          <Heart className={cn("size-4", savedCount ? "fill-[#ff4d6d] text-[#ff4d6d]" : "")} />찜{savedCount ? ` ${savedCount}` : ""}
        </button>
        {AREA_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => onTab(t.id)}
            className={cn(
              "flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[14px] font-semibold",
              tab === t.id
                ? "border-pick-border bg-pick text-pick-foreground"
                : "border-border bg-card",
            )}
          >
            <PlaceIcon icon={placeIconRef(t.id, null)} size={20} />
            {t.label}
          </button>
        ))}
      </HScroll>
      <HScroll className="flex gap-1.5 px-5 pb-3 lg:px-0">
        {showHot && (
          <button
            type="button"
            aria-pressed={hotOnly}
            onClick={onHotOnly}
            className={cn(
              "flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-bold",
              hotOnly ? "bg-pick text-pick-foreground" : "bg-muted text-foreground/80",
            )}
          >
            <PlaceIcon icon={specialIconRef("hot")} size={16} /> 핫플만
          </button>
        )}
        {(tabDef ? orderedSubs(tabDef.id, tabDef.subs) : []).map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={sub === s.id}
            onClick={() => onSub(s.id)}
            className={cn(
              "flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium",
              sub === s.id ? "bg-pick font-bold text-pick-foreground ring-1 ring-pick-border" : "bg-muted text-foreground/80",
            )}
          >
            {loadingSub === s.id ? (
              <span
                className="size-4 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground"
                aria-label="불러오는 중"
              />
            ) : (
              <PlaceIcon icon={placeIconRef(tabDef!.id, s.id)} size={18} />
            )}
            {s.label}
          </button>
        ))}
      </HScroll>
      {aroundName && (
        <p className="px-5 pb-2 text-sm font-semibold lg:px-0">📍 {aroundName} 근처</p>
      )}
    </nav>
  );
}
