"use client";
import Link from "next/link";
import { ArrowLeft, ChevronRight, ExternalLink, Heart } from "lucide-react";
import { placeIconRef } from "@/lib/placeIcons";
import { useSaved, type SavedPlace } from "@/lib/saved";
import { PlaceIcon } from "./PlaceIcon";

/**
 * Every 찜 on this device, grouped by the area it was saved in (newest area first). Tapping an area opens its screen
 * on the 찜 tab, where the places can go into a route.
 */
export function SavedList() {
  const { list, remove } = useSaved();
  const groups: { id: string; label: string; places: SavedPlace[] }[] = [];
  for (const p of list) {
    const g = groups.find((x) => x.id === p.areaId);
    if (g) g.places.push(p);
    else groups.push({ id: p.areaId, label: p.areaLabel, places: [p] });
  }
  return (
    <div className="mx-auto min-h-dvh max-w-md pb-16">
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <Link href="/" aria-label="뒤로" className="grid size-10 place-items-center rounded-full active:bg-muted">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-[20px] font-extrabold">찜</h1>
        <span className="text-sm text-muted-foreground">{list.length}곳</span>
      </header>
      {!list.length && (
        <p className="mx-5 mt-4 rounded-2xl bg-muted p-5 text-center text-[14px]">
          아직 찜한 곳이 없어요.
          <br />
          동네 화면 목록에서 ♡를 눌러 모아보세요
        </p>
      )}
      <div className="space-y-5 px-5 pt-2">
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`g-${g.id}`}>
            <Link
              href={`/place/${encodeURIComponent(g.id)}?saved=1`}
              className="flex h-11 items-center justify-between rounded-xl active:bg-muted"
            >
              <h2 id={`g-${g.id}`} className="text-lg font-extrabold">
                {g.label} <span className="text-sm font-semibold text-muted-foreground">{g.places.length}곳</span>
              </h2>
              <span className="flex items-center gap-0.5 text-sm font-semibold text-muted-foreground">
                동선 짜기 <ChevronRight className="size-4" />
              </span>
            </Link>
            <ul className="mt-1 space-y-1.5">
              {g.places.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-card p-2.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted">
                    <PlaceIcon icon={placeIconRef(p.tab, p.sub)} size={24} />
                  </span>
                  <a href={p.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{p.name}</span>
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      {p.category} <ExternalLink className="size-3" />
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => remove(p.id)}
                    aria-label={`${p.name} 찜 풀기`}
                    className="grid size-11 shrink-0 place-items-center rounded-full active:bg-muted"
                  >
                    <Heart className="size-5 fill-[#ff4d6d] text-[#ff4d6d]" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
