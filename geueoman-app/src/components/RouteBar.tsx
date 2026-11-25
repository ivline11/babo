"use client";
import type { RouteLeg } from "@/engine/area";
import { PlaceIcon } from "./PlaceIcon";
import { stopIconRef } from "./routeIcons";

/** Bottom bar: the route's stops as icons in the group's order, plus share. */
export function RouteBar({
  legs,
  title,
  canShare,
  busy,
  onOpen,
  onShare,
}: {
  legs: RouteLeg[];
  title: string;
  canShare: boolean;
  busy: boolean;
  onOpen: () => void;
  onShare: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto grid w-full max-w-md grid-cols-[1fr_auto] gap-2 bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] lg:max-w-xl">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-14 items-center justify-between rounded-2xl bg-foreground px-4 text-background"
      >
        {legs.length ? (
          <>
            <span
              className="flex min-w-0 items-center gap-1 overflow-hidden"
              aria-label={`내 동선 ${legs.length}곳`}
            >
              {legs.map((l) => (
                <span
                  key={l.id}
                  className="animate-pop-in grid size-9 shrink-0 place-items-center rounded-full bg-background text-lg"
                >
                  <PlaceIcon icon={stopIconRef(l)} size={24} />
                </span>
              ))}
            </span>
            <span className="shrink-0 pl-3 text-sm font-semibold">편집</span>
          </>
        ) : (
          <>
            <span className="text-[17px] font-bold">{title}</span>
            <span className="truncate pl-3 text-sm opacity-80">＋ 눌러서 담기</span>
          </>
        )}
      </button>
      {canShare && (
        <button
          type="button"
          disabled={busy}
          onClick={onShare}
          className="h-14 rounded-2xl bg-primary px-5 text-[17px] font-bold text-primary-foreground disabled:opacity-40"
        >
          {busy ? "만드는 중…" : "공유"}
        </button>
      )}
    </div>
  );
}
