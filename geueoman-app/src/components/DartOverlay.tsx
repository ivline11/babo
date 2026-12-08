"use client";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { dartIndex } from "@/engine/recommend";

export type DartOption = { hotspotId: string; label: string; blurb?: string };

/** "그냥 정해줘": spins through the top-10 and lands on a seeded weighted pick. */
export function DartOverlay({
  pool,
  seed,
  onOpen,
  onRetry,
  onClose,
}: {
  pool: DartOption[];
  seed: number;
  /** Open the picked area's screen (its suggested routes). */
  onOpen: (o: DartOption) => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const target = dartIndex(pool.length, seed);
  const [i, setI] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setDone(false);
    let step = 0;
    const n = pool.length;
    const total = n * 2 + target; // total % n === target
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      step++;
      setI(step % n);
      if (step >= total) return setDone(true);
      timer = setTimeout(tick, 40 + (step / total) ** 3 * 320);
    };
    timer = setTimeout(tick, 60);
    return () => clearTimeout(timer);
  }, [seed, target, pool.length]);

  const cur = pool[done ? target : i];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-8" role="dialog" aria-modal="true" aria-label="다트">
      <div className="relative w-full max-w-sm rounded-3xl bg-background p-6 text-center">
        <button type="button" onClick={onClose} aria-label="닫기" className="absolute top-2 right-2 z-10 grid size-11 place-items-center rounded-full text-muted-foreground active:bg-muted">
          <X className="size-5" />
        </button>
        <div className={`mx-auto mb-4 text-5xl ${done ? "animate-pop-in" : "animate-[dart-spin_.6s_linear_infinite]"}`}>🎯</div>
        <p className="text-sm font-semibold text-muted-foreground">{done ? "여기 당첨!" : "던지는 중…"}</p>
        <p key={cur?.hotspotId} className={`mt-1 text-3xl font-bold ${done ? "animate-pop-in text-primary" : ""}`}>{cur?.label}</p>
        {done && cur.blurb && <p className="mt-1 text-sm text-muted-foreground">{cur.blurb}</p>}
        {/* Owner 2026-12-08: throw again or go see the routes. Sharing starts from the results or the area screen. */}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button type="button" disabled={!done} onClick={onRetry} className="h-12 rounded-xl bg-muted font-semibold disabled:opacity-40">
            다시 던지기
          </button>
          <button type="button" disabled={!done} onClick={() => onOpen(cur)} className="h-12 rounded-xl bg-primary font-bold text-primary-foreground disabled:opacity-40">
            추천 동선 보기
          </button>
        </div>
      </div>
    </div>
  );
}
