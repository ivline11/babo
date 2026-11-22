"use client";
import { useState } from "react";
import { anonId, track } from "@/lib/client";

export type ShareOutcome =
  | { kind: "shared" | "copied"; url: string }
  | { kind: "aborted" }
  | { kind: "manual"; url: string } // couldn't share or copy → show the link to copy by hand
  | { kind: "error"; message: string };

/** Never throws and never surfaces raw/English browser errors (§4.4). */
export async function shareResult(input: { queryId: string; ids: string[]; viaDart: boolean; title: string }): Promise<ShareOutcome> {
  let url: string;
  try {
    const r = await fetch("/api/share", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ queryId: input.queryId, selectedHotspotIds: input.ids, viaDart: input.viaDart, anonId: anonId() }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) return { kind: "error", message: d.error ?? "공유 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요" };
    url = d.url;
  } catch {
    return { kind: "error", message: "인터넷 연결을 확인해 주세요" };
  }
  track("share_create", { n: input.ids.length, dart: input.viaDart });
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({ title: "우리 여기서 만나요?", text: input.title, url });
      return { kind: "shared", url };
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return { kind: "aborted" };
      // other share failures fall through to copying
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return { kind: "copied", url };
  } catch {
    return { kind: "manual", url };
  }
}

/** Fallback when the browser blocks sharing and copying: the link, pre-selected, with a copy button. */
export function ManualCopy({ url, onClose }: { url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/40 sm:place-items-center" role="dialog" aria-modal="true" aria-label="링크 복사">
      <button type="button" aria-label="닫기" className="absolute inset-0" onClick={onClose} />
      <div className="animate-sheet-up relative w-full max-w-md rounded-t-3xl bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <p className="text-[17px] font-bold">링크를 직접 복사해 주세요</p>
        <p className="mt-1 text-sm text-muted-foreground">이 브라우저에서는 바로 공유할 수 없어요. 아래 링크를 길게 눌러 복사해서 보내 주세요.</p>
        <input
          readOnly
          value={url}
          aria-label="공유 링크"
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
          className="mt-3 h-12 w-full rounded-xl border border-border bg-card px-3 text-[15px] font-medium"
        />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className="h-12 rounded-xl bg-muted font-semibold">닫기</button>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
            className="h-12 rounded-xl bg-foreground font-bold text-background"
          >
            {copied ? "복사했어요" : "복사하기"}
          </button>
        </div>
      </div>
    </div>
  );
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
        className="h-14 rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground disabled:opacity-60"
      >
        {busy ? "만드는 중…" : `공유하기${count ? ` (${count})` : ""}`}
      </button>
    </div>
  );
}
