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

/** KakaoTalk share card: result link + "우리도 찾아보기" back to the main screen (§4.4, viral loop). */
export async function shareToKakao(input: { url: string; ctaUrl: string; title: string; description: string; imageUrl: string }) {
  const Kakao = await load();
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
