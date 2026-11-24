"use client";
import { useEffect, useState } from "react";
import { dartIndex } from "@/engine/recommend";
import { shownMinutes } from "@/engine/minutes";

export type DartOption = { hotspotId: string; label: string; worst: number };

/** "그냥 정해줘": spins through the top-10 and lands on a seeded weighted pick. */
export function DartOverlay({
  pool,
  seed,
  onPick,
  onOpen,
  onRetry,
  onClose,
}: {
  pool: DartOption[];
  seed: number;
  onPick: (o: DartOption) => void;
  /** Open the picked area's screen. */
  onOpen?: (o: DartOption) => void;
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
      <div className="w-full max-w-sm rounded-3xl bg-background p-6 text-center">
        <div className={`mx-auto mb-4 text-5xl ${done ? "animate-pop-in" : "animate-[dart-spin_.6s_linear_infinite]"}`}>🎯</div>
        <p className="text-sm font-semibold text-muted-foreground">{done ? "여기 당첨!" : "던지는 중…"}</p>
        <p key={cur?.hotspotId} className={`mt-1 text-3xl font-extrabold ${done ? "animate-pop-in text-primary" : ""}`}>{cur?.label}</p>
        {done && <p className="mt-1 text-sm text-muted-foreground">가장 먼 사람도 약 {shownMinutes(cur.worst)}분</p>}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button type="button" onClick={done ? onRetry : onClose} className="h-12 rounded-xl bg-muted font-semibold">
            {done ? "다시 던지기" : "닫기"}
          </button>
          <button type="button" disabled={!done} onClick={() => onPick(cur)} className="h-12 rounded-xl bg-primary font-bold text-primary-foreground disabled:opacity-40">
            공유하기
          </button>
        </div>
        {done && onOpen && (
          <button type="button" onClick={() => onOpen(cur)} className="mt-3 text-sm font-semibold underline underline-offset-4">
            {cur.label}에서 뭐 할지 보기
          </button>
        )}
      </div>
    </div>
  );
}
