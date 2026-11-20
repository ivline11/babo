"use client";
import { useState } from "react";
import { anonId, track } from "@/lib/client";

export async function shareResult(input: { queryId: string; ids: string[]; viaDart: boolean; title: string }): Promise<string> {
  const r = await fetch("/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ queryId: input.queryId, selectedHotspotIds: input.ids, viaDart: input.viaDart, anonId: anonId() }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error ?? "공유하지 못했어요");
  track("share_create", { n: input.ids.length, dart: input.viaDart });
  const url: string = d.url;
  if (navigator.share) {
    try {
      await navigator.share({ title: "우리 여기서 만나요?", text: input.title, url });
      return "공유했어요";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "";
    }
  }
  await navigator.clipboard.writeText(url);
  return "링크를 복사했어요";
}

export function ShareBar({ count, onDart, onShare }: { count: number; onDart: () => void; onShare: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto grid w-full max-w-md grid-cols-[1fr_1.6fr] gap-2 bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <button type="button" onClick={onDart} className="h-14 rounded-2xl border border-border bg-card text-[16px] font-bold active:bg-muted">
        🎯 다트 던지기
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onShare().finally(() => setBusy(false));
        }}
        className="h-14 rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground shadow-[0_6px_20px_-6px_rgba(255,90,54,.6)] disabled:opacity-60"
      >
        {busy ? "만드는 중…" : `공유하기${count ? ` (${count})` : ""}`}
      </button>
    </div>
  );
}
