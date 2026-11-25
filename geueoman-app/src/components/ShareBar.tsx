"use client";
import { useState } from "react";
import { anonId, track } from "@/lib/client";
import { kakaoShareAvailable, shareToKakao } from "@/lib/kakaoShare";

/** Creates the share link. Never throws; errors are short Korean messages (§4.4). */
export type RouteShareStop = { label: string; name: string; lat: number; lng: number; url: string; at?: string; walkMin?: number };

export async function createShareLink(input: { queryId?: string; ids: string[]; viaDart: boolean; route?: RouteShareStop[] }): Promise<{ url: string } | { error: string }> {
  try {
    const r = await fetch("/api/share", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ queryId: input.queryId, selectedHotspotIds: input.ids, viaDart: input.viaDart, anonId: anonId(), ...(input.route ? { route: input.route } : {}) }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) return { error: d.error ?? "링크를 못 만들었어요. 조금 있다 다시 해 주세요" };
    track("share_create", { n: input.ids.length, dart: input.viaDart });
    return { url: d.url };
  } catch {
    return { error: "인터넷 연결을 확인해 주세요" };
  }
}

export type ShareSheetData = { url: string; title: string; description: string; origins: string[]; vibe: string };

/** Share sheet: 카카오톡 · 다른 앱 · 링크 복사, with the link always visible for manual copy. */
export function ShareSheet({ data, onClose, onToast }: { data: ShareSheetData; onClose: () => void; onToast: (m: string) => void }) {
  const [copied, setCopied] = useState(false);
  const canNative = typeof navigator !== "undefined" && !!navigator.share;
  const id = data.url.split("/s/")[1] ?? "";
  const origin = data.url.split("/s/")[0];
  const cta = `${origin}/?${new URLSearchParams({ o: data.origins.join(","), add: "1", from: "share", ...(data.vibe !== "any" ? { v: data.vibe } : {}) })}`;
  const btn = "flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[13px] font-semibold";
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="공유하기">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto w-full max-w-md rounded-t-3xl bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="text-[17px] font-bold">공유하기</p>
        {/* What the chat will show (the link card), instead of a line of text. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${data.url}/opengraph-image`}
          alt={data.description}
          width={1200}
          height={630}
          className="mt-3 aspect-[1200/630] w-full rounded-2xl bg-muted object-cover"
        />
        <div className="mt-4 grid grid-cols-3 gap-2">
          {kakaoShareAvailable() && (
            <button
              type="button"
              className={`${btn} bg-[#FEE500] text-[#191919]`}
              onClick={async () => {
                try {
                  await shareToKakao({ url: data.url, ctaUrl: cta, title: data.title, description: data.description, imageUrl: `${data.url}/opengraph-image` });
                  track("share_create", { channel: "kakao", share: id.slice(0, 12) });
                  onClose();
                } catch {
                  onToast("카카오톡을 열 수 없어요. 링크를 복사해 주세요");
                }
              }}
            >
              <span className="text-lg">💬</span>카카오톡
            </button>
          )}
          {canNative && (
            <button
              type="button"
              className={`${btn} bg-card`}
              onClick={async () => {
                try {
                  await navigator.share({ title: data.title, text: data.description, url: data.url });
                  onClose();
                } catch (e) {
                  if ((e as Error)?.name !== "AbortError") onToast("공유 창을 열 수 없어요. 링크를 복사해 주세요");
                }
              }}
            >
              <span className="text-lg">📤</span>다른 앱
            </button>
          )}
          <button
            type="button"
            className={`${btn} bg-card`}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(data.url);
                setCopied(true);
                onToast("링크를 복사했어요");
              } catch {
                onToast("아래 링크를 길게 눌러 복사해 주세요");
              }
            }}
          >
            <span className="text-lg">🔗</span>
            {copied ? "복사했어요" : "링크 복사"}
          </button>
        </div>
        <input
          readOnly
          value={data.url}
          aria-label="공유 링크"
          onFocus={(e) => e.currentTarget.select()}
          className="mt-3 h-11 w-full rounded-xl border border-border bg-card px-3 text-[13px] text-muted-foreground"
        />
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
