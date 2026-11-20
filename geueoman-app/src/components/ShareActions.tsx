"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { anonId, track } from "@/lib/client";

export function ShareOpenTracker({ id }: { id: string }) {
  useEffect(() => track("share_open", { share: id.slice(0, 12) }), [id]);
  return null;
}

export function ReactButton({ shareId, hotspotId, initial, enabled }: { shareId: string; hotspotId: string; initial: number; enabled: boolean }) {
  const [count, setCount] = useState(initial);
  const [mine, setMine] = useState(false);
  if (!enabled) return null;
  return (
    <button
      type="button"
      disabled={mine}
      onClick={async () => {
        setMine(true);
        setCount((c) => c + 1);
        track("share_react", { hotspot: hotspotId });
        try {
          const r = await fetch(`/api/share/${shareId}/react`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ hotspotId, anonId: anonId() }),
          });
          if (r.ok) setCount((await r.json()).counts[hotspotId] ?? 0);
        } catch {
          /* keep optimistic */
        }
      }}
      className="flex h-9 items-center gap-1 rounded-full border border-border bg-card px-3 text-sm font-semibold disabled:border-foreground"
      aria-label="좋아요"
    >
      👍 <span className="tabular-nums">{count}</span>
    </button>
  );
}

export function ShareCta({ href }: { href: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-md bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Link
        href={href}
        onClick={() => track("share_cta_click")}
        className="grid h-14 w-full place-items-center rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground shadow-[0_6px_20px_-6px_rgba(255,90,54,.6)]"
      >
        나도 장소 추천받기
      </Link>
    </div>
  );
}
