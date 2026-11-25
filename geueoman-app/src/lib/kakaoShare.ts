"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
const SDK = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js";
const SRI = "sha384-DKYJZ8NLiK8MN4/C5P2dtSmLQ4KwPaoqAfyA/DfmEc1VDxu4yyC7wy6K1Hs90nka";
const KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
let loading: Promise<any> | null = null;

export const kakaoShareAvailable = () => !!KEY;

function load(): Promise<any> {
  if (!KEY) return Promise.reject(new Error("no key"));
  const w = window as any;
  if (w.Kakao?.Share) return Promise.resolve(w.Kakao);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SDK;
    s.integrity = SRI;
    s.crossOrigin = "anonymous";
    s.async = true;
    s.onload = () => resolve(w.Kakao);
    s.onerror = () => {
      loading = null;
      reject(new Error("sdk"));
    };
    document.head.appendChild(s);
  });
  return loading.then((Kakao) => {
    if (!Kakao.isInitialized()) Kakao.init(KEY);
    return Kakao;
  });
}

/**
 * KakaoTalk share. A "scrap" message (owner 2026-11-26: PC KakaoTalk showed "모바일에서 확인해 주세요" for the feed card
 * with buttons): KakaoTalk reads the shared page's own preview (title, description, the OG card image) — the same
 * card as pasting the link — and it opens on PC and phone alike. The "우리도 찾아보기" button lives on the page.
 * Falls back to the feed card when scrap is unavailable.
 */
export async function shareToKakao(input: { url: string; ctaUrl: string; title: string; description: string; imageUrl: string }) {
  const Kakao = await load();
  if (typeof Kakao.Share.sendScrap === "function") {
    Kakao.Share.sendScrap({ requestUrl: input.url });
    return;
  }
  Kakao.Share.sendDefault({
    objectType: "feed",
    content: {
      title: input.title,
      description: input.description,
      imageUrl: input.imageUrl,
      imageWidth: 1200,
      imageHeight: 630,
      link: { mobileWebUrl: input.url, webUrl: input.url },
    },
    buttons: [
      { title: "결과 보기", link: { mobileWebUrl: input.url, webUrl: input.url } },
      { title: "우리도 찾아보기", link: { mobileWebUrl: input.ctaUrl, webUrl: input.ctaUrl } },
    ],
  });
}
